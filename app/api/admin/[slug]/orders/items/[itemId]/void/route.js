import { z } from "zod";
import { prisma } from "../../../../../../../../lib/prisma";
import { requireRestaurantAccess } from "../../../../../../../../lib/auth";
import { decimalToNumber, toPlainNumbers } from "../../../../../../../../lib/billing";
import { logAuditEvent } from "../../../../../../../../lib/audit";
import { restockItemInTx } from "../../../../../../../../lib/stock";
import { errorResponse, internalError } from "../../../../../../../../lib/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({
  reason: z.string().trim().min(3, "Please provide a reason (at least 3 characters).").max(500),
  restock: z.boolean().optional().default(false),
});

export async function POST(request, { params }) {
  let body;
  try {
    body = bodySchema.parse(await request.json());
  } catch (error) {
    const msg = error?.issues?.[0]?.message || "Please provide a valid void reason (min 3 characters).";
    return errorResponse(msg, 400);
  }

  try {
    const { slug, itemId } = await params;
    if (typeof slug !== "string" || slug.length < 1 || slug.length > 120) {
      return errorResponse("Invalid restaurant.", 400);
    }
    if (typeof itemId !== "string" || itemId.length < 1 || itemId.length > 36) {
      return errorResponse("Invalid order item.", 400);
    }

    const restaurant = await prisma.restaurants.findUnique({
      where: { slug },
      select: { id: true, name: true },
    });
    if (!restaurant) return errorResponse("Restaurant not found.", 404);

    const auth = await requireRestaurantAccess(request, restaurant.id, ["owner"]);
    if (auth.response) return auth.response;

    const outcome = await prisma.$transaction(async (tx) => {
      const item = await tx.order_items.findFirst({
        where: { id: itemId, restaurant_id: restaurant.id },
        include: {
          order_rounds: {
            include: {
              order_items: { select: { id: true, unit_price: true, quantity: true } },
              table_sessions: {
                select: {
                  id: true,
                  status: true,
                  table_id: true,
                  order_rounds: {
                    include: {
                      order_items: { select: { id: true, unit_price: true, quantity: true } },
                    },
                  },
                  invoices: {
                    select: { payment_status: true, razorpay_order_id: true },
                  },
                },
              },
            },
          },
        },
      });

      if (!item) {
        throw Object.assign(new Error("Order item not found."), { status: 404 });
      }

      const session = item.order_rounds?.table_sessions;
      if (!session || !["active", "bill_requested"].includes(session.status)) {
        throw Object.assign(
          new Error("Cannot void an item from a settled or closed session."),
          { status: 409 },
        );
      }

      if (
        session.invoices?.payment_status === "pending" &&
        session.invoices?.razorpay_order_id
      ) {
        throw Object.assign(
          new Error("An online payment is currently pending for this table. Complete it before voiding items."),
          { status: 409 },
        );
      }

      const amountBefore = Number(
        session.order_rounds
          .flatMap((round) => round.order_items)
          .reduce(
            (sum, entry) => sum + decimalToNumber(entry.unit_price) * Number(entry.quantity),
            0,
          )
          .toFixed(2),
      );
      const itemAmount = Number(
        (decimalToNumber(item.unit_price) * Number(item.quantity)).toFixed(2),
      );
      const amountAfter = Number(Math.max(0, amountBefore - itemAmount).toFixed(2));

      await tx.order_items.delete({ where: { id: item.id } });

      let restocked = null;
      if (body.restock && item.menu_item_id) {
        restocked = await restockItemInTx(tx, restaurant.id, item.menu_item_id, item.quantity);
      }

      let roundRemoved = false;
      if (item.order_rounds.order_items.length <= 1) {
        await tx.order_rounds.delete({ where: { id: item.order_rounds.id } });
        roundRemoved = true;
      }

      const portionLabel = item.portion ? ` - ${item.portion}` : "";
      const restockNote = restocked ? ` • Restocked +${item.quantity} (${restocked.daily_stock_remaining}/${restocked.daily_stock_limit})` : "";
      const auditLog = await logAuditEvent({
        tx,
        restaurantId: restaurant.id,
        userId: auth.session.userId,
        entityType: "order_item",
        entityId: item.id,
        action: "void_item",
        reason: `${body.reason} (${item.quantity}x ${item.item_name}${portionLabel})${restockNote}`,
        amountBefore,
        amountAfter,
      });

      return {
        voidedItem: {
          id: item.id,
          itemName: item.item_name,
          portion: item.portion,
          quantity: item.quantity,
          itemAmount,
        },
        restocked,
        roundRemoved,
        amountBefore,
        amountAfter,
        auditLog,
      };
    });

    return Response.json(toPlainNumbers(outcome), { status: 200 });
  } catch (error) {
    if (error.status) return errorResponse(error.message, error.status);
    return internalError(error);
  }
}
