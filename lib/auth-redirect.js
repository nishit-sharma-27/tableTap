const STAFF_ROLES = ["kitchen", "waiter"];
const OWNER_ROLES = ["owner", "super_admin"];

export function defaultPathForRole(role) {
  return STAFF_ROLES.includes(role) ? "/kds" : "/admin";
}

export function getSafeNextPath(nextParam, role) {
  const fallback = defaultPathForRole(role);
  if (typeof nextParam !== "string") return fallback;

  const trimmed = nextParam.trim();
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.includes("\\") ||
    /^[a-zA-Z][a-zA-Z\d+.-]*:/.test(trimmed) ||
    /[\u0000-\u001F\u007F]/.test(trimmed)
  ) {
    return fallback;
  }

  const pathname = trimmed.split(/[?#]/)[0];
  if (pathname.includes("//")) return fallback;

  if (STAFF_ROLES.includes(role)) {
    return pathname === "/kds" || pathname.startsWith("/kds/") ? trimmed : "/kds";
  }

  if (OWNER_ROLES.includes(role)) {
    if (
      pathname === "/admin" ||
      pathname.startsWith("/admin/") ||
      pathname === "/kds" ||
      pathname.startsWith("/kds/")
    ) {
      return trimmed;
    }
    return "/admin";
  }

  return fallback;
}
