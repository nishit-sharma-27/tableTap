import { z } from "zod";
import { prisma } from "../../../../../lib/prisma";
import { calculateBill, toPlainNumbers } from "../../../../../lib/billing";
import { conditionalJson, errorResponse, internalError } from "../../../../../lib/api";

export const runtime = "nodejs";

const idSchema = z.string().min(1).max(36);

export async function GET(request, { params }) {
  let sessionId;
  try {
    sessionId = idSchema.parse((await params).sessionId);
  } catch (error) {
    return errorResponse("Invalid session ID.", 400);
  }

  try {
    const session = await prisma.table_sessions.findUnique({
      where: { id: sessionId },
      include: {
        restaurants: { select: { name: true, slug: true, address: true, phone: true, gstin: true, gst_rate: true } },
        invoices: true,
        tables_table_sessions_table_idTotables: {
          select: { id: true, table_number: true, display_name: true, status: true },
        },
        order_rounds: {
          orderBy: { round_number: "asc" },
          include: { order_items: { orderBy: { created_at: "asc" } } },
        },
      },
    });
    if (!session) return errorResponse("Session not found.", 404);

    const bill = calculateBill(session.order_rounds, session.restaurants);
    return conditionalJson(request, {
      session: {
        id: session.id,
        status: session.status,
        guestName: session.guest_name,
        startedAt: session.started_at,
        closedAt: session.closed_at,
      },
      restaurant: toPlainNumbers(session.restaurants),
      invoice: toPlainNumbers(session.invoices),
      table: session.tables_table_sessions_table_idTotables,
      rounds: toPlainNumbers(session.order_rounds),
      bill,
    });
  } catch (error) {
    return internalError(error);
  }
}
