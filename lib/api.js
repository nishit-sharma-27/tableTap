import { createHash } from "node:crypto";

export function errorResponse(message, status) {
  return Response.json(
    { error: message },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

export function internalError(error) {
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
