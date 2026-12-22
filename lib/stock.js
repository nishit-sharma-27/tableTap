import { prisma } from "./prisma";

const TIME_ZONE = "Asia/Kolkata";

export function todayIstDateString(referenceDate = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(referenceDate);
  const byType = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${byType.year}-${byType.month}-${byType.day}`;
}

export function todayIstDateValue(referenceDate = new Date()) {
  return new Date(`${todayIstDateString(referenceDate)}T00:00:00.000Z`);
}

function toYmd(value) {
  if (!value) return "";
  if (typeof value === "string") return value.slice(0, 10);
  if (value instanceof Date && Number.isFinite(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }
  return "";
}

export function isStockStale(stockResetAt, referenceDate = new Date()) {
  if (!stockResetAt) return true;
  return toYmd(stockResetAt) < todayIstDateString(referenceDate);
}

/**
 * Resets any tracked menu item whose stock_reset_at is missing or earlier than
 * today in IST (Asia/Kolkata). Restores is_available = true ONLY when the item
 * had been auto-86'd (daily_stock_remaining <= 0). Manual sold-out toggles on
 * items that still had remaining stock are left intact.
 */
export async function resetStaleStockForRestaurant(txOrPrisma, restaurantId) {
  const client = txOrPrisma || prisma;
  const todayStr = todayIstDateString();
  const todayDate = todayIstDateValue();

  const tracked = await client.menu_items.findMany({
    where: {
      restaurant_id: restaurantId,
      daily_stock_limit: { not: null },
      OR: [
        { stock_reset_at: null },
        { stock_reset_at: { lt: todayDate } },
      ],
    },
    select: {
      id: true,
      daily_stock_limit: true,
      daily_stock_remaining: true,
      is_available: true,
      stock_reset_at: true,
    },
  });

  if (!tracked.length) return 0;

  let resetCount = 0;
  for (const item of tracked) {
    if (!isStockStale(item.stock_reset_at)) continue;
    const wasAuto86 = !item.is_available && (item.daily_stock_remaining ?? 0) <= 0;
    const res = await client.menu_items.updateMany({
      where: {
        id: item.id,
        restaurant_id: restaurantId,
        OR: [
          { stock_reset_at: null },
          { stock_reset_at: { lt: todayDate } },
        ],
      },
      data: {
        daily_stock_remaining: item.daily_stock_limit,
        stock_reset_at: todayDate,
        ...(wasAuto86 ? { is_available: true } : {}),
      },
    });
    if (res.count > 0) resetCount += res.count;
  }

  // Keep variable referenced for clarity
  void todayStr;
  return resetCount;
}

/**
 * Atomically decrements daily_stock_remaining for every tracked menu item in
 * the requested order. Aggregates duplicate menuItemId entries (e.g., Half + Full).
 * Throws HTTP 409 with a clear message if remaining stock is insufficient,
 * rolling back the surrounding transaction. Sets is_available = false when stock hits 0.
 */
export async function decrementStockInTx(tx, restaurantId, requestedItems) {
  const qtyByItemId = new Map();
  for (const entry of requestedItems || []) {
    if (!entry?.menuItemId) continue;
    qtyByItemId.set(
      entry.menuItemId,
      (qtyByItemId.get(entry.menuItemId) || 0) + Number(entry.quantity || 0),
    );
  }
  if (!qtyByItemId.size) return;

  await resetStaleStockForRestaurant(tx, restaurantId);

  const ids = [...qtyByItemId.keys()];
  const rows = await tx.menu_items.findMany({
    where: { id: { in: ids }, restaurant_id: restaurantId },
    select: {
      id: true,
      name: true,
      is_available: true,
      daily_stock_limit: true,
      daily_stock_remaining: true,
    },
  });
  const byId = new Map(rows.map((row) => [row.id, row]));

  for (const [menuItemId, totalQty] of qtyByItemId) {
    const item = byId.get(menuItemId);
    if (!item || item.daily_stock_limit === null || item.daily_stock_limit === undefined) {
      continue;
    }

    const updated = await tx.menu_items.updateMany({
      where: {
        id: item.id,
        restaurant_id: restaurantId,
        daily_stock_remaining: { gte: totalQty },
      },
      data: {
        daily_stock_remaining: { decrement: totalQty },
      },
    });

    if (updated.count === 0) {
      const latest = await tx.menu_items.findUnique({
        where: { id: item.id },
        select: { daily_stock_remaining: true },
      });
      const left = Math.max(0, Number(latest?.daily_stock_remaining ?? 0));
      throw Object.assign(
        new Error(`Only ${left} left for ${item.name} — please update your cart.`),
        { status: 409, code: "OUT_OF_STOCK", menuItemId: item.id, remaining: left },
      );
    }

    // Auto-86 when remaining hits 0
    await tx.menu_items.updateMany({
      where: {
        id: item.id,
        restaurant_id: restaurantId,
        daily_stock_remaining: { lte: 0 },
      },
      data: {
        daily_stock_remaining: 0,
        is_available: false,
      },
    });
  }
}

/**
 * Restores daily_stock_remaining when an item is voided (capped at daily_stock_limit).
 * Also restores is_available = true if the dish had been auto-86'd at 0.
 */
export async function restockItemInTx(tx, restaurantId, menuItemId, quantity) {
  if (!menuItemId || !(Number(quantity) > 0)) return null;
  const item = await tx.menu_items.findFirst({
    where: { id: menuItemId, restaurant_id: restaurantId },
    select: {
      id: true,
      daily_stock_limit: true,
      daily_stock_remaining: true,
      is_available: true,
    },
  });
  if (!item || item.daily_stock_limit === null || item.daily_stock_limit === undefined) {
    return null;
  }

  const currentRemaining = Math.max(0, Number(item.daily_stock_remaining ?? 0));
  const nextRemaining = Math.min(item.daily_stock_limit, currentRemaining + Number(quantity));
  const shouldReenable = !item.is_available && currentRemaining === 0 && nextRemaining > 0;

  return tx.menu_items.update({
    where: { id: item.id },
    data: {
      daily_stock_remaining: nextRemaining,
      ...(shouldReenable ? { is_available: true } : {}),
    },
    select: {
      id: true,
      daily_stock_limit: true,
      daily_stock_remaining: true,
      is_available: true,
    },
  });
}

/**
 * Manual morning opening reset: resets every tracked menu item back to its
 * daily_stock_limit for today IST and re-enables availability.
 */
export async function resetAllStockForRestaurant(restaurantId) {
  const todayDate = todayIstDateValue();
  return prisma.$transaction(async (tx) => {
    const tracked = await tx.menu_items.findMany({
      where: {
        restaurant_id: restaurantId,
        daily_stock_limit: { not: null },
      },
      select: { id: true, daily_stock_limit: true },
    });

    for (const item of tracked) {
      await tx.menu_items.update({
        where: { id: item.id },
        data: {
          daily_stock_remaining: item.daily_stock_limit,
          stock_reset_at: todayDate,
          is_available: true,
        },
      });
    }

    return { resetCount: tracked.length, resetDate: todayIstDateString() };
  });
}
