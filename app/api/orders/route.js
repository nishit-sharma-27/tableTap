import { randomUUID } from "node:crypto";
import { z } from "zod";
import { prisma } from "../../../lib/prisma";
import { decimalToNumber, toPlainNumbers } from "../../../lib/billing";
import { requireRestaurantAccess } from "../../../lib/auth";
import { decrementStockInTx } from "../../../lib/stock";
import { resolveItemModifiersInTx } from "../../../lib/modifiers";
import { errorResponse, internalError } from "../../../lib/api";

export const runtime = "nodejs";

const bodySchema = z.object({
  sessionId: z.string().min(1).max(36),
  kitchenNotes: z.string().max(500).optional(),
  items: z.array(
    z.union([
      z.object({
        menuItemId: z.string().min(1).max(36),
        portion: z.enum(["half", "full"]).default("full"),
        quantity: z.number().int().min(1).max(99),
        modifierIds: z.array(z.string().min(1).max(36)).max(20).optional(),
      }),
      z.object({
        walkInName: z.string().trim().min(1).max(150),
        unitPrice: z.number().positive().max(100000),
        isVeg: z.boolean().default(true),
        portion: z.enum(["half", "full"]).default("full"),
        quantity: z.number().int().min(1).max(99),
      }),
    ]),
  ).min(1).max(100),
});

export async function POST(request) {
  let body;
  try {
    body = bodySchema.parse(await request.json());
  } catch (error) {
    return errorResponse("Invalid order details.", 400);
  }

  try {
    if (body.items.some((item) => item.walkInName)) {
      const session = await prisma.table_sessions.findUnique({
        where: { id: body.sessionId },
        select: { restaurant_id: true },
      });
      if (!session) return errorResponse("An active table session is required.", 409);
      const auth = await requireRestaurantAccess(request, session.restaurant_id, ["owner"]);
      if (auth.response) return auth.response;
    }

    const result = await prisma.$transaction(async (tx) => {
      const session = await tx.table_sessions.findUnique({
        where: { id: body.sessionId },
        include: { restaurants: true },
      });
      if (!session || !["active", "bill_requested"].includes(session.status)) {
        throw Object.assign(new Error("An active table session is required."), { status: 409 });
      }
      if (!session.restaurants.is_open) {
        throw Object.assign(new Error("Restaurant is currently closed. New orders are paused."), { status: 403 });
      }
      const onlineInvoice = await tx.invoices.findUnique({
        where: { session_id: session.id },
        select: { payment_status: true, razorpay_order_id: true },
      });
      if (onlineInvoice?.payment_status === "pending" && onlineInvoice.razorpay_order_id) {
        throw Object.assign(new Error("An online payment is in progress. Complete it before adding more items."), { status: 409 });
      }

      const menuItems = await tx.menu_items.findMany({
        where: {
          id: { in: body.items.filter((item) => item.menuItemId).map((item) => item.menuItemId) },
          restaurant_id: session.restaurant_id,
        },
      });
      const menuById = new Map(menuItems.map((item) => [item.id, item]));
      const snapshots = [];
      for (const requested of body.items) {
        if (requested.walkInName) {
          snapshots.push({
            id: randomUUID(),
            restaurant_id: session.restaurant_id,
            menu_item_id: null,
            item_name: requested.walkInName,
            is_veg: requested.isVeg,
            portion: requested.portion,
            unit_price: requested.unitPrice,
            quantity: requested.quantity,
            is_plated: false,
          });
          continue;
        }

        const menuItem = menuById.get(requested.menuItemId);
        if (!menuItem || !menuItem.is_available) {
          throw Object.assign(new Error("One or more selected menu items are unavailable."), { status: 409 });
        }
        if (requested.portion === "half" && (!menuItem.has_half_portion || !menuItem.price_half)) {
          throw Object.assign(new Error(`${menuItem.name} is not available in a half portion.`), { status: 400 });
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
          restaurant_id: session.restaurant_id,
          menu_item_id: menuItem.id,
          item_name: menuItem.name,
          is_veg: menuItem.is_veg,
          portion: requested.portion,
          unit_price: Number((basePrice + modifierTotal).toFixed(2)),
          quantity: requested.quantity,
          selected_modifiers: modifiersSnapshot.length ? modifiersSnapshot : null,
          is_plated: false,
        });
      }

      await decrementStockInTx(tx, session.restaurant_id, body.items);

      const latestRound = await tx.order_rounds.findFirst({
        where: { session_id: session.id },
        orderBy: { round_number: "desc" },
        select: { round_number: true },
      });
      const round = await tx.order_rounds.create({
        data: {
          id: randomUUID(),
          restaurant_id: session.restaurant_id,
          session_id: session.id,
          table_id: session.table_id,
          round_number: (latestRound?.round_number || 0) + 1,
          status: "new",
          kitchen_notes: body.kitchenNotes?.trim() || null,
          order_items: { create: snapshots },
        },
        include: { order_items: true },
      });
      return round;
    });

    return Response.json({ round: toPlainNumbers(result) }, { status: 201 });
  } catch (error) {
    if (error.status) return errorResponse(error.message, error.status);
    return internalError(error);
  }
}
