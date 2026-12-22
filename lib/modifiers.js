import { randomUUID } from "node:crypto";
import { decimalToNumber } from "./billing";

function roundMoney(value) {
  return Number(Number(value || 0).toFixed(2));
}

/**
 * Validates and resolves selected modifier IDs strictly against DB rows for
 * the given menuItemId inside a Prisma transaction. Never trusts client labels
 * or extra_price values. Rejects invalid or cross-item IDs with HTTP 400.
 */
export async function resolveItemModifiersInTx(tx, menuItemId, rawModifierIds) {
  if (!Array.isArray(rawModifierIds) || rawModifierIds.length === 0) {
    return { snapshot: [], modifierTotal: 0 };
  }

  const uniqueIds = [...new Set(rawModifierIds.filter((id) => typeof id === "string" && id.trim().length > 0))];
  if (uniqueIds.length === 0) {
    return { snapshot: [], modifierTotal: 0 };
  }

  const rows = await tx.item_modifiers.findMany({
    where: {
      id: { in: uniqueIds },
      menu_item_id: menuItemId,
      is_active: true,
    },
    orderBy: [{ sort_order: "asc" }, { label: "asc" }],
    select: {
      id: true,
      label: true,
      extra_price: true,
    },
  });

  if (rows.length !== uniqueIds.length) {
    throw Object.assign(
      new Error("One or more selected customizations are invalid or unavailable for this dish."),
      { status: 400 },
    );
  }

  let modifierTotalCents = 0;
  const snapshot = rows.map((row) => {
    const extraPrice = roundMoney(decimalToNumber(row.extra_price));
    modifierTotalCents += Math.round(extraPrice * 100);
    return {
      id: row.id,
      label: row.label,
      extra_price: extraPrice,
    };
  });

  return {
    snapshot,
    modifierTotal: roundMoney(modifierTotalCents / 100),
  };
}

/**
 * Replaces/syncs the modifier list for a dish inside a transaction.
 * Existing modifier IDs are updated in place; omitted IDs are deleted;
 * historical orders keep their immutable JSON snapshot in order_items.selected_modifiers.
 */
export async function syncItemModifiersInTx(tx, menuItemId, modifiersInput) {
  const existing = await tx.item_modifiers.findMany({
    where: { menu_item_id: menuItemId },
    select: { id: true },
  });
  const existingIds = new Set(existing.map((entry) => entry.id));
  const keptIds = new Set();

  for (let index = 0; index < modifiersInput.length; index += 1) {
    const entry = modifiersInput[index];
    const cleanLabel = String(entry.label || "").trim().slice(0, 60);
    if (!cleanLabel) continue;
    const cleanPrice = roundMoney(Math.max(0, Number(entry.extra_price || 0)));
    const isActive = entry.is_active !== false;

    if (entry.id && existingIds.has(entry.id)) {
      await tx.item_modifiers.update({
        where: { id: entry.id },
        data: {
          label: cleanLabel,
          extra_price: cleanPrice,
          sort_order: index,
          is_active: isActive,
        },
      });
      keptIds.add(entry.id);
    } else {
      const created = await tx.item_modifiers.create({
        data: {
          id: randomUUID(),
          menu_item_id: menuItemId,
          label: cleanLabel,
          extra_price: cleanPrice,
          sort_order: index,
          is_active: isActive,
        },
        select: { id: true },
      });
      keptIds.add(created.id);
    }
  }

  const idsToDelete = [...existingIds].filter((id) => !keptIds.has(id));
  if (idsToDelete.length > 0) {
    await tx.item_modifiers.deleteMany({
      where: {
        menu_item_id: menuItemId,
        id: { in: idsToDelete },
      },
    });
  }

  return tx.item_modifiers.findMany({
    where: { menu_item_id: menuItemId },
    orderBy: [{ sort_order: "asc" }, { label: "asc" }],
  });
}

export function normalizeSelectedModifiers(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((entry) => entry && typeof entry.label === "string" && entry.label.trim().length > 0)
    .map((entry) => ({
      id: entry.id || entry.label,
      label: String(entry.label).trim(),
      extra_price: roundMoney(decimalToNumber(entry.extra_price)),
    }));
}

export function modifierCartKey(menuItemId, portion, modifierIds = []) {
  const sorted = [...new Set((modifierIds || []).filter(Boolean))].sort().join(",");
  return `${menuItemId}_${String(portion || "full").toLowerCase()}_${sorted}`;
}
