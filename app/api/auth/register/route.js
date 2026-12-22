import { randomInt, randomUUID } from "node:crypto";
import { z } from "zod";
import { prisma } from "../../../../lib/prisma";
import { createSessionToken, hashPassword, sessionCookie } from "../../../../lib/auth";
import { errorResponse, internalError } from "../../../../lib/api";

export const runtime = "nodejs";

const schema = z.object({
  restaurantName: z.string().trim().min(2).max(150),
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(254),
  password: z.string().min(12).max(128),
}).strict();

function slugBase(name) {
  return name.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 100) || "restaurant";
}

export async function POST(request) {
  let body;
  try {
    body = schema.parse(await request.json());
    body.email = body.email.toLowerCase();
  } catch {
    return errorResponse("Enter a restaurant name, your name, a valid email, and a password of at least 12 characters.", 400);
  }

  try {
    if (await prisma.users.findUnique({ where: { email: body.email }, select: { id: true } })) {
      return errorResponse("An account already exists for that email.", 409);
    }

    const base = slugBase(body.restaurantName);
    let slug = base;
    let suffix = 2;
    while (await prisma.restaurants.findUnique({ where: { slug }, select: { id: true } })) {
      slug = `${base.slice(0, 96)}-${suffix++}`;
    }

    const passwordHash = await hashPassword(body.password);
    const result = await prisma.$transaction(async (tx) => {
      const user = await tx.users.create({
        data: {
          id: randomUUID(),
          full_name: body.fullName,
          email: body.email,
          password_hash: passwordHash,
          role: "owner",
        },
        select: { id: true, full_name: true, email: true, role: true },
      });
      const restaurant = await tx.restaurants.create({
        data: {
          id: randomUUID(),
          owner_id: user.id,
          name: body.restaurantName,
          slug,
          subscription_plan: "starter",
          subscription_status: "trialing",
          max_tables: 15,
        },
        select: { id: true, name: true, slug: true },
      });

      await tx.tables.createMany({
        data: Array.from({ length: 5 }, (_, index) => {
          const tableNumber = String(index + 1).padStart(2, "0");
          return {
            id: randomUUID(),
            restaurant_id: restaurant.id,
            table_number: tableNumber,
            display_name: `Table ${tableNumber}`,
            current_pin: String(randomInt(0, 10000)).padStart(4, "0"),
            status: "free",
          };
        }),
      });

      return { user, restaurant };
    }, { maxWait: 10_000, timeout: 15_000 });

    const token = await createSessionToken({
      userId: result.user.id,
      role: result.user.role,
      restaurantId: result.restaurant.id,
    });
    return Response.json(
      { user: result.user, restaurant: result.restaurant },
      { status: 201, headers: { "Set-Cookie": sessionCookie(token) } },
    );
  } catch (error) {
    if (error.status) return errorResponse(error.message, error.status);
    if (error.code === "P2002") return errorResponse("An account or restaurant with those details already exists.", 409);
    return internalError(error);
  }
}
