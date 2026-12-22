import { z } from "zod";
import { prisma } from "../../../../../../lib/prisma";
import { getSessionFromRequest } from "../../../../../../lib/auth";
import { decimalToNumber } from "../../../../../../lib/billing";
import { errorResponse, internalError } from "../../../../../../lib/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const querySchema = z.object({
  preset: z.enum(["today", "yesterday", "7d", "30d", "custom"]).default("today"),
  from: z.string().optional(),
  to: z.string().optional(),
  scope: z.enum(["paid", "all"]).default("paid"),
  category: z.preprocess((value) => value === "" ? undefined : value, z.string().trim().max(80).optional()),
  format: z.enum(["json", "csv"]).default("json"),
}).superRefine((query, context) => {
  if (query.preset === "custom" && (!isDate(query.from) || !isDate(query.to))) {
    context.addIssue({ code: "custom", path: ["from"], message: "Custom ranges require valid from and to dates." });
  }
  if (query.preset === "custom" && query.from > query.to) {
    context.addIssue({ code: "custom", path: ["from"], message: "The start date must not be after the end date." });
  }
});

function isDate(value) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function dateLabel(date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function shiftDate(value, days) {
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
}

function istDayStart(value) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day) - 330 * 60 * 1000);
}

function dateRange(query) {
  const today = dateLabel(new Date());
  let from = today;
  let to = today;
  if (query.preset === "yesterday") from = to = shiftDate(today, -1);
  if (query.preset === "7d") from = shiftDate(today, -6);
  if (query.preset === "30d") from = shiftDate(today, -29);
  if (query.preset === "custom") {
    from = query.from;
    to = query.to;
  }
  return { from, to, start: istDayStart(from), end: istDayStart(shiftDate(to, 1)) };
}

