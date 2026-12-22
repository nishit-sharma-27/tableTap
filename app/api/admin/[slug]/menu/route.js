import { randomUUID } from "node:crypto";
import { z } from "zod";
import { prisma } from "../../../../../lib/prisma";
import { requireRestaurantAccess } from "../../../../../lib/auth";
import { toPlainNumbers } from "../../../../../lib/billing";
import { todayIstDateValue } from "../../../../../lib/stock";
import { isValidHttpsImageUrl } from "../../../../../lib/media";
import { syncItemModifiersInTx } from "../../../../../lib/modifiers";
import { errorResponse, internalError } from "../../../../../lib/api";

export const runtime = "nodejs";

const modifierSchema = z.object({
  id: z.string().min(1).max(36).optional(),
  label: z.string().trim().min(1, "Modifier label is required.").max(60),
  extra_price: z.number().min(0, "Extra price cannot be negative.").max(100000).default(0),
  is_active: z.boolean().default(true),
});

const imageUrlSchema = z.preprocess(
  (value) => (typeof value === "string" ? (value.trim() === "" ? null : value.trim()) : value),
  z
    .string()
    .max(500, "Image URL must be 500 characters or fewer.")
    .refine(isValidHttpsImageUrl, "Image URL must be a valid https:// URL.")
    .nullable()
    .optional(),
);

const optionalText = (maxLen, label) => z.preprocess(
  (value) => (typeof value === "string" ? (value.trim() === "" ? null : value.trim()) : value),
  z.string().max(maxLen, `${label} must be ${maxLen} characters or fewer.`).nullable().optional(),
);

const schema = z.object({
  name: z.string().trim().min(1).max(150),
  name_hi: optionalText(160, "Hindi name"),
  category: z.string().trim().min(1).max(80),
  category_hi: optionalText(100, "Hindi category"),
  description: z.string().max(2000).nullable().optional(),
  description_hi: optionalText(2000, "Hindi description"),
  image_url: imageUrlSchema,
  is_veg: z.boolean().default(true),
  is_bestseller: z.boolean().default(false),
  has_half_portion: z.boolean().default(false),
  price_full: z.number().positive().max(100000),
  price_half: z.number().positive().max(100000).nullable().optional(),
  is_available: z.boolean().default(true),
  daily_stock_limit: z.number().int().min(1).max(100000).nullable().optional(),
  daily_stock_remaining: z.number().int().min(0).max(100000).nullable().optional(),
  modifiers: z.array(modifierSchema).max(30).optional(),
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
    return errorResponse(error?.issues?.[0]?.message || "Invalid menu item details.", 400);
  }

  try {
    const restaurant = await prisma.restaurants.findUnique({
      where: { slug },
      select: { id: true },
    });
    if (!restaurant) return errorResponse("Restaurant not found.", 404);
    const auth = await requireRestaurantAccess(request, restaurant.id, ["owner"]);
    if (auth.response) return auth.response;

    const stockLimit = body.daily_stock_limit ?? null;
    const stockRemaining = stockLimit === null
      ? null
      : Math.min(stockLimit, Math.max(0, body.daily_stock_remaining ?? stockLimit));
    const menuItem = await prisma.$transaction(async (tx) => {
      const created = await tx.menu_items.create({
        data: {
          id: randomUUID(),
          restaurant_id: restaurant.id,
          name: body.name,
          name_hi: body.name_hi ?? null,
          category: body.category,
          category_hi: body.category_hi ?? null,
          description: body.description?.trim() || null,
          description_hi: body.description_hi ?? null,
          image_url: body.image_url ?? null,
          is_veg: body.is_veg,
          is_bestseller: body.is_bestseller,
          has_half_portion: body.has_half_portion,
          price_full: body.price_full,
          price_half: body.has_half_portion ? body.price_half : null,
          is_available: stockLimit !== null && stockRemaining === 0 ? false : body.is_available,
          daily_stock_limit: stockLimit,
          daily_stock_remaining: stockRemaining,
          stock_reset_at: stockLimit === null ? null : todayIstDateValue(),
        },
      });
      const modifiers = Array.isArray(body.modifiers)
        ? await syncItemModifiersInTx(tx, created.id, body.modifiers)
        : [];
      return { ...created, item_modifiers: modifiers };
    });
    return Response.json({ menuItem: toPlainNumbers(menuItem) }, { status: 201 });
  } catch (error) {
    return internalError(error);
  }
}
