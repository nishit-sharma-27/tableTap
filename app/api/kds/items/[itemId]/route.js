import { z } from "zod";
import { prisma } from "../../../../../lib/prisma";
import { toPlainNumbers } from "../../../../../lib/billing";
import { requireRestaurantAccess } from "../../../../../lib/auth";
import { errorResponse, internalError } from "../../../../../lib/api";

export const runtime = "nodejs";

const schema = z.object({ is_plated: z.boolean() });

export async function PATCH(request, { params }) {
  let itemId;
  let body;
  try {
    itemId = z.string().min(1).max(36).parse((await params).itemId);
    body = schema.parse(await request.json());
  } catch (error) {
    return errorResponse("Invalid order item update.", 400);
  }

  try {
    const item = await prisma.order_items.findUnique({ where: { id: itemId } });
    if (!item) return errorResponse("Order item not found.", 404);
    const auth = await requireRestaurantAccess(request, item.restaurant_id, ["owner", "kitchen", "waiter"]);
    if (auth.response) return auth.response;
    const updated = await prisma.order_items.update({
      where: { id: itemId },
      data: { is_plated: body.is_plated },
    });
    return Response.json({ item: toPlainNumbers(updated) });
  } catch (error) {
    return internalError(error);
  }
}
