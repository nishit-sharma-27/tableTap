import { randomUUID } from "node:crypto";
import { z } from "zod";
import { prisma } from "../../../../../lib/prisma";
import { hashPassword, requireRestaurantAccess } from "../../../../../lib/auth";
import { errorResponse, internalError } from "../../../../../lib/api";

export const runtime = "nodejs";

const schema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(254),
  password: z.string().min(12).max(128),
  role: z.enum(["kitchen", "waiter"]),
}).strict();

export async function POST(request, { params }) {
  let slug;
  let body;
  try {
    slug = z.string().min(1).max(120).parse((await params).slug);
    body = schema.parse(await request.json());
    body.email = body.email.toLowerCase();
  } catch {
    return errorResponse("Enter a name, valid email, password of at least 12 characters, and staff role.", 400);
  }

  try {
    const restaurant = await prisma.restaurants.findUnique({
      where: { slug },
      select: { id: true },
    });
    if (!restaurant) return errorResponse("Restaurant not found.", 404);
    const auth = await requireRestaurantAccess(request, restaurant.id, ["owner"]);
    if (auth.response) return auth.response;

    const user = await prisma.users.create({
      data: {
        id: randomUUID(),
        full_name: body.fullName,
        email: body.email,
        password_hash: await hashPassword(body.password),
        role: body.role,
        restaurant_id: restaurant.id,
      },
      select: { id: true, full_name: true, email: true, role: true, restaurant_id: true },
    });
    return Response.json({ user }, { status: 201 });
  } catch (error) {
    if (error.code === "P2002") return errorResponse("An account already exists for that email.", 409);
    return internalError(error);
  }
}
