import { z } from "zod";
import { prisma } from "../../../../../lib/prisma";
import { requireRestaurantAccess } from "../../../../../lib/auth";
import { errorResponse, internalError } from "../../../../../lib/api";

export const runtime = "nodejs";

const schema = z.object({ is_open: z.boolean() }).strict();

export async function PATCH(request, { params }) {
  let slug;
  let body;
  try {
    slug = z.string().min(1).max(120).parse((await params).slug);
    body = schema.parse(await request.json());
  } catch (error) {
    return errorResponse("Invalid restaurant status update.", 400);
  }

  try {
    const existing = await prisma.restaurants.findUnique({ where: { slug }, select: { id: true } });
    if (!existing) return errorResponse("Restaurant not found.", 404);
    const auth = await requireRestaurantAccess(request, existing.id, ["owner"]);
    if (auth.response) return auth.response;

    const restaurant = await prisma.restaurants.update({
      where: { slug },
      data: { is_open: body.is_open },
      select: { id: true, name: true, slug: true, is_open: true },
    });
    return Response.json({ restaurant });
  } catch (error) {
    if (error.code === "P2025") return errorResponse("Restaurant not found.", 404);
    return internalError(error);
  }
}
