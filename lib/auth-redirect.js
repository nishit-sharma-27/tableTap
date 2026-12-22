const OWNER_ROLES = ["owner", "super_admin"];

export function defaultPathForRole(role) {
  if (role === "waiter") return "/waiter";
  if (role === "kitchen") return "/kds";
  return "/admin";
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

  if (role === "waiter") {
    return pathname === "/waiter" || pathname.startsWith("/waiter/") ? trimmed : "/waiter";
  }

  if (role === "kitchen") {
    return pathname === "/kds" || pathname.startsWith("/kds/") ? trimmed : "/kds";
  }

  if (OWNER_ROLES.includes(role)) {
    if (
      pathname === "/admin" ||
      pathname.startsWith("/admin/") ||
      pathname === "/kds" ||
      pathname.startsWith("/kds/") ||
      pathname === "/waiter" ||
      pathname.startsWith("/waiter/")
    ) {
      return trimmed;
    }
    return "/admin";
  }

  return fallback;
}
