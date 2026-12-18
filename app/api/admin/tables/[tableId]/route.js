import { z } from "zod";
import { prisma } from "../../../../../lib/prisma";
import { requireRestaurantAccess } from "../../../../../lib/auth";
import { errorResponse, internalError } from "../../../../../lib/api";

export const runtime = "nodejs";

const idSchema = z.string().min(1).max(36);

export async function DELETE(request, { params }) {
  let tableId;
  try {
    tableId = idSchema.parse((await params).tableId);
  } catch (error) {
    return errorResponse("Invalid table ID.", 400);
  }

  try {
    const existing = await prisma.tables.findUnique({ where: { id: tableId } });
    if (!existing) return errorResponse("Table not found.", 404);
    const auth = await requireRestaurantAccess(request, existing.restaurant_id, ["owner"]);
    if (auth.response) return auth.response;

    await prisma.$transaction(async (tx) => {
      const table = await tx.tables.findUnique({ where: { id: tableId } });
      if (!table) throw Object.assign(new Error("Table not found."), { status: 404 });
      if (table.status !== "free" || table.active_session_id) {
        throw Object.assign(new Error("Only free tables without an active session can be deleted."), { status: 409 });
      }

      const session = await tx.table_sessions.findFirst({
        where: { table_id: tableId, status: { in: ["active", "bill_requested"] } },
        select: { id: true },
      });
      if (session) {
        throw Object.assign(new Error("This table still has an active session and cannot be deleted."), { status: 409 });
      }

      await tx.tables.delete({ where: { id: tableId } });
    });
    return Response.json({ deleted: true });
  } catch (error) {
    if (error.status) return errorResponse(error.message, error.status);
    if (error.code === "P2003") return errorResponse("This table has session or order history and cannot be deleted.", 409);
    return internalError(error);
  }
}
