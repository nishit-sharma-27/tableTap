import { NextResponse } from "next/server";
import { SESSION_COOKIE, verifySessionToken } from "./lib/session-token";
import { defaultPathForRole } from "./lib/auth-redirect";

const ADMIN_ROLES = ["owner", "super_admin"];
const KDS_ROLES = ["owner", "kitchen", "waiter", "super_admin"];
const WAITER_ROLES = ["owner", "waiter", "super_admin"];

function isAllowed(pathname, role) {
  if (
    pathname.startsWith("/api/admin/") ||
    pathname === "/admin" ||
    pathname.startsWith("/admin/")
  ) {
    return ADMIN_ROLES.includes(role);
  }
  if (
    pathname.startsWith("/api/waiter/") ||
    pathname === "/waiter" ||
    pathname.startsWith("/waiter/")
  ) {
    return WAITER_ROLES.includes(role);
  }
  return KDS_ROLES.includes(role);
}

export async function middleware(request) {
  const pathname = request.nextUrl.pathname;
  const isApi = pathname.startsWith("/api/");
  let session;

  try {
    session = await verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value);
  } catch (error) {
    console.error(error);
    if (isApi) {
      return Response.json(
        { error: "Session authentication is not configured correctly." },
        { status: 500 },
      );
    }
    return NextResponse.redirect(new URL("/login", request.url));
  }

  if (!session) {
    if (isApi) return Response.json({ error: "Authentication required." }, { status: 401 });
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", `${pathname}${request.nextUrl.search}`);
    return NextResponse.redirect(loginUrl);
  }

  if (!isAllowed(pathname, session.role)) {
    if (isApi) {
      return Response.json(
        { error: "You do not have permission to access this resource." },
        { status: 403 },
      );
    }
    if (session.role === "kitchen" || session.role === "waiter") {
      return NextResponse.redirect(new URL(defaultPathForRole(session.role), request.url));
    }
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("error", "forbidden");
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/admin/:path*",
    "/kds/:path*",
    "/waiter/:path*",
    "/api/admin/:path*",
    "/api/kds/:path*",
    "/api/waiter/:path*",
  ],
};
