import { z } from "zod";
import { prisma } from "../../../../lib/prisma";
import { createSessionToken, sessionCookie, verifyPassword } from "../../../../lib/auth";
import { errorResponse, internalError } from "../../../../lib/api";

export const runtime = "nodejs";

const schema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(128),
}).strict();

export async function POST(request) {
  let body;
  try {
    body = schema.parse(await request.json());
    body.email = body.email.toLowerCase();
  } catch {
    return errorResponse("Enter a valid email and password.", 400);
  }

  try {
    const user = await prisma.users.findUnique({ where: { email: body.email } });
    if (!user || !(await verifyPassword(body.password, user.password_hash))) {
      return errorResponse("Email or password is incorrect.", 401);
    }
    if (!["owner", "kitchen", "waiter", "super_admin"].includes(user.role)) {
      return errorResponse("This account role is not permitted to sign in.", 403);
    }

    const restaurant = user.role === "super_admin"
      ? null
      : user.role === "owner"
        ? await prisma.restaurants.findFirst({
          where: { owner_id: user.id },
          orderBy: { created_at: "asc" },
          select: { id: true, name: true, slug: true },
        })
        : user.restaurant_id
          ? await prisma.restaurants.findUnique({
            where: { id: user.restaurant_id },
            select: { id: true, name: true, slug: true },
          })
          : null;

    if (user.role !== "super_admin" && !restaurant) {
      return errorResponse("This account is not associated with an active restaurant.", 403);
    }

    const publicUser = { id: user.id, full_name: user.full_name, email: user.email, role: user.role };
    const token = await createSessionToken({
      userId: user.id,
      role: user.role,
      restaurantId: restaurant?.id || null,
    });
    return Response.json(
      { user: publicUser, restaurant },
      { headers: { "Set-Cookie": sessionCookie(token) } },
    );
  } catch (error) {
    return internalError(error);
  }
}
