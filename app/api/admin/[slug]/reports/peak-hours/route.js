import { z } from "zod";
import { prisma } from "../../../../../../lib/prisma";
import { getSessionFromRequest } from "../../../../../../lib/auth";
import { decimalToNumber } from "../../../../../../lib/billing";
import { errorResponse, internalError } from "../../../../../../lib/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TIME_ZONE = "Asia/Kolkata";
const IST_OFFSET_MINUTES = 330;
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const querySchema = z.object({
  preset: z.enum(["today", "7d", "30d", "custom"]).default("7d"),
  from: z.string().optional(),
  to: z.string().optional(),
}).superRefine((query, context) => {
  if (query.from && !isValidDate(query.from)) {
    context.addIssue({ code: "custom", path: ["from"], message: "Enter a valid start date." });
  }
  if (query.to && !isValidDate(query.to)) {
    context.addIssue({ code: "custom", path: ["to"], message: "Enter a valid end date." });
  }
  if (query.preset === "custom" && (!query.from || !query.to)) {
    context.addIssue({ code: "custom", path: ["from"], message: "Custom ranges require from and to dates." });
  }
  if (query.preset === "custom" && query.from && query.to && query.from > query.to) {
    context.addIssue({ code: "custom", path: ["from"], message: "The start date must not be after the end date." });
  }
});

function isValidDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year
    && date.getUTCMonth() === month - 1
    && date.getUTCDate() === day;
}

function dateLabel(date) {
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
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
}

function istDayStart(value) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day) - IST_OFFSET_MINUTES * 60_000);
}

function dateRange(query) {
  const today = dateLabel(new Date());
  let from = today;
  let to = today;
  if (query.preset === "7d") from = shiftDate(today, -6);
  if (query.preset === "30d") from = shiftDate(today, -29);
  if (query.preset === "custom") {
    from = query.from;
    to = query.to;
  }
  return {
    from,
    to,
    start: istDayStart(from),
    end: istDayStart(shiftDate(to, 1)),
  };
}

