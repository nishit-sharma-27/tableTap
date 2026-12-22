import { prisma } from "../../../../lib/prisma";
import { toPlainNumbers } from "../../../../lib/billing";
import { resetStaleStockForRestaurant } from "../../../../lib/stock";
import { errorResponse, internalError } from "../../../../lib/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request, { params }) {
  try {
    const { slug } = await params;
    const restaurant = await prisma.restaurants.findUnique({
      where: { slug },
      select: {
        id: true,
        name: true,
        slug: true,
        address: true,
        phone: true,
        gstin: true,
        gst_rate: true,
        is_open: true,
      },
    });
    if (!restaurant) return errorResponse("Restaurant not found.", 404);

    await resetStaleStockForRestaurant(prisma, restaurant.id);

    const menuItems = await prisma.menu_items.findMany({
      where: { restaurant_id: restaurant.id },
      orderBy: [{ category: "asc" }, { sort_order: "asc" }],
      include: {
        item_modifiers: {
          where: { is_active: true },
          orderBy: [{ sort_order: "asc" }, { label: "asc" }],
        },
      },
    });

    return Response.json(
      {
        restaurant: toPlainNumbers(restaurant),
        menuItems: toPlainNumbers(menuItems),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return internalError(error);
  }
}
