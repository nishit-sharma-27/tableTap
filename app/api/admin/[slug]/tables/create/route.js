import { randomInt, randomUUID } from "node:crypto";
import { z } from "zod";
import { prisma } from "../../../../../../lib/prisma";
import { toPlainNumbers } from "../../../../../../lib/billing";
import { requireRestaurantAccess } from "../../../../../../lib/auth";
import { errorResponse, internalError } from "../../../../../../lib/api";

export const runtime = "nodejs";

const schema = z.object({
  tableNumber: z.string().trim().min(1).max(20).optional(),
  displayName: z.string().trim().max(50).optional(),
  capacity: z.number().int().min(1).max(100).default(4),
}).strict();

export async function POST(request, { params }) {
  let slug;
  let body;
  try {
    slug = z.string().min(1).max(120).parse((await params).slug);
    body = schema.parse(await request.json().catch(() => ({})));
  } catch (error) {
    return errorResponse("Invalid table details.", 400);
  }

  try {
    const restaurant = await prisma.restaurants.findUnique({
      where: { slug },
      select: { id: true },
    });
    if (!restaurant) return errorResponse("Restaurant not found.", 404);
    const auth = await requireRestaurantAccess(request, restaurant.id, ["owner"]);
    if (auth.response) return auth.response;

    const table = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM restaurants WHERE slug = ${slug} FOR UPDATE`;
      const restaurant = await tx.restaurants.findUnique({
        where: { slug },
        select: { id: true, max_tables: true },
      });
      if (!restaurant) throw Object.assign(new Error("Restaurant not found."), { status: 404 });

      const existing = await tx.tables.findMany({
        where: { restaurant_id: restaurant.id, table_number: { not: "COUNTER" } },
        select: { table_number: true },
      });
      if (existing.length >= restaurant.max_tables) {
        throw Object.assign(new Error(`Your current plan allows up to ${restaurant.max_tables} tables. Upgrade your plan to add more.`), { status: 403 });
      }

      const usedNumbers = new Set(existing.map((item) => item.table_number));
      let tableNumber = body.tableNumber;
      if (!tableNumber) {
        let next = 1;
        do {
          tableNumber = String(next).padStart(2, "0");
          next += 1;
        } while (usedNumbers.has(tableNumber) || usedNumbers.has(String(Number(tableNumber))));
      } else if (usedNumbers.has(tableNumber)) {
        throw Object.assign(new Error("That table number already exists."), { status: 409 });
      }

      return tx.tables.create({
        data: {
          id: randomUUID(),
          restaurant_id: restaurant.id,
          table_number: tableNumber,
          display_name: body.displayName?.trim() || `Table ${tableNumber}`,
          capacity: body.capacity,
          current_pin: String(randomInt(0, 10000)).padStart(4, "0"),
          status: "free",
        },
      });
    });
    return Response.json({ table: toPlainNumbers(table) }, { status: 201 });
  } catch (error) {
    if (error.status) return errorResponse(error.message, error.status);
    if (error.code === "P2002") return errorResponse("That table number already exists.", 409);
    return internalError(error);
  }
}
