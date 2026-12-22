import bcrypt from "bcryptjs";
import { prisma } from "./prisma";
import { SESSION_COOKIE, createSessionToken, expiredSessionCookie, sessionCookie, verifySessionToken } from "./session-token";
import { errorResponse } from "./api";

const SESSION_ROLES = ["owner", "kitchen", "waiter", "super_admin"];

function getCookie(request, name) {
  const cookieHeader = request.headers.get("cookie") || "";
  const cookie = cookieHeader.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${name}=`));
  return cookie ? cookie.slice(name.length + 1) : "";
}

export async function hashPassword(password) {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(password, passwordHash) {
  return bcrypt.compare(password, passwordHash);
}

export async function getSessionFromRequest(request) {
  const tokenSession = await verifySessionToken(getCookie(request, SESSION_COOKIE));
  if (!tokenSession || !SESSION_ROLES.includes(tokenSession.role)) return null;

  const user = await prisma.users.findUnique({
    where: { id: tokenSession.userId },
    select: { id: true, full_name: true, email: true, role: true, restaurant_id: true },
  });
  if (!user || user.role !== tokenSession.role) return null;

  if (user.role !== "super_admin") {
    if (!tokenSession.restaurantId) return null;
    const restaurant = await prisma.restaurants.findFirst({
      where: {
        id: tokenSession.restaurantId,
        OR: [
          { owner_id: user.id },
          { staff_users: { some: { id: user.id } } },
        ],
      },
      select: { id: true, slug: true, name: true },
    });
    if (!restaurant) return null;
    return { ...tokenSession, user, restaurant };
  }

  return { ...tokenSession, user, restaurant: null };
}

export function requireRole(roles) {
  const allowedRoles = Array.isArray(roles) ? roles : [roles];
  return async (request) => {
    const session = await getSessionFromRequest(request);
    if (!session) {
      return { session: null, response: errorResponse("Authentication required.", 401) };
    }
    if (!allowedRoles.includes(session.role) && session.role !== "super_admin") {
      return { session, response: errorResponse("You do not have permission to perform this action.", 403) };
    }
    return { session, response: null };
  };
}

export async function requireRestaurantAccess(request, restaurantId, roles) {
  const result = await requireRole(roles)(request);
  if (result.response) return result;
  if (result.session.role === "super_admin") return result;

  const restaurant = await prisma.restaurants.findFirst({
    where: {
      id: restaurantId,
      OR: [
        { owner_id: result.session.userId },
        { staff_users: { some: { id: result.session.userId } } },
      ],
    },
    select: { id: true },
  });
  if (!restaurant) {
    return { session: result.session, response: errorResponse("You do not have access to this restaurant.", 403) };
  }
  return result;
}

export { createSessionToken, expiredSessionCookie, sessionCookie };
export { defaultPathForRole, getSafeNextPath } from "./auth-redirect";
