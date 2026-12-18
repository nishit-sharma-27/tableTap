import { randomUUID } from "node:crypto";
import { z } from "zod";
import { prisma } from "../../../../../lib/prisma";
import { calculateBill } from "../../../../../lib/billing";
import { errorResponse, internalError } from "../../../../../lib/api";
import { createRazorpayClient, getRazorpayCredentials } from "../../../../../lib/razorpay";

export const runtime = "nodejs";

const schema = z.object({ sessionId: z.string().min(1).max(36) }).strict();

export async function POST(request) {
  let sessionId;
  try {
    sessionId = schema.parse(await request.json()).sessionId;
  } catch {
    return errorResponse("A valid table session ID is required.", 400);
  }

  const credentials = getRazorpayCredentials();
  if (!credentials) {
    return errorResponse("Online payments are not configured. Please pay cash at the counter.", 503);
  }

  try {
    const session = await prisma.table_sessions.findUnique({
      where: { id: sessionId },
      include: {
        restaurants: true,
        tables_table_sessions_table_idTotables: true,
        order_rounds: { include: { order_items: true } },
      },
    });
    if (!session || !["active", "bill_requested"].includes(session.status)) {
      return errorResponse("An active table session is required.", 409);
    }
    if (session.tables_table_sessions_table_idTotables.active_session_id !== session.id) {
      return errorResponse("This table no longer has that active session.", 409);
    }

    const bill = calculateBill(session.order_rounds, session.restaurants);
    if (!bill.subtotal || !Number.isSafeInteger(Math.round(bill.grandTotal * 100))) {
      return errorResponse("This bill cannot be paid online.", 409);
    }
    const amount = Math.round(bill.grandTotal * 100);
    const existing = await prisma.invoices.findUnique({ where: { session_id: session.id } });
    if (existing?.payment_status === "paid") {
      return errorResponse("This table session has already been paid.", 409);
    }
    if (existing?.razorpay_order_id) {
      if (Math.round(Number(existing.grand_total) * 100) !== amount) {
        return errorResponse("The bill changed during an online payment attempt. Please ask staff for assistance.", 409);
      }
      return Response.json({
        orderId: existing.razorpay_order_id,
        amount,
        currency: "INR",
        keyId: credentials.keyId,
        restaurantName: session.restaurants.name,
      }, { headers: { "Cache-Control": "no-store" } });
    }

    const razorpay = createRazorpayClient(credentials);
    const order = await razorpay.orders.create({
      amount,
      currency: "INR",
      receipt: session.id,
      notes: { sessionId: session.id, restaurantSlug: session.restaurants.slug },
    });

    const invoiceData = {
      restaurant_id: session.restaurant_id,
      session_id: session.id,
      invoice_number: `PENDING-${session.id}`,
      subtotal: bill.subtotal,
      discount_amount: 0,
      cgst_amount: bill.cgst,
      sgst_amount: bill.sgst,
      grand_total: bill.grandTotal,
      payment_method: "upi_online",
      payment_status: "pending",
      razorpay_order_id: order.id,
    };
    const invoice = existing
      ? await prisma.invoices.update({ where: { id: existing.id }, data: invoiceData })
      : await prisma.invoices.create({ data: { id: randomUUID(), ...invoiceData } });

    return Response.json({
      orderId: invoice.razorpay_order_id,
      amount,
      currency: "INR",
      keyId: credentials.keyId,
      restaurantName: session.restaurants.name,
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return internalError(error);
  }
}
