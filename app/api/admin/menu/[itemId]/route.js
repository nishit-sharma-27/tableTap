import { z } from "zod";
import { prisma } from "../../../../../lib/prisma";
import { toPlainNumbers } from "../../../../../lib/billing";
import { requireRestaurantAccess } from "../../../../../lib/auth";
import { errorResponse, internalError } from "../../../../../lib/api";

export const runtime = "nodejs";

const schema = z.object({
  name: z.string().trim().min(1).max(150).optional(),
  category: z.string().trim().min(1).max(80).optional(),
  description: z.string().max(2000).nullable().optional(),
  is_veg: z.boolean().optional(),
  is_bestseller: z.boolean().optional(),
  has_half_portion: z.boolean().optional(),
  price_full: z.number().positive().max(100000).optional(),
  price_half: z.number().positive().max(100000).nullable().optional(),
  is_available: z.boolean().optional(),
}).strict().refine((value) => Object.keys(value).length > 0, "Provide at least one update.");

export async function PATCH(request, { params }) {
  let itemId;
  let body;
  try {
    itemId = z.string().min(1).max(36).parse((await params).itemId);
    body = schema.parse(await request.json());
  } catch (error) {
    return errorResponse("Invalid menu item update.", 400);
  }

  try {
    const existing = await prisma.menu_items.findUnique({ where: { id: itemId } });
    if (!existing) return errorResponse("Menu item not found.", 404);
    const auth = await requireRestaurantAccess(request, existing.restaurant_id, ["owner"]);
    if (auth.response) return auth.response;
    const hasHalf = body.has_half_portion ?? existing.has_half_portion;
    const halfPrice = body.price_half === undefined ? existing.price_half : body.price_half;
    if (hasHalf && !(Number(halfPrice) > 0)) {
      return errorResponse("A positive half-portion price is required when half portions are enabled.", 400);
    }

    const data = { ...body };
    if (body.has_half_portion === false && body.price_half === undefined) data.price_half = null;
    if ("description" in data && typeof data.description === "string") data.description = data.description.trim() || null;
    const updated = await prisma.menu_items.update({
      where: { id: itemId },
      data,
    });
    return Response.json({ menuItem: toPlainNumbers(updated) });
  } catch (error) {
    return internalError(error);
  }
}

export async function DELETE(request, { params }) {
  let itemId;
  try {
    itemId = z.string().min(1).max(36).parse((await params).itemId);
  } catch (error) {
    return errorResponse("Invalid menu item ID.", 400);
  }

  try {
    const existing = await prisma.menu_items.findUnique({ where: { id: itemId } });
    if (!existing) return errorResponse("Menu item not found.", 404);
    const auth = await requireRestaurantAccess(request, existing.restaurant_id, ["owner"]);
    if (auth.response) return auth.response;
    await prisma.menu_items.delete({ where: { id: itemId } });
    return Response.json({ deleted: true });
  } catch (error) {
    if (error.code === "P2025") return errorResponse("Menu item not found.", 404);
    return internalError(error);
  }
}
