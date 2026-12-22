import { z } from "zod";
import { prisma } from "../../../../../lib/prisma";
import { getSessionFromRequest } from "../../../../../lib/auth";
import { decimalToNumber } from "../../../../../lib/billing";
import { errorResponse, internalError } from "../../../../../lib/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TIME_ZONE = "Asia/Kolkata";
const IST_OFFSET_MINUTES = 330;

const querySchema = z
  .object({
    preset: z.enum(["today", "yesterday", "7d", "30d", "custom"]).default("7d"),
    from: z.string().optional(),
    to: z.string().optional(),
    action: z
      .preprocess((value) => (value === "" ? undefined : value), z.string().trim().max(40).optional()),
    userId: z
      .preprocess((value) => (value === "" ? undefined : value), z.string().trim().max(36).optional()),
    format: z.enum(["json", "csv"]).default("json"),
  })
  .superRefine((query, context) => {
    if (query.preset === "custom" && (!isDate(query.from) || !isDate(query.to))) {
      context.addIssue({
        code: "custom",
        path: ["from"],
        message: "Custom ranges require valid from and to dates.",
      });
    }
    if (query.preset === "custom" && query.from && query.to && query.from > query.to) {
      context.addIssue({
        code: "custom",
        path: ["to"],
        message: "End date must not be before start date.",
      });
    }
  });

function isDate(value) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function dateLabelIst(date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function shiftDate(value, days) {
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(
    date.getUTCDate(),
  ).padStart(2, "0")}`;
}

function istDayStart(value) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day) - IST_OFFSET_MINUTES * 60_000);
}

function formatIstTimestamp(value) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(value));
  const values = Object.fromEntries(parts.map(({ type, value: part }) => [type, part]));
  return `${values.year}-${values.month}-${values.day} ${values.hour}:${values.minute}:${values.second} IST`;
}

function dateRange(query) {
  const today = dateLabelIst(new Date());
  let from = today;
  let to = today;
  if (query.preset === "yesterday") from = to = shiftDate(today, -1);
  if (query.preset === "7d") from = shiftDate(today, -6);
  if (query.preset === "30d") from = shiftDate(today, -29);
  if (query.preset === "custom") {
    from = query.from;
    to = query.to;
  }
  return { from, to, start: istDayStart(from), end: istDayStart(shiftDate(to, 1)) };
}

function roundMoney(value) {
  return Number(Number(value || 0).toFixed(2));
}

function csvCell(value) {
  let text = String(value ?? "");
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

const CSV_COLUMNS = [
  ["Timestamp (IST)", "createdAtIst"],
  ["Staff Name", "userName"],
  ["Staff Email", "userEmail"],
  ["Action", "action"],
  ["Entity Type", "entityType"],
  ["Entity ID", "entityId"],
  ["Amount Before (INR)", "amountBefore"],
  ["Amount After (INR)", "amountAfter"],
  ["Delta (INR)", "delta"],
  ["Reason", "reason"],
];

function buildCsv(rows) {
  return [
    CSV_COLUMNS.map(([label]) => csvCell(label)).join(","),
    ...rows.map((row) => CSV_COLUMNS.map(([, key]) => csvCell(row[key] ?? "")).join(",")),
  ].join("\r\n");
}

export async function GET(request, { params }) {
  try {
    const session = await getSessionFromRequest(request);
    if (!session) return errorResponse("Authentication required.", 401);
    if (!["owner", "super_admin"].includes(session.role)) {
      return errorResponse("You do not have permission to view audit logs.", 403);
    }

    const { slug } = await params;
    if (typeof slug !== "string" || slug.length < 1 || slug.length > 120) {
      return errorResponse("Invalid restaurant.", 400);
    }

    const restaurant = await prisma.restaurants.findUnique({
      where: { slug },
      select: { id: true, owner_id: true, name: true },
    });
    if (!restaurant) return errorResponse("Restaurant not found.", 404);
    if (session.role !== "super_admin" && restaurant.owner_id !== session.userId) {
      return errorResponse("You do not have access to this restaurant.", 403);
    }

    const search = new URL(request.url).searchParams;
    const parsed = querySchema.safeParse({
      preset: search.get("preset") ?? undefined,
      from: search.get("from") ?? undefined,
      to: search.get("to") ?? undefined,
      action: search.get("action") ?? undefined,
      userId: search.get("userId") ?? undefined,
      format: search.get("format") ?? undefined,
    });
    if (!parsed.success) return errorResponse("Invalid audit log filters.", 400);

    const query = parsed.data;
    const range = dateRange(query);
    const where = {
      restaurant_id: restaurant.id,
      created_at: { gte: range.start, lt: range.end },
      ...(query.action ? { action: query.action } : {}),
      ...(query.userId ? { user_id: query.userId } : {}),
    };

    const [rows, staffUsers] = await Promise.all([
      prisma.audit_logs.findMany({
        where,
        orderBy: { created_at: "desc" },
        include: {
          users: {
            select: {
              id: true,
              full_name: true,
              email: true,
              role: true,
            },
          },
        },
      }),
      prisma.users.findMany({
        where: {
          OR: [
            { id: restaurant.owner_id },
            { restaurant_id: restaurant.id },
          ],
        },
        select: { id: true, full_name: true, email: true, role: true },
        orderBy: { full_name: "asc" },
      }),
    ]);

    let voidCount = 0;
    let totalVoidAmount = 0;
    let discountCount = 0;
    let totalDiscountDelta = 0;

    const events = rows.map((row) => {
      const amountBefore =
        row.amount_before === null ? null : roundMoney(decimalToNumber(row.amount_before));
      const amountAfter =
        row.amount_after === null ? null : roundMoney(decimalToNumber(row.amount_after));
      const delta =
        amountBefore !== null && amountAfter !== null
          ? roundMoney(amountBefore - amountAfter)
          : null;

      if (row.action === "void_item" || row.action === "cancel_round") {
        voidCount += 1;
        if (delta !== null && delta > 0) totalVoidAmount += delta;
      }
      if (row.action === "apply_discount") {
        discountCount += 1;
        if (delta !== null && delta > 0) totalDiscountDelta += delta;
      }

      return {
        id: row.id,
        restaurantId: row.restaurant_id,
        userId: row.user_id,
        userName: row.users?.full_name || "System",
        userEmail: row.users?.email || "",
        userRole: row.users?.role || "",
        entityType: row.entity_type,
        entityId: row.entity_id,
        action: row.action,
        reason: row.reason,
        amountBefore,
        amountAfter,
        delta,
        createdAt: row.created_at.toISOString(),
        createdAtIst: formatIstTimestamp(row.created_at),
      };
    });

    if (query.format === "csv") {
      const safeSlug = slug.replace(/[^a-z0-9-]/gi, "-");
      const csv = `\uFEFF${buildCsv(events)}`;
      return new Response(csv, {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="audit-log-${safeSlug}-${range.from}-to-${range.to}.csv"`,
          "Cache-Control": "no-store",
        },
      });
    }

    return Response.json(
      {
        range: { from: range.from, to: range.to, timezone: TIME_ZONE },
        summary: {
          totalEvents: events.length,
          voidCount,
          totalVoidAmount: roundMoney(totalVoidAmount),
          discountCount,
          totalDiscountDelta: roundMoney(totalDiscountDelta),
        },
        staff: staffUsers.map((user) => ({
          id: user.id,
          fullName: user.full_name,
          email: user.email,
          role: user.role,
        })),
        events,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return internalError(error);
  }
}
