import { randomInt } from "node:crypto";
import { z } from "zod";
import { prisma } from "../../../../../../lib/prisma";
import { requireRestaurantAccess } from "../../../../../../lib/auth";
import { errorResponse, internalError } from "../../../../../../lib/api";

export const runtime = "nodejs";

export async function PATCH(_request, { params }) {
  let tableId;
  try {
    tableId = z.string().min(1).max(36).parse((await params).tableId);
  } catch (error) {
    return errorResponse("Invalid table ID.", 400);
  }

  try {
    const table = await prisma.tables.findUnique({ where: { id: tableId } });
    if (!table) return errorResponse("Table not found.", 404);
    const auth = await requireRestaurantAccess(_request, table.restaurant_id, ["owner"]);
    if (auth.response) return auth.response;
    const updated = await prisma.tables.update({
      where: { id: tableId },
      data: { current_pin: String(randomInt(0, 10000)).padStart(4, "0") },
      select: { id: true, table_number: true, current_pin: true },
    });
    return Response.json({ table: updated });
  } catch (error) {
    return internalError(error);
  }
}
