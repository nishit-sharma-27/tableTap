import { randomUUID } from "node:crypto";
import { z } from "zod";
import { prisma } from "../../../../../lib/prisma";
import { calculateBill, decimalToNumber, toPlainNumbers } from "../../../../../lib/billing";
import { requireRestaurantAccess } from "../../../../../lib/auth";
import { decrementStockInTx } from "../../../../../lib/stock";
import { resolveItemModifiersInTx } from "../../../../../lib/modifiers";
import { errorResponse, internalError } from "../../../../../lib/api";
import { SYSTEM_COUNTER_TABLE_NUMBER } from "../../../../../lib/order-labels";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const IST_OFFSET_MINUTES = 330;

const bodySchema = z.object({
  orderType: z.enum(["dine_in", "takeaway", "car_dine_in"]),
  tableId: z.string().min(1).max(36).optional(),
  sessionId: z.string().min(1).max(36).optional(),
  vehicleNo: z.string().trim().max(20).optional(),
  guestName: z.string().trim().max(100).optional(),
  kitchenNotes: z.string().trim().max(500).optional(),
  items: z
    .array(
      z.object({
        menuItemId: z.string().min(1).max(36),
        portion: z.enum(["half", "full"]).default("full"),
        quantity: z.number().int().min(1).max(99),
        note: z.string().trim().max(120).optional(),
        modifierIds: z.array(z.string().min(1).max(36)).max(20).optional(),
      }),
    )
    .min(1, "Add at least one dish.")
    .max(100),
});

function currentIstDayRange() {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  const year = Number(values.year);
  const month = Number(values.month);
  const day = Number(values.day);
  return {
    start: new Date(Date.UTC(year, month - 1, day) - IST_OFFSET_MINUTES * 60_000),
    end: new Date(Date.UTC(year, month - 1, day + 1) - IST_OFFSET_MINUTES * 60_000),
  };
}

function normalizeVehicleNo(raw) {
  const cleaned = String(raw || "")
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, "")
    .slice(0, 20);
  return cleaned || null;
}

