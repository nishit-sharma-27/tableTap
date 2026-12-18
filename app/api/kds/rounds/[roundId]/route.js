import { z } from "zod";
import { prisma } from "../../../../../lib/prisma";
import { toPlainNumbers } from "../../../../../lib/billing";
import { requireRestaurantAccess } from "../../../../../lib/auth";
import { errorResponse, internalError } from "../../../../../lib/api";

export const runtime = "nodejs";

const schema = z.object({
  status: z.enum(["preparing", "ready", "served", "cancelled"]),
});

const transitions = {
  new: ["preparing"],
  preparing: ["ready"],
  ready: ["served", "cancelled"],
};

export async function PATCH(request, { params }) {
  let roundId;
  let body;
  try {
    roundId = z.string().min(1).max(36).parse((await params).roundId);
    body = schema.parse(await request.json());
  } catch (error) {
    return errorResponse("Invalid round update.", 400);
  }

  try {
    const round = await prisma.order_rounds.findUnique({ where: { id: roundId } });
    if (!round) return errorResponse("Order round not found.", 404);
    const auth = await requireRestaurantAccess(request, round.restaurant_id, ["owner", "kitchen", "waiter"]);
    if (auth.response) return auth.response;
    if (!transitions[round.status]?.includes(body.status)) {
      return errorResponse(`Cannot transition a round from ${round.status} to ${body.status}.`, 409);
    }

    const now = new Date();
    const updated = await prisma.order_rounds.update({
      where: { id: roundId },
      data: {
        status: body.status,
        ...(body.status === "preparing" ? { accepted_at: now } : {}),
        ...(body.status === "ready" ? { ready_at: now } : {}),
        ...(body.status === "served" ? { served_at: now } : {}),
      },
      include: { order_items: true },
    });
    return Response.json({ round: toPlainNumbers(updated) });
  } catch (error) {
    return internalError(error);
  }
}
