import { randomUUID } from "node:crypto";
import { z } from "zod";
import { prisma } from "../../../../../lib/prisma";
import { requireRestaurantAccess } from "../../../../../lib/auth";
import { toPlainNumbers } from "../../../../../lib/billing";
import { errorResponse, internalError } from "../../../../../lib/api";

export const runtime = "nodejs";

const schema = z.object({
  name: z.string().trim().min(1).max(150),
  category: z.string().trim().min(1).max(80),
  description: z.string().max(2000).nullable().optional(),
  is_veg: z.boolean().default(true),
  is_bestseller: z.boolean().default(false),
  has_half_portion: z.boolean().default(false),
  price_full: z.number().positive().max(100000),
  price_half: z.number().positive().max(100000).nullable().optional(),
  is_available: z.boolean().default(true),
}).strict().superRefine((item, context) => {
  if (item.has_half_portion && !(item.price_half > 0)) {
    context.addIssue({ code: "custom", path: ["price_half"], message: "A positive half-portion price is required." });
  }
});

export async function POST(request, { params }) {
  let slug;
  let body;
  try {
    slug = z.string().min(1).max(120).parse((await params).slug);
    body = schema.parse(await request.json());
  } catch (error) {
    return errorResponse("Invalid menu item details.", 400);
  }

  try {
    const restaurant = await prisma.restaurants.findUnique({
      where: { slug },
      select: { id: true },
    });
    if (!restaurant) return errorResponse("Restaurant not found.", 404);
    const auth = await requireRestaurantAccess(request, restaurant.id, ["owner"]);
    if (auth.response) return auth.response;

    const menuItem = await prisma.menu_items.create({
      data: {
        id: randomUUID(),
        restaurant_id: restaurant.id,
        name: body.name,
        category: body.category,
        description: body.description?.trim() || null,
        is_veg: body.is_veg,
        is_bestseller: body.is_bestseller,
        has_half_portion: body.has_half_portion,
        price_full: body.price_full,
        price_half: body.has_half_portion ? body.price_half : null,
        is_available: body.is_available,
      },
    });
    return Response.json({ menuItem: toPlainNumbers(menuItem) }, { status: 201 });
  } catch (error) {
    return internalError(error);
  }
}
