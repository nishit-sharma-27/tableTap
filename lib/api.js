import { createHash } from "node:crypto";

export function errorResponse(message, status) {
  return Response.json(
    { error: message },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

const DATABASE_UNAVAILABLE_CODES = new Set(["P2039", "P2028", "P1001", "P1000"]);

function redactDatabaseDetails(value) {
  return String(value)
    .replace(/[a-z][a-z\d+.-]*:\/\/[^\s"'`<>]+/gi, "[redacted URL]")
    .replace(/\b(password|passwd|pwd|username|user|secret|token)\s*[:=]\s*(?:"[^"]*"|'[^']*'|[^\s,;]+)/gi, "$1=[redacted]")
    .replace(/\b(for user)\s+'[^']*'/gi, "$1 [redacted]");
}

function summarizeDriverCause(error) {
  const cause = error?.meta?.driverAdapterError?.cause;
  if (cause == null) return null;
  if (typeof cause !== "object") return { message: redactDatabaseDetails(cause) };

  const summary = {};
  for (const field of ["name", "code", "errno", "sqlState", "message"]) {
    if (cause[field] !== undefined && cause[field] !== null) {
      summary[field] = typeof cause[field] === "string"
        ? redactDatabaseDetails(cause[field])
        : cause[field];
    }
  }
  return summary;
}

export function internalError(error) {
  if (DATABASE_UNAVAILABLE_CODES.has(error?.code)) {
    console.error("[database] Prisma connection error", {
      code: error.code,
      message: redactDatabaseDetails(error.message || "Unknown database error"),
      cause: summarizeDriverCause(error),
    });
    return errorResponse("The database is temporarily unavailable. Please try again later.", 503);
  }

  console.error(error);
  return errorResponse("An unexpected server error occurred.", 500);
}

export function conditionalJson(request, payload) {
  const body = JSON.stringify(payload);
  const etag = `"${createHash("sha256").update(body).digest("base64url")}"`;
  const headers = {
    "Cache-Control": "no-store",
    ETag: etag,
  };
  const requestedTags = (request.headers.get("if-none-match") || "")
    .split(",")
    .map((tag) => tag.trim());

  if (requestedTags.includes(etag) || requestedTags.includes("*")) {
    return new Response(null, { status: 304, headers });
  }
  return new Response(body, {
    status: 200,
    headers: { ...headers, "Content-Type": "application/json; charset=utf-8" },
  });
}
