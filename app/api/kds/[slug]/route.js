import { prisma } from "../../../../lib/prisma";
import { toPlainNumbers } from "../../../../lib/billing";
import { requireRestaurantAccess } from "../../../../lib/auth";
import { conditionalJson, errorResponse, internalError } from "../../../../lib/api";

export const runtime = "nodejs";

export async function GET(request, { params }) {
  try {
    const { slug } = await params;
    const restaurant = await prisma.restaurants.findUnique({
      where: { slug },
      select: { id: true, name: true },
    });
    if (!restaurant) return errorResponse("Restaurant not found.", 404);
    const auth = await requireRestaurantAccess(request, restaurant.id, ["owner", "kitchen", "waiter"]);
    if (auth.response) return auth.response;

    const activeStatuses = ["new", "preparing", "ready"];
    const rounds = await prisma.order_rounds.findMany({
      where: { restaurant_id: restaurant.id, status: { in: activeStatuses } },
      orderBy: { created_at: "asc" },
      include: {
        tables: { select: { id: true, table_number: true, display_name: true } },
        table_sessions: {
          select: {
            id: true,
            order_type: true,
            token_no: true,
            vehicle_no: true,
            guest_name: true,
          },
        },
        order_items: {
          orderBy: { created_at: "asc" },
          include: {
            menu_items: { select: { name_hi: true } },
          },
        },
      },
    });

    const pending = new Map();
    for (const round of rounds) {
      if (round.status === "ready") continue;
      for (const item of round.order_items) {
        if (item.is_plated) continue;
        const key = item.menu_item_id || item.item_name;
        const entry = pending.get(key) || {
          name: item.item_name,
          name_hi: item.menu_items?.name_hi || null,
          isVeg: item.is_veg,
          quantity: 0,
        };
        if (!entry.name_hi && item.menu_items?.name_hi) {
          entry.name_hi = item.menu_items.name_hi;
        }
        entry.quantity += item.quantity;
        pending.set(key, entry);
      }
    }

    return conditionalJson(request, {
      restaurant,
      rounds: toPlainNumbers(rounds),
      allDaySummary: Array.from(pending.values()).sort((a, b) => b.quantity - a.quantity),
    });
  } catch (error) {
    return internalError(error);
  }
}
