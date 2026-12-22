import { prisma } from "../../../../../lib/prisma";
import { calculateBill, toPlainNumbers } from "../../../../../lib/billing";
import { requireRestaurantAccess } from "../../../../../lib/auth";
import { resetStaleStockForRestaurant } from "../../../../../lib/stock";
import { errorResponse, internalError } from "../../../../../lib/api";
import { SYSTEM_COUNTER_TABLE_NUMBER } from "../../../../../lib/order-labels";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request, { params }) {
  try {
    const { slug } = await params;
    if (typeof slug !== "string" || slug.length < 1 || slug.length > 120) {
      return errorResponse("Invalid restaurant.", 400);
    }

    const restaurant = await prisma.restaurants.findUnique({
      where: { slug },
      select: { id: true, name: true, slug: true, gst_rate: true, is_open: true },
    });
    if (!restaurant) return errorResponse("Restaurant not found.", 404);

    const auth = await requireRestaurantAccess(request, restaurant.id, ["waiter", "owner"]);
    if (auth.response) return auth.response;

    await resetStaleStockForRestaurant(prisma, restaurant.id);

    const [tables, quickSessions, menuItems] = await Promise.all([
      prisma.tables.findMany({
        where: {
          restaurant_id: restaurant.id,
          table_number: { not: SYSTEM_COUNTER_TABLE_NUMBER },
        },
        orderBy: { table_number: "asc" },
        select: {
          id: true,
          table_number: true,
          display_name: true,
          capacity: true,
          status: true,
          active_session_id: true,
          table_sessions_tables_active_session_idTotable_sessions: {
            select: {
              id: true,
              status: true,
              guest_name: true,
              started_at: true,
              order_rounds: {
                select: {
                  id: true,
                  round_number: true,
                  order_items: {
                    select: { unit_price: true, quantity: true },
                  },
                },
              },
            },
          },
        },
      }),
      prisma.table_sessions.findMany({
        where: {
          restaurant_id: restaurant.id,
          order_type: { in: ["takeaway", "car_dine_in"] },
          status: { in: ["active", "bill_requested"] },
        },
        orderBy: { started_at: "asc" },
        select: {
          id: true,
          order_type: true,
          token_no: true,
          vehicle_no: true,
          guest_name: true,
          status: true,
          started_at: true,
          order_rounds: {
            select: {
              id: true,
              round_number: true,
              order_items: {
                select: { unit_price: true, quantity: true },
              },
            },
          },
        },
      }),
      prisma.menu_items.findMany({
        where: { restaurant_id: restaurant.id, is_available: true },
        orderBy: [{ category: "asc" }, { sort_order: "asc" }, { name: "asc" }],
        select: {
          id: true,
          name: true,
          name_hi: true,
          description: true,
          description_hi: true,
          image_url: true,
          category: true,
          category_hi: true,
          is_veg: true,
          is_bestseller: true,
          has_half_portion: true,
          price_full: true,
          price_half: true,
          is_available: true,
          daily_stock_limit: true,
          daily_stock_remaining: true,
          item_modifiers: {
            where: { is_active: true },
            orderBy: [{ sort_order: "asc" }, { label: "asc" }],
            select: {
              id: true,
              label: true,
              extra_price: true,
              sort_order: true,
            },
          },
        },
      }),
    ]);

    const tableRows = tables.map((table) => {
      const session = table.table_sessions_tables_active_session_idTotable_sessions;
      const rounds = session?.order_rounds || [];
      const bill = rounds.length ? calculateBill(rounds, restaurant) : null;
      return {
        id: table.id,
        table_number: table.table_number,
        display_name: table.display_name,
        capacity: table.capacity,
        status: table.status,
        activeSessionId: session?.id || null,
        sessionStatus: session?.status || null,
        guestName: session?.guest_name || null,
        startedAt: session?.started_at || null,
        roundCount: rounds.length,
        runningTotal: bill?.grandTotal || 0,
        subtotal: bill?.subtotal || 0,
      };
    });

    const quickOrders = quickSessions.map((session) => {
      const rounds = session.order_rounds || [];
      const bill = rounds.length ? calculateBill(rounds, restaurant) : null;
      return {
        id: session.id,
        order_type: session.order_type,
        token_no: session.token_no,
        vehicle_no: session.vehicle_no,
        guestName: session.guest_name || null,
        status: session.status,
        startedAt: session.started_at,
        roundCount: rounds.length,
        runningTotal: bill?.grandTotal || 0,
        subtotal: bill?.subtotal || 0,
      };
    });

    return Response.json(
      toPlainNumbers({
        restaurant,
        tables: tableRows,
        quickOrders,
        menuItems,
      }),
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return internalError(error);
  }
}
