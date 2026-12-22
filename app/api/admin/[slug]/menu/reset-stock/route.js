import { z } from "zod";
import { prisma } from "../../../../../../lib/prisma";
import { requireRestaurantAccess } from "../../../../../../lib/auth";
import { resetAllStockForRestaurant } from "../../../../../../lib/stock";
import { errorResponse, internalError } from "../../../../../../lib/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request, { params }) {
  let slug;
  try {
    slug = z.string().min(1).max(120).parse((await params).slug);
  } catch {
    return errorResponse("Invalid restaurant.", 400);
  }

  try {
    const restaurant = await prisma.restaurants.findUnique({
      where: { slug },
      select: { id: true },
    });
    if (!restaurant) return errorResponse("Restaurant not found.", 404);

    const auth = await requireRestaurantAccess(request, restaurant.id, ["owner"]);
    if (auth.response) return auth.response;

    const result = await resetAllStockForRestaurant(restaurant.id);
    return Response.json(result, { status: 200 });
  } catch (error) {
    return internalError(error);
  }
}
