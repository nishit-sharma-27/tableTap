import { randomUUID } from "node:crypto";
import { z } from "zod";
import { prisma } from "../../../../lib/prisma";
import { errorResponse, internalError } from "../../../../lib/api";

export const runtime = "nodejs";

const bodySchema = z.object({
  slug: z.string().min(1).max(120),
  tableNumber: z.string().min(1).max(20),
  pin: z.string().regex(/^\d{4}$/),
  guestName: z.string().max(100).optional(),
  mode: z.enum(["menu", "bill"]),
});

export async function POST(request) {
  let body;
  try {
    body = bodySchema.parse(await request.json());
  } catch (error) {
    return errorResponse("Invalid session verification details.", 400);
  }

  try {
    const restaurant = await prisma.restaurants.findUnique({
      where: { slug: body.slug },
      select: { id: true, name: true },
    });
    if (!restaurant) return errorResponse("Restaurant not found.", 404);

    const tableNumberCandidates = [...new Set([
      body.tableNumber,
      body.tableNumber.padStart(2, "0"),
      body.tableNumber.replace(/^0+(?=\d)/, ""),
    ])];
    const table = await prisma.tables.findFirst({
      where: {
        restaurant_id: restaurant.id,
        table_number: { in: tableNumberCandidates },
      },
    });
    if (!table) return errorResponse("Table not found.", 404);
    if (table.current_pin !== body.pin) {
      return errorResponse("That PIN is incorrect or may have been rotated. Check the current PIN on the table stand or ask staff.", 401);
    }

    const session = await prisma.$transaction(async (tx) => {
      const existing = await tx.table_sessions.findFirst({
        where: {
          restaurant_id: restaurant.id,
          table_id: table.id,
          status: { in: ["active", "bill_requested"] },
        },
        orderBy: { started_at: "desc" },
      });
      if (existing) return existing;
      if (body.mode === "bill") {
        throw Object.assign(new Error("There is no active session to join at this table. Start a new table session instead."), { status: 409 });
      }

      const created = await tx.table_sessions.create({
        data: {
          id: randomUUID(),
          restaurant_id: restaurant.id,
          table_id: table.id,
          guest_name: body.guestName?.trim() || null,
          pin_verified: body.pin,
          status: "active",
        },
      });
      await tx.tables.update({
        where: { id: table.id },
        data: { status: "occupied", active_session_id: created.id },
      });
      return created;
    });

    return Response.json({
      session: {
        id: session.id,
        status: session.status,
        tableId: table.id,
        tableNumber: table.table_number,
        restaurant: restaurant.name,
      },
      mode: body.mode,
    });
  } catch (error) {
    if (error.status) return errorResponse(error.message, error.status);
    return internalError(error);
  }
}