export async function POST(request, { params }) {
  let body;
  try {
    body = bodySchema.parse(await request.json());
  } catch (error) {
    return errorResponse(error?.issues?.[0]?.message || "Invalid waiter order details.", 400);
  }

  try {
    const { slug } = await params;
    if (typeof slug !== "string" || slug.length < 1 || slug.length > 120) {
      return errorResponse("Invalid restaurant.", 400);
    }

    const restaurant = await prisma.restaurants.findUnique({
      where: { slug },
      select: { id: true, name: true, gst_rate: true, is_open: true },
    });
    if (!restaurant) return errorResponse("Restaurant not found.", 404);

    const auth = await requireRestaurantAccess(request, restaurant.id, ["waiter", "owner"]);
    if (auth.response) return auth.response;

    if (!restaurant.is_open) {
      return errorResponse("Restaurant is currently closed. New orders are paused.", 403);
    }

    const created = await prisma.$transaction(async (tx) => {
      // Authoritative menu validation & DB pricing
      const requestedIds = [...new Set(body.items.map((item) => item.menuItemId))];
      const menuItems = await tx.menu_items.findMany({
        where: { id: { in: requestedIds }, restaurant_id: restaurant.id },
      });
      const menuById = new Map(menuItems.map((item) => [item.id, item]));
      const snapshots = [];
      const itemNotes = [];

      for (const requested of body.items) {
        const menuItem = menuById.get(requested.menuItemId);
        if (!menuItem || !menuItem.is_available) {
          throw Object.assign(
            new Error("One or more selected menu items are currently unavailable."),
            { status: 409 },
          );
        }
        if (requested.portion === "half" && (!menuItem.has_half_portion || !menuItem.price_half)) {
          throw Object.assign(
            new Error(`${menuItem.name} is not available in a half portion.`),
            { status: 400 },
          );
        }
        const { snapshot: modifiersSnapshot, modifierTotal } = await resolveItemModifiersInTx(
          tx,
          menuItem.id,
          requested.modifierIds,
        );
        const basePrice = requested.portion === "half"
          ? decimalToNumber(menuItem.price_half)
          : decimalToNumber(menuItem.price_full);
        snapshots.push({
          id: randomUUID(),
          restaurant_id: restaurant.id,
          menu_item_id: menuItem.id,
          item_name: menuItem.name,
          is_veg: menuItem.is_veg,
          portion: requested.portion,
          unit_price: Number((basePrice + modifierTotal).toFixed(2)),
          quantity: requested.quantity,
          selected_modifiers: modifiersSnapshot.length ? modifiersSnapshot : null,
          is_plated: false,
        });
        if (requested.note?.trim()) {
          itemNotes.push(`${menuItem.name}: ${requested.note.trim()}`);
        }
      }

      await decrementStockInTx(tx, restaurant.id, body.items);

      const combinedNotes = [body.kitchenNotes?.trim() || "", ...itemNotes]
        .filter(Boolean)
        .join(" | ")
        .slice(0, 500) || null;

      let session;
      let targetTableId;

      if (body.orderType === "dine_in") {
        if (!body.tableId) {
          throw Object.assign(new Error("Select a dine-in table first."), { status: 400 });
        }
        const table = await tx.tables.findFirst({
          where: {
            id: body.tableId,
            restaurant_id: restaurant.id,
            table_number: { not: SYSTEM_COUNTER_TABLE_NUMBER },
          },
        });
        if (!table) {
          throw Object.assign(new Error("Table not found."), { status: 404 });
        }
        targetTableId = table.id;

        if (table.active_session_id) {
          const existing = await tx.table_sessions.findUnique({
            where: { id: table.active_session_id },
            include: {
              invoices: { select: { payment_status: true, razorpay_order_id: true } },
            },
          });
          if (!existing || !["active", "bill_requested"].includes(existing.status)) {
            throw Object.assign(
              new Error("This table session was just settled or closed. Please refresh and try again."),
              { status: 409 },
            );
          }
          if (
            existing.invoices?.payment_status === "pending" &&
            existing.invoices?.razorpay_order_id
          ) {
            throw Object.assign(
              new Error("An online payment is currently pending for this table."),
              { status: 409 },
            );
          }
          session = existing;
        } else {
          // Authenticated staff bypass 4-digit guest PIN check
          session = await tx.table_sessions.create({
            data: {
              id: randomUUID(),
              restaurant_id: restaurant.id,
              table_id: table.id,
              guest_name: body.guestName?.trim() || null,
              pin_verified: "0000",
              status: "active",
              order_type: "dine_in",
            },
          });
          await tx.tables.update({
            where: { id: table.id },
            data: {
              status: "occupied",
              active_session_id: session.id,
            },
          });
        }
      } else if (body.sessionId) {
        // Append round to existing Parcel / Car Dine-In token
        const existing = await tx.table_sessions.findFirst({
          where: {
            id: body.sessionId,
            restaurant_id: restaurant.id,
            order_type: body.orderType,
          },
          include: {
            invoices: { select: { payment_status: true, razorpay_order_id: true } },
          },
        });
        if (!existing || !["active", "bill_requested"].includes(existing.status)) {
          throw Object.assign(
            new Error("This order token has already been settled or closed. Please refresh."),
            { status: 409 },
          );
        }
        if (
          existing.invoices?.payment_status === "pending" &&
          existing.invoices?.razorpay_order_id
        ) {
          throw Object.assign(
            new Error("An online payment is currently pending for this order."),
            { status: 409 },
          );
        }
        session = existing;
        targetTableId = existing.table_id;
      } else {
        // New Parcel / Car Dine-In session with sequential daily IST token
        await tx.$queryRaw`SELECT id FROM restaurants WHERE id = ${restaurant.id} FOR UPDATE`;

        let counterTable = await tx.tables.findFirst({
          where: {
            restaurant_id: restaurant.id,
            table_number: SYSTEM_COUNTER_TABLE_NUMBER,
          },
          select: { id: true },
        });
        if (!counterTable) {
          counterTable = await tx.tables.create({
            data: {
              id: randomUUID(),
              restaurant_id: restaurant.id,
              table_number: SYSTEM_COUNTER_TABLE_NUMBER,
              display_name: "Parcel / Car Counter",
              capacity: 1,
              current_pin: "0000",
              status: "free",
            },
            select: { id: true },
          });
        }
        targetTableId = counterTable.id;

        const prefix = body.orderType === "car_dine_in" ? "C-" : "P-";
        const { start, end } = currentIstDayRange();
        const todaySessions = await tx.table_sessions.findMany({
          where: {
            restaurant_id: restaurant.id,
            order_type: body.orderType,
            started_at: { gte: start, lt: end },
            token_no: { startsWith: prefix },
          },
          select: { token_no: true },
        });
        let maxSeq = 0;
        for (const row of todaySessions) {
          const num = Number(String(row.token_no || "").slice(prefix.length));
          if (Number.isInteger(num) && num > maxSeq) maxSeq = num;
        }
        const tokenNo = `${prefix}${String(maxSeq + 1).padStart(2, "0")}`;
        const vehicleNo = body.orderType === "car_dine_in"
          ? normalizeVehicleNo(body.vehicleNo)
          : null;

        session = await tx.table_sessions.create({
          data: {
            id: randomUUID(),
            restaurant_id: restaurant.id,
            table_id: counterTable.id,
            guest_name: body.guestName?.trim() || null,
            pin_verified: "0000",
            status: "active",
            order_type: body.orderType,
            token_no: tokenNo,
            vehicle_no: vehicleNo,
          },
        });
      }

      const latestRound = await tx.order_rounds.findFirst({
        where: { session_id: session.id },
        orderBy: { round_number: "desc" },
        select: { round_number: true },
      });

      const round = await tx.order_rounds.create({
        data: {
          id: randomUUID(),
          restaurant_id: restaurant.id,
          session_id: session.id,
          table_id: targetTableId,
          round_number: (latestRound?.round_number || 0) + 1,
          status: "new",
          kitchen_notes: combinedNotes,
          order_items: { create: snapshots },
        },
        include: { order_items: true },
      });

      const allRounds = await tx.order_rounds.findMany({
        where: { session_id: session.id },
        include: { order_items: true },
      });
      const bill = calculateBill(allRounds, restaurant);
      return { session, round, bill };
    });

    return Response.json(toPlainNumbers(created), { status: 201 });
  } catch (error) {
    if (error.status) return errorResponse(error.message, error.status);
    if (error.code === "P2002") {
      return errorResponse("This table already has an active session. Please refresh.", 409);
    }
    return internalError(error);
  }
}
