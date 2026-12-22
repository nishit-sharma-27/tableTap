import { randomInt } from "node:crypto";
import { z } from "zod";
import { prisma } from "../../../../../../lib/prisma";
import { requireRestaurantAccess } from "../../../../../../lib/auth";
import { errorResponse, internalError } from "../../../../../../lib/api";

export const runtime = "nodejs";

const schema = z.object({
  skipOccupied: z.boolean().default(false),
}).strict();

export async function POST(request, { params }) {
  let slug;
  let body;
  try {
    slug = z.string().min(1).max(120).parse((await params).slug);
    body = schema.parse(await request.json().catch(() => ({})));
  } catch (error) {
    return errorResponse("Invalid PIN rotation request.", 400);
  }

  try {
    const restaurant = await prisma.restaurants.findUnique({
      where: { slug },
      select: { id: true },
    });
    if (!restaurant) return errorResponse("Restaurant not found.", 404);
    const auth = await requireRestaurantAccess(request, restaurant.id, ["owner"]);
    if (auth.response) return auth.response;

    const result = await prisma.$transaction(async (tx) => {
      const restaurant = await tx.restaurants.findUnique({ where: { slug }, select: { id: true } });
      if (!restaurant) throw Object.assign(new Error("Restaurant not found."), { status: 404 });
      const tables = await tx.tables.findMany({
        where: { restaurant_id: restaurant.id, table_number: { not: "COUNTER" } },
        select: { id: true, table_number: true, status: true },
      });
      const selected = body.skipOccupied ? tables.filter((table) => table.status === "free") : tables;
      const updated = await Promise.all(selected.map((table) => tx.tables.update({
        where: { id: table.id },
        data: { current_pin: String(randomInt(0, 10000)).padStart(4, "0") },
        select: { id: true, table_number: true, current_pin: true, status: true },
      })));
      return { tables: updated, rotatedCount: updated.length, skippedCount: tables.length - updated.length };
    });
    return Response.json(result);
  } catch (error) {
    if (error.status) return errorResponse(error.message, error.status);
    return internalError(error);
  }
}
