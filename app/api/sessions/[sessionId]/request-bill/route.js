import { z } from "zod";
import { prisma } from "../../../../../lib/prisma";
import { errorResponse, internalError } from "../../../../../lib/api";

export const runtime = "nodejs";

const idSchema = z.string().min(1).max(36);

export async function POST(_request, { params }) {
  let sessionId;
  try {
    sessionId = idSchema.parse((await params).sessionId);
  } catch (error) {
    return errorResponse("Invalid session ID.", 400);
  }

  try {
    const session = await prisma.$transaction(async (tx) => {
      const current = await tx.table_sessions.findUnique({ where: { id: sessionId } });
      if (!current) throw Object.assign(new Error("Table session not found."), { status: 404 });
      if (!["active", "bill_requested"].includes(current.status)) {
        throw Object.assign(new Error("Only an active table session can request a bill."), { status: 409 });
      }
      const onlineInvoice = await tx.invoices.findUnique({
        where: { session_id: current.id },
        select: { payment_status: true, razorpay_order_id: true },
      });
      if (onlineInvoice?.payment_status === "pending" && onlineInvoice.razorpay_order_id) {
        throw Object.assign(new Error("An online payment is still in progress. Complete it before requesting a counter bill."), { status: 409 });
      }
      const roundCount = await tx.order_rounds.count({ where: { session_id: current.id } });
      if (!roundCount) {
        throw Object.assign(new Error("There are no ordered items to request a bill for."), { status: 409 });
      }

      const table = await tx.tables.findUnique({ where: { id: current.table_id } });
      if (!table || table.active_session_id !== current.id) {
        throw Object.assign(new Error("This table no longer has that active session."), { status: 409 });
      }
      if (current.status === "active") {
        await tx.table_sessions.update({
          where: { id: current.id },
          data: { status: "bill_requested" },
        });
        await tx.tables.update({
          where: { id: table.id },
          data: { status: "bill_requested" },
        });
      }
      return { id: current.id, tableId: table.id, status: "bill_requested" };
    });
    return Response.json({ session });
  } catch (error) {
    if (error.status) return errorResponse(error.message, error.status);
    return internalError(error);
  }
}
