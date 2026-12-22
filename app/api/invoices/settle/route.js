import { randomInt, randomUUID } from "node:crypto";
import { z } from "zod";
import { prisma } from "../../../../lib/prisma";
import { calculateBill, toPlainNumbers } from "../../../../lib/billing";
import { requireRestaurantAccess } from "../../../../lib/auth";
import { logAuditEvent } from "../../../../lib/audit";
import { errorResponse, internalError } from "../../../../lib/api";

export const runtime = "nodejs";

const schema = z.object({
  sessionId: z.string().min(1).max(36),
  paymentMethod: z.enum(["cash", "counter_upi", "upi_online", "card"]),
  discountAmount: z.number().min(0).default(0),
  discountReason: z.string().trim().max(500).optional(),
});

export async function POST(request) {
  let body;
  try {
    body = schema.parse(await request.json());
  } catch (error) {
    return errorResponse("Invalid invoice settlement details.", 400);
  }

  try {
    const pendingOnlineInvoice = await prisma.invoices.findUnique({
      where: { session_id: body.sessionId },
      select: { payment_status: true, razorpay_order_id: true },
    });
    if (pendingOnlineInvoice?.payment_status === "pending" && pendingOnlineInvoice.razorpay_order_id) {
      return errorResponse("An online payment is still pending for this bill. Complete it before recording a counter payment.", 409);
    }

    let actorUserId = null;
    if (body.discountAmount > 0 || ["cash", "counter_upi", "card"].includes(body.paymentMethod)) {
      const session = await prisma.table_sessions.findUnique({
        where: { id: body.sessionId },
        select: { restaurant_id: true },
      });
      if (!session) return errorResponse("An active table session is required.", 409);
      const auth = await requireRestaurantAccess(request, session.restaurant_id, ["owner"]);
      if (auth.response) return auth.response;
      actorUserId = auth.session?.userId || null;
    }

    const invoice = await prisma.$transaction(async (tx) => {
      const session = await tx.table_sessions.findUnique({
        where: { id: body.sessionId },
        include: {
          restaurants: true,
          tables_table_sessions_table_idTotables: true,
          order_rounds: { include: { order_items: true } },
        },
      });
      if (!session || !["active", "bill_requested"].includes(session.status)) {
        throw Object.assign(new Error("An active table session is required."), { status: 409 });
      }
      const bill = calculateBill(session.order_rounds, session.restaurants);
      if (!bill.subtotal) {
        throw Object.assign(new Error("Cannot settle a session without any ordered items."), { status: 409 });
      }
      if (body.discountAmount > bill.subtotal) {
        throw Object.assign(new Error("Discount cannot exceed the bill subtotal."), { status: 400 });
      }
      const subtotalCents = Math.round(bill.subtotal * 100);
      const discountCents = Math.round(body.discountAmount * 100);
      const taxableCents = subtotalCents - discountCents;
      const gstCents = Math.round((taxableCents * bill.gstRate) / 100);
      const cgstCents = Math.round(gstCents / 2);
      const settledBill = {
        subtotal: bill.subtotal,
        discountAmount: discountCents / 100,
        cgst: cgstCents / 100,
        sgst: (gstCents - cgstCents) / 100,
        grandTotal: (taxableCents + gstCents) / 100,
      };

      const now = new Date();
      const year = now.getFullYear();
      const prefix = `RHD-${year}-`;
      const latest = await tx.invoices.findFirst({
        where: { restaurant_id: session.restaurant_id, invoice_number: { startsWith: prefix } },
        orderBy: { invoice_number: "desc" },
        select: { invoice_number: true },
      });
      const previousSequence = Number(latest?.invoice_number.slice(prefix.length)) || 0;
      const invoiceNumber = `${prefix}${String(previousSequence + 1).padStart(6, "0")}`;
      const created = await tx.invoices.create({
        data: {
          id: randomUUID(),
          restaurant_id: session.restaurant_id,
          session_id: session.id,
          invoice_number: invoiceNumber,
          subtotal: settledBill.subtotal,
          discount_amount: settledBill.discountAmount,
          cgst_amount: settledBill.cgst,
          sgst_amount: settledBill.sgst,
          grand_total: settledBill.grandTotal,
          payment_method: body.paymentMethod,
          payment_status: "paid",
          paid_at: now,
        },
      });
      if (settledBill.discountAmount > 0) {
        const afterDiscount = Number((settledBill.subtotal - settledBill.discountAmount).toFixed(2));
        await logAuditEvent({
          tx,
          restaurantId: session.restaurant_id,
          userId: actorUserId,
          entityType: "invoice",
          entityId: created.id,
          action: "apply_discount",
          reason: body.discountReason?.trim()
            ? `${body.discountReason.trim()} (Invoice ${invoiceNumber})`
            : `Manual discount applied at settlement (Invoice ${invoiceNumber})`,
          amountBefore: settledBill.subtotal,
          amountAfter: afterDiscount,
        });
      }
      await tx.table_sessions.update({
        where: { id: session.id },
        data: { status: "paid", closed_at: now },
      });
      if ((session.order_type || "dine_in") === "dine_in") {
        await tx.tables.update({
          where: { id: session.table_id },
          data: {
            status: "free",
            active_session_id: null,
            current_pin: String(randomInt(0, 10000)).padStart(4, "0"),
          },
        });
      }
      return {
        ...created,
        order_type: session.order_type || "dine_in",
        token_no: session.token_no || null,
        vehicle_no: session.vehicle_no || null,
      };
    });

    return Response.json({ invoice: toPlainNumbers(invoice) }, { status: 201 });
  } catch (error) {
    if (error.status) return errorResponse(error.message, error.status);
    if (error.code === "P2002") return errorResponse("This session has already been invoiced.", 409);
    return internalError(error);
  }
}
