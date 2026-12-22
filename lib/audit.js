import { randomUUID } from "node:crypto";
import { prisma } from "./prisma";

function toNullableDecimalNumber(value) {
  if (value === null || value === undefined || value === "") return null;
  const num = typeof value?.toNumber === "function" ? value.toNumber() : Number(value);
  if (!Number.isFinite(num)) return null;
  return Number(num.toFixed(2));
}

export async function logAuditEvent({
  tx,
  restaurantId,
  userId = null,
  entityType,
  entityId,
  action,
  reason,
  amountBefore = null,
  amountAfter = null,
}) {
  const client = tx || prisma;
  const cleanReason = String(reason || "").trim();
  if (!restaurantId || !entityType || !entityId || !action || !cleanReason) {
    throw new Error("Audit event is missing required fields.");
  }

  return client.audit_logs.create({
    data: {
      id: randomUUID(),
      restaurant_id: restaurantId,
      user_id: userId || null,
      entity_type: String(entityType).slice(0, 40),
      entity_id: String(entityId).slice(0, 36),
      action: String(action).slice(0, 40),
      reason: cleanReason,
      amount_before: toNullableDecimalNumber(amountBefore),
      amount_after: toNullableDecimalNumber(amountAfter),
    },
  });
}
