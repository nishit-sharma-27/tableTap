import { z } from "zod";
import { prisma } from "../../../../../../../lib/prisma";
import { requireRestaurantAccess } from "../../../../../../../lib/auth";
import { errorResponse, internalError } from "../../../../../../../lib/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request, { params }) {
  let slug;
  let sessionId;
  try {
    const resolved = await params;
    slug = z.string().min(1).max(120).parse(resolved.slug);
    sessionId = z.string().min(1).max(36).parse(resolved.sessionId);
  } catch {
    return errorResponse("Invalid request parameters.", 400);
  }

  try {
    const restaurant = await prisma.restaurants.findUnique({
      where: { slug },
      select: { id: true },
    });
    if (!restaurant) return errorResponse("Restaurant not found.", 404);

    const auth = await requireRestaurantAccess(request, restaurant.id, ["waiter", "owner"]);
    if (auth.response) return auth.response;

    const result = await prisma.$transaction(async (tx) => {
      const current = await tx.table_sessions.findFirst({
        where: { id: sessionId, restaurant_id: restaurant.id },
      });
      if (!current) {
        throw Object.assign(new Error("Table session not found."), { status: 404 });
      }
      if (!["active", "bill_requested"].includes(current.status)) {
        throw Object.assign(
          new Error("This session has already been settled or closed."),
          { status: 409 },
        );
      }

      const onlineInvoice = await tx.invoices.findUnique({
        where: { session_id: current.id },
        select: { payment_status: true, razorpay_order_id: true },
      });
      if (onlineInvoice?.payment_status === "pending" && onlineInvoice.razorpay_order_id) {
        throw Object.assign(
          new Error("An online payment is currently pending for this bill."),
          { status: 409 },
        );
      }

      const roundCount = await tx.order_rounds.count({ where: { session_id: current.id } });
      if (!roundCount) {
        throw Object.assign(
          new Error("There are no ordered items to request a bill for."),
          { status: 409 },
        );
      }

      if (current.status === "active") {
        await tx.table_sessions.update({
          where: { id: current.id },
          data: { status: "bill_requested" },
        });
        if ((current.order_type || "dine_in") === "dine_in") {
          await tx.tables.updateMany({
            where: { id: current.table_id, active_session_id: current.id },
            data: { status: "bill_requested" },
          });
        }
      }

      return {
        id: current.id,
        status: "bill_requested",
        order_type: current.order_type,
        token_no: current.token_no,
      };
    });

    return Response.json({ session: result });
  } catch (error) {
    if (error.status) return errorResponse(error.message, error.status);
    return internalError(error);
  }
}
