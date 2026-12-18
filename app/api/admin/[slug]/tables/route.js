import { prisma } from "../../../../../lib/prisma";
import { calculateBill, toPlainNumbers } from "../../../../../lib/billing";
import { requireRestaurantAccess } from "../../../../../lib/auth";
import { conditionalJson, errorResponse, internalError } from "../../../../../lib/api";

export const runtime = "nodejs";

export async function GET(request, { params }) {
  try {
    const { slug } = await params;
    const restaurant = await prisma.restaurants.findUnique({
      where: { slug },
      select: { id: true, name: true, slug: true, address: true, phone: true, gstin: true, gst_rate: true, is_open: true },
    });
    if (!restaurant) return errorResponse("Restaurant not found.", 404);
    const auth = await requireRestaurantAccess(request, restaurant.id, ["owner"]);
    if (auth.response) return auth.response;

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const [tables, paidInvoices, totalOrders, menuItems, invoices] = await Promise.all([
      prisma.tables.findMany({
        where: { restaurant_id: restaurant.id },
        orderBy: { table_number: "asc" },
        include: {
          table_sessions_tables_active_session_idTotable_sessions: {
            include: {
              order_rounds: {
                orderBy: { round_number: "asc" },
                include: { order_items: true },
              },
            },
          },
        },
      }),
      prisma.invoices.findMany({
        where: { restaurant_id: restaurant.id, payment_status: "paid", paid_at: { gte: today } },
        select: {
          payment_method: true,
          subtotal: true,
          discount_amount: true,
          cgst_amount: true,
          sgst_amount: true,
          grand_total: true,
          paid_at: true,
        },
      }),
      prisma.order_rounds.count({ where: { restaurant_id: restaurant.id, created_at: { gte: today } } }),
      prisma.menu_items.findMany({
        where: { restaurant_id: restaurant.id },
        orderBy: [{ category: "asc" }, { sort_order: "asc" }],
      }),
      prisma.invoices.findMany({
        where: { restaurant_id: restaurant.id, payment_status: "paid" },
        orderBy: { paid_at: "desc" },
        take: 100,
        include: {
          table_sessions: {
            include: {
              tables_table_sessions_table_idTotables: { select: { table_number: true } },
              order_rounds: {
                orderBy: { round_number: "asc" },
                include: { order_items: { orderBy: { created_at: "asc" } } },
              },
            },
          },
        },
      }),
    ]);

    const tableData = tables.map((table) => {
      const session = table.table_sessions_tables_active_session_idTotable_sessions;
      const rounds = session?.order_rounds || [];
      const bill = calculateBill(rounds, restaurant);
      return {
        ...table,
        session: session ? { id: session.id, guestName: session.guest_name, startedAt: session.started_at } : null,
        rounds,
        roundCount: rounds.length,
        runningBill: bill,
      };
    });
    const todayRevenue = paidInvoices.reduce(
      (total, invoice) => total + Number(invoice.grand_total),
      0,
    );
    const pendingBills = tableData.reduce(
      (total, table) => total + (table.status === "bill_requested" ? table.runningBill.grandTotal : 0),
      0,
    );

    return conditionalJson(request, {
      restaurant: toPlainNumbers(restaurant),
      tables: toPlainNumbers(tableData),
      menuItems: toPlainNumbers(menuItems),
      invoices: toPlainNumbers(invoices.map((invoice) => ({
        ...invoice,
        table_number: invoice.table_sessions.tables_table_sessions_table_idTotables.table_number,
      }))),
      dailyInvoices: toPlainNumbers(paidInvoices),
      kpis: {
        todayRevenue: Number(todayRevenue.toFixed(2)),
        activeTables: tables.filter((table) => table.status !== "free").length,
        totalOrders,
        pendingBills: Number(pendingBills.toFixed(2)),
      },
    });
  } catch (error) {
    return internalError(error);
  }
}