function csvCell(value) {
  let text = String(value ?? "");
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

function buildCsv(rows) {
  const columns = [
    ["Dish", "name"],
    ["Category", "category"],
    ["Veg", "is_veg"],
    ["Half Qty", "halfQty"],
    ["Full Qty", "fullQty"],
    ["Total Qty", "totalQty"],
    ["Half Revenue", "halfRevenue"],
    ["Full Revenue", "fullRevenue"],
    ["Gross Revenue", "grossRevenue"],
    ["Order Appearances", "orderAppearances"],
    ["Revenue Share %", "revenueSharePct"],
    ["Currently Available", "isCurrentlyAvailable"],
  ];
  return [
    columns.map(([label]) => csvCell(label)).join(","),
    ...rows.map((row) => columns.map(([, key]) => csvCell(
      key === "is_veg" ? (row[key] ? "Veg" : "Non-Veg")
        : key === "isCurrentlyAvailable" ? (row[key] ? "Yes" : "No")
          : row[key],
    )).join(",")),
  ].join("\r\n");
}

function roundMoney(value) {
  return Number(value.toFixed(2));
}

export async function GET(request, { params }) {
  try {
    const session = await getSessionFromRequest(request);
    if (!session) return errorResponse("Authentication required.", 401);
    if (!["owner", "super_admin"].includes(session.role)) {
      return errorResponse("You do not have permission to view reports.", 403);
    }

    const { slug } = await params;
    if (typeof slug !== "string" || slug.length < 1 || slug.length > 120) {
      return errorResponse("Invalid restaurant.", 400);
    }
    const restaurant = await prisma.restaurants.findUnique({
      where: { slug },
      select: { id: true, owner_id: true },
    });
    if (!restaurant) return errorResponse("Restaurant not found.", 404);
    if (session.role !== "super_admin" && restaurant.owner_id !== session.userId) {
      return errorResponse("You do not have access to this restaurant.", 403);
    }

    const search = new URL(request.url).searchParams;
    const parsedQuery = querySchema.safeParse({
      preset: search.get("preset") ?? undefined,
      from: search.get("from") ?? undefined,
      to: search.get("to") ?? undefined,
      scope: search.get("scope") ?? undefined,
      category: search.get("category") ?? undefined,
      format: search.get("format") ?? undefined,
    });
    if (!parsedQuery.success) {
      return errorResponse("Invalid report filters.", 400);
    }
    const query = parsedQuery.data;
    const range = dateRange(query);
    const dateFilter = { gte: range.start, lt: range.end };

    const paidInvoiceQuery = {
      restaurant_id: restaurant.id,
      payment_status: "paid",
      paid_at: dateFilter,
    };
    const paidInvoicesPromise = prisma.invoices.findMany({
      where: paidInvoiceQuery,
      select: { session_id: true },
    });
    const activeSessionsPromise = query.scope === "all"
      ? prisma.table_sessions.findMany({
        where: {
          restaurant_id: restaurant.id,
          status: { in: ["active", "bill_requested"] },
          order_rounds: { some: { created_at: dateFilter } },
        },
        select: { id: true },
      })
      : Promise.resolve([]);
    const menuItemsPromise = prisma.menu_items.findMany({
      where: { restaurant_id: restaurant.id },
      select: { id: true, name: true, category: true, is_available: true },
    });
    const [paidInvoices, activeSessions, menuItems] = await Promise.all([
      paidInvoicesPromise,
      activeSessionsPromise,
      menuItemsPromise,
    ]);

    const paidSessionIds = [...new Set(paidInvoices.map((invoice) => invoice.session_id))];
    const activeSessionIds = [...new Set(activeSessions.map((item) => item.id))];
    const itemScopes = [];
    if (paidSessionIds.length) {
      itemScopes.push({ order_rounds: { session_id: { in: paidSessionIds } } });
    }
    if (activeSessionIds.length) {
      itemScopes.push({
        order_rounds: {
          session_id: { in: activeSessionIds },
          created_at: dateFilter,
        },
      });
    }
    const orderItems = itemScopes.length
      ? await prisma.order_items.findMany({
        where: {
          restaurant_id: restaurant.id,
          OR: itemScopes,
        },
        select: {
          menu_item_id: true,
          item_name: true,
          is_veg: true,
          portion: true,
          unit_price: true,
          quantity: true,
          order_round_id: true,
        },
      })
      : [];

    const menuById = new Map(menuItems.map((item) => [item.id, item]));
    const grouped = new Map();
    for (const item of orderItems) {
      const key = item.menu_item_id ? `id:${item.menu_item_id}` : `name:${item.item_name}`;
      const linkedMenuItem = item.menu_item_id ? menuById.get(item.menu_item_id) : null;
      const dish = grouped.get(key) || {
        name: item.item_name,
        category: linkedMenuItem?.category || "Uncategorized",
        is_veg: item.is_veg,
        halfQty: 0,
        fullQty: 0,
        totalQty: 0,
        halfRevenue: 0,
        fullRevenue: 0,
        grossRevenue: 0,
        orderIds: new Set(),
        isCurrentlyAvailable: Boolean(linkedMenuItem?.is_available),
      };
      const quantity = Number(item.quantity);
      const revenue = decimalToNumber(item.unit_price) * quantity;
      if (item.portion === "half") {
        dish.halfQty += quantity;
        dish.halfRevenue += revenue;
      } else {
        dish.fullQty += quantity;
        dish.fullRevenue += revenue;
      }
      dish.totalQty += quantity;
      dish.grossRevenue += revenue;
      dish.orderIds.add(item.order_round_id);
      grouped.set(key, dish);
    }

    let dishes = [...grouped.values()].map(({ orderIds, ...dish }) => ({
      ...dish,
      halfRevenue: roundMoney(dish.halfRevenue),
      fullRevenue: roundMoney(dish.fullRevenue),
      grossRevenue: roundMoney(dish.grossRevenue),
      orderAppearances: orderIds.size,
    }));
    if (query.category) dishes = dishes.filter((dish) => dish.category === query.category);
    const totalUnitsSold = dishes.reduce((total, dish) => total + dish.totalQty, 0);
    const totalGrossItemRevenue = roundMoney(dishes.reduce((total, dish) => total + dish.grossRevenue, 0));
    dishes = dishes.map((dish) => ({
      ...dish,
      revenueSharePct: totalGrossItemRevenue ? roundMoney((dish.grossRevenue / totalGrossItemRevenue) * 100) : 0,
    })).sort((a, b) => b.grossRevenue - a.grossRevenue || b.totalQty - a.totalQty || a.name.localeCompare(b.name));

    const categoryMap = new Map();
    for (const dish of dishes) {
      const category = categoryMap.get(dish.category) || { category: dish.category, units: 0, revenue: 0 };
      category.units += dish.totalQty;
      category.revenue += dish.grossRevenue;
      categoryMap.set(dish.category, category);
    }
    const categoryBreakdown = [...categoryMap.values()].map((category) => ({
      ...category,
      revenue: roundMoney(category.revenue),
      sharePct: totalGrossItemRevenue ? roundMoney((category.revenue / totalGrossItemRevenue) * 100) : 0,
    })).sort((a, b) => b.revenue - a.revenue || a.category.localeCompare(b.category));

    const activeMenuItems = menuItems.filter((item) => item.is_available
      && (!query.category || item.category === query.category));
    const soldLinkedIds = new Set(orderItems.map((item) => item.menu_item_id).filter(Boolean));
    const zeroSaleActiveItems = activeMenuItems
      .filter((item) => !soldLinkedIds.has(item.id))
      .map((item) => ({ name: item.name, category: item.category }))
      .sort((a, b) => a.name.localeCompare(b.name));

    const byUnits = [...dishes].sort((a, b) => b.totalQty - a.totalQty || b.grossRevenue - a.grossRevenue);
    const slowMovers = [...dishes]
      .sort((a, b) => a.totalQty - b.totalQty || a.grossRevenue - b.grossRevenue)
      .slice(0, 5);
    const payload = {
      range: { from: range.from, to: range.to, timezone: "Asia/Kolkata" },
      scope: query.scope,
      summary: {
        totalUnitsSold,
        totalGrossItemRevenue,
        uniqueDishesSold: dishes.length,
        topCategory: categoryBreakdown[0]?.category || null,
        topDish: byUnits[0]?.name || null,
      },
      categories: [...new Set(menuItems.map((item) => item.category).concat(dishes.map((dish) => dish.category)))].sort(),
      dishes,
      categoryBreakdown,
      top5: [...dishes].sort((a, b) => b.grossRevenue - a.grossRevenue || b.totalQty - a.totalQty).slice(0, 5),
      slowMovers,
      zeroSaleActiveItems,
    };

    if (query.format === "csv") {
      const csv = `\uFEFF${buildCsv(dishes)}`;
      const safeSlug = slug.replace(/[^a-z0-9-]/gi, "-");
      return new Response(csv, {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="dish-sales-${safeSlug}-${range.from}-to-${range.to}.csv"`,
          "Cache-Control": "no-store",
        },
      });
    }

    return Response.json(payload, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return internalError(error);
  }
}
