import { getSessionFromRequest } from "../../../../lib/auth";
import { errorResponse, internalError } from "../../../../lib/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request) {
  try {
    const session = await getSessionFromRequest(request);
    if (!session) return errorResponse("Authentication required.", 401);
    return Response.json({
      user: {
        id: session.user.id,
        full_name: session.user.full_name,
        email: session.user.email,
        role: session.user.role,
      },
      restaurant: session.restaurant,
    });
  } catch (error) {
    return internalError(error);
  }
}