const hourFormatter = new Intl.DateTimeFormat("en-IN", {
  timeZone: TIME_ZONE,
  hour: "2-digit",
  hourCycle: "h23",
});
const weekdayFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: TIME_ZONE,
  weekday: "long",
});
const timeLabelFormatter = new Intl.DateTimeFormat("en-IN", {
  timeZone: "UTC",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

function hourInIst(date) {
  return Number(hourFormatter.formatToParts(date).find((part) => part.type === "hour")?.value);
}

function weekdayInIst(date) {
  return weekdayFormatter.format(date);
}

function hourLabel(hour) {
  const start = new Date(Date.UTC(2020, 0, 1, hour));
  const end = new Date(Date.UTC(2020, 0, 1, hour + 1));
  return `${timeLabelFormatter.format(start)} – ${timeLabelFormatter.format(end)}`;
}

function money(value) {
  return Number(value.toFixed(2));
}

function percent(part, total) {
  return total ? money((part / total) * 100) : 0;
}

function median(values) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return money(sorted.length % 2
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2);
}

function durationStats(candidates, minMinutes, maxMinutes) {
  const valid = [];
  let excludedOutliers = 0;
  let excludedMissing = 0;

  for (const candidate of candidates) {
    if (!candidate.start || !candidate.end) {
      excludedMissing += 1;
      continue;
    }
    const minutes = (candidate.end.getTime() - candidate.start.getTime()) / 60_000;
    if (!Number.isFinite(minutes) || minutes < minMinutes || minutes > maxMinutes) {
      excludedOutliers += 1;
      continue;
    }
    valid.push(minutes);
  }

  return {
    values: valid,
    avgMins: valid.length ? money(valid.reduce((total, value) => total + value, 0) / valid.length) : 0,
    medianMins: median(valid),
    sampleCount: valid.length,
    excludedOutliers,
    excludedMissing,
  };
}

function shiftForHour(hour) {
  if (hour >= 11 && hour <= 15) return "lunch";
  if (hour >= 16) return "dinner";
  return "other";
}

function emptyActivity() {
  return { roundCount: 0, itemCount: 0, billCount: 0, revenue: 0 };
}

function finishActivity(activity, totalRounds, totalRevenue) {
  return {
    ...activity,
    revenue: money(activity.revenue),
    avgTicket: activity.billCount ? money(activity.revenue / activity.billCount) : 0,
    sharePct: percent(activity.revenue, totalRevenue),
    roundSharePct: percent(activity.roundCount, totalRounds),
    revenueSharePct: percent(activity.revenue, totalRevenue),
  };
}

export async function GET(request, { params }) {
  try {
    const session = await getSessionFromRequest(request);
    if (!session) return errorResponse("Authentication required.", 401);
    if (!["owner", "super_admin"].includes(session.role)) {
      return errorResponse("You do not have permission to view reports.", 403);
    }

    const { slug } = await params;
    if (typeof slug !== "string" || slug.length < 1 || slug.length > 120) {
      return errorResponse("Invalid restaurant.", 400);
    }
    const restaurant = await prisma.restaurants.findUnique({
      where: { slug },
      select: { id: true, owner_id: true },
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
    });
    if (!parsed.success) return errorResponse("Invalid peak-hours date filters.", 400);

    const query = parsed.data;
    const range = dateRange(query);
    const dateFilter = { gte: range.start, lt: range.end };
    const [rounds, paidInvoices, closedSessions, readyRounds] = await Promise.all([
      prisma.order_rounds.findMany({
        where: { restaurant_id: restaurant.id, created_at: dateFilter },
        select: {
          created_at: true,
          order_items: { select: { quantity: true } },
        },
      }),
      prisma.invoices.findMany({
        where: {
          restaurant_id: restaurant.id,
          payment_status: "paid",
          OR: [
            { paid_at: dateFilter },
            { paid_at: null, created_at: dateFilter },
          ],
        },
        select: {
          session_id: true,
          paid_at: true,
          created_at: true,
          grand_total: true,
          table_sessions: {
            select: { started_at: true, closed_at: true },
          },
        },
      }),
      prisma.table_sessions.findMany({
        where: { restaurant_id: restaurant.id, closed_at: dateFilter },
        select: { id: true, started_at: true, closed_at: true },
      }),
      prisma.order_rounds.findMany({
        where: {
          restaurant_id: restaurant.id,
          status: { in: ["ready", "served"] },
          ready_at: dateFilter,
        },
        select: { accepted_at: true, ready_at: true },
      }),
    ]);

    const hourly = Array.from({ length: 24 }, (_, hour) => ({
      hour,
      label: hourLabel(hour),
      ...emptyActivity(),
    }));
    const shiftActivity = {
      other: emptyActivity(),
      lunch: emptyActivity(),
      dinner: emptyActivity(),
    };
    const dayActivity = Object.fromEntries(DAY_NAMES.map((day) => [day, emptyActivity()]));

    for (const round of rounds) {
      const hour = hourInIst(round.created_at);
      const itemCount = round.order_items.reduce((total, item) => total + Number(item.quantity || 0), 0);
      hourly[hour].roundCount += 1;
      hourly[hour].itemCount += itemCount;
      const shift = shiftActivity[shiftForHour(hour)];
      shift.roundCount += 1;
      shift.itemCount += itemCount;
      dayActivity[weekdayInIst(round.created_at)].roundCount += 1;
      dayActivity[weekdayInIst(round.created_at)].itemCount += itemCount;
    }

    for (const invoice of paidInvoices) {
      const timestamp = invoice.paid_at || invoice.created_at;
      const hour = hourInIst(timestamp);
      const revenue = decimalToNumber(invoice.grand_total);
      hourly[hour].billCount += 1;
      hourly[hour].revenue += revenue;
      const shift = shiftActivity[shiftForHour(hour)];
      shift.billCount += 1;
      shift.revenue += revenue;
      const day = dayActivity[weekdayInIst(timestamp)];
      day.billCount += 1;
      day.revenue += revenue;
    }

    const totalRounds = rounds.length;
    const totalRevenue = paidInvoices.reduce((total, invoice) => total + decimalToNumber(invoice.grand_total), 0);
    const hourlyBuckets = hourly.map((bucket) => ({
      ...bucket,
      revenue: money(bucket.revenue),
    }));
    const peakBucket = hourlyBuckets.reduce((peak, bucket) => (
      bucket.roundCount > peak.roundCount
        || (bucket.roundCount === peak.roundCount && bucket.revenue > peak.revenue)
        ? bucket
        : peak
    ), hourlyBuckets[0]);
    const peakHour = peakBucket.roundCount
      ? {
        hour: peakBucket.hour,
        label: peakBucket.label,
        roundCount: peakBucket.roundCount,
        revenue: peakBucket.revenue,
      }
      : null;

    const shifts = Object.fromEntries(Object.entries(shiftActivity).map(([key, activity]) => [
      key,
      finishActivity(activity, totalRounds, totalRevenue),
    ]));
    const diningCandidates = new Map();
    for (const sessionRecord of closedSessions) {
      diningCandidates.set(sessionRecord.id, {
        start: sessionRecord.started_at,
        end: sessionRecord.closed_at,
      });
    }
    for (const invoice of paidInvoices) {
      const session = invoice.table_sessions;
      if (!session) continue;
      const end = invoice.paid_at || session.closed_at;
      if (end) {
        diningCandidates.set(invoice.session_id, {
          start: session.started_at,
          end,
        });
      }
    }
    const dining = durationStats([...diningCandidates.values()], 1, 360);

    const prep = durationStats(readyRounds.map((round) => ({
      start: round.accepted_at,
      end: round.ready_at,
    })), 0.5, 120);
    const prepBuckets = [
      { key: "under10", label: "< 10 min", count: prep.values.filter((value) => value < 10).length },
      { key: "10to15", label: "10–15 min", count: prep.values.filter((value) => value >= 10 && value <= 15).length },
      { key: "over15", label: "> 15 min", count: prep.values.filter((value) => value > 15).length },
    ].map((bucket) => ({
      ...bucket,
      sharePct: percent(bucket.count, prep.sampleCount),
    }));

    const weekdays = DAY_NAMES.map((day) => ({
      day,
      ...dayActivity[day],
      revenue: money(dayActivity[day].revenue),
    }));
    const busiestDay = ["7d", "30d"].includes(query.preset)
      ? weekdays.reduce((busiest, day) => (
        day.roundCount > busiest.roundCount
          || (day.roundCount === busiest.roundCount && day.revenue > busiest.revenue)
          ? day
          : busiest
      ), weekdays[0])
      : null;

    return Response.json({
      range: { from: range.from, to: range.to, timezone: TIME_ZONE, preset: query.preset },
      hourly: hourlyBuckets,
      peakHour,
      shifts,
      dining: {
        avgDiningMins: dining.avgMins,
        medianDiningMins: dining.medianMins,
        sampleCount: dining.sampleCount,
        excludedOutliers: dining.excludedOutliers,
        excludedMissing: dining.excludedMissing,
      },
      prep: {
        avgPrepMins: prep.avgMins,
        medianPrepMins: prep.medianMins,
        under10MinPct: percent(prepBuckets[0].count, prep.sampleCount),
        over15MinPct: percent(prepBuckets[2].count, prep.sampleCount),
        sampleCount: prep.sampleCount,
        excludedOutliers: prep.excludedOutliers,
        excludedMissing: prep.excludedMissing,
        isEstimated: false,
        label: "Prep Time",
        timingSource: "accepted_at to ready_at",
        distribution: prepBuckets,
      },
      busiestDay,
      weekdays,
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return internalError(error);
  }
}
