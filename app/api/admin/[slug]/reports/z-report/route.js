import { z } from "zod";
import { prisma } from "../../../../../../lib/prisma";
import { getSessionFromRequest } from "../../../../../../lib/auth";
import { decimalToNumber } from "../../../../../../lib/billing";
import { getOrderMeta } from "../../../../../../lib/order-labels";
import { errorResponse, internalError } from "../../../../../../lib/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const querySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  shift: z.enum(["full_day", "lunch", "dinner", "custom"]).default("full_day"),
  startTime: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/).optional(),
  endTime: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/).optional(),
}).superRefine((query, context) => {
  if (query.date && !isValidDate(query.date)) {
    context.addIssue({ code: "custom", path: ["date"], message: "Enter a valid calendar date." });
  }
  if (query.shift === "custom" && (!query.startTime || !query.endTime)) {
    context.addIssue({ code: "custom", path: ["startTime"], message: "Custom shifts require startTime and endTime." });
  }
  if (query.shift === "custom" && query.startTime && query.endTime && query.startTime >= query.endTime) {
    context.addIssue({ code: "custom", path: ["endTime"], message: "End time must be later than start time." });
  }
});

const paymentMethods = ["cash", "counter_upi", "upi_online", "card"];
const shifts = {
  full_day: { label: "Full Day", startTime: "00:00", endTime: "23:59:59" },
  lunch: { label: "Lunch", startTime: "11:00", endTime: "15:59:59" },
  dinner: { label: "Dinner", startTime: "16:00", endTime: "23:59:59" },
};

function isValidDate(value) {
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function todayInIndia() {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function istInstant(date, time, seconds = 0) {
  const [year, month, day] = date.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  return new Date(Date.UTC(year, month - 1, day, hour, minute, seconds) - 330 * 60 * 1000);
}

function getWindow(query) {
  const date = query.date || todayInIndia();
  if (!isValidDate(date)) return null;

  const shift = query.shift === "custom"
    ? {
      label: "Custom",
      startTime: query.startTime,
      endTime: query.endTime,
    }
    : shifts[query.shift];
  if (query.shift === "custom" && (!shift.startTime || !shift.endTime || shift.startTime >= shift.endTime)) {
    return null;
  }

  const start = istInstant(date, shift.startTime);
  const endExclusive = query.shift === "custom"
    ? new Date(istInstant(date, shift.endTime).getTime() + 60 * 1000)
    : query.shift === "lunch"
      ? istInstant(date, "16:00")
      : istInstant(addDays(date, 1), "00:00");

  return {
    date,
    shift: query.shift,
    label: shift.label,
    startTime: shift.startTime,
    endTime: shift.endTime,
    start,
    endExclusive,
  };
}

function addDays(value, days) {
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
}

function cents(value) {
  return Number(value.toFixed(2));
}

function numberField(value) {
  return decimalToNumber(value);
}

function createBreakdown() {
  return Object.fromEntries(paymentMethods.map((method) => [method, {
    invoiceCount: 0,
    subtotal: 0,
    discount: 0,
    tax: 0,
    grandTotal: 0,
    sharePct: 0,
  }]));
}

function invoiceValues(invoice) {
  return {
    subtotal: numberField(invoice.subtotal),
    discount: numberField(invoice.discount_amount),
    cgst: numberField(invoice.cgst_amount),
    sgst: numberField(invoice.sgst_amount),
    grandTotal: numberField(invoice.grand_total),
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
      select: { id: true, owner_id: true, name: true, gstin: true },
    });
    if (!restaurant) return errorResponse("Restaurant not found.", 404);
    if (session.role !== "super_admin" && restaurant.owner_id !== session.userId) {
      return errorResponse("You do not have access to this restaurant.", 403);
    }

    const search = new URL(request.url).searchParams;
    const parsed = querySchema.safeParse({
      date: search.get("date") ?? undefined,
      shift: search.get("shift") ?? undefined,
      startTime: search.get("startTime") ?? undefined,
      endTime: search.get("endTime") ?? undefined,
    });
    if (!parsed.success) return errorResponse("Invalid Z-Report filters.", 400);

    const window = getWindow(parsed.data);
    if (!window) return errorResponse("Invalid Z-Report date or shift range.", 400);

    const [invoices, activeSessions] = await Promise.all([
      prisma.invoices.findMany({
        where: {
          restaurant_id: restaurant.id,
          payment_status: "paid",
          OR: [
            { paid_at: { gte: window.start, lt: window.endExclusive } },
            { paid_at: null, created_at: { gte: window.start, lt: window.endExclusive } },
          ],
        },
        orderBy: [{ paid_at: "asc" }, { created_at: "asc" }],
        select: {
          id: true,
          session_id: true,
          invoice_number: true,
          subtotal: true,
          discount_amount: true,
          cgst_amount: true,
          sgst_amount: true,
          grand_total: true,
          payment_method: true,
          payment_status: true,
          paid_at: true,
          created_at: true,
          table_sessions: {
            select: {
              id: true,
              started_at: true,
              order_type: true,
              token_no: true,
              vehicle_no: true,
              tables_table_sessions_table_idTotables: {
                select: { table_number: true },
              },
            },
          },
        },
      }),
      prisma.table_sessions.findMany({
        where: {
          restaurant_id: restaurant.id,
          status: { in: ["active", "bill_requested"] },
        },
        select: {
          id: true,
          status: true,
          invoices: {
            select: { payment_status: true, grand_total: true },
          },
        },
      }),
    ]);

    const paymentBreakdown = createBreakdown();
    const taxSummary = {
      grossSubtotal: 0,
      totalDiscounts: 0,
      netTaxableValue: 0,
      totalCgst: 0,
      totalSgst: 0,
      totalGst: 0,
    };
    const totals = { expectedCashInDrawer: 0, totalDigitalCollected: 0, grandTotalCollected: 0 };
    const invoiceRows = invoices.map((invoice) => {
      const values = invoiceValues(invoice);
      const method = paymentBreakdown[invoice.payment_method];
      if (method) {
        method.invoiceCount += 1;
        method.subtotal += values.subtotal;
        method.discount += values.discount;
        method.tax += values.cgst + values.sgst;
        method.grandTotal += values.grandTotal;
      }

      taxSummary.grossSubtotal += values.subtotal;
      taxSummary.totalDiscounts += values.discount;
      taxSummary.totalCgst += values.cgst;
      taxSummary.totalSgst += values.sgst;
      totals.grandTotalCollected += values.grandTotal;
      if (invoice.payment_method === "cash") totals.expectedCashInDrawer += values.grandTotal;
      if (["counter_upi", "upi_online", "card"].includes(invoice.payment_method)) {
        totals.totalDigitalCollected += values.grandTotal;
      }

      const settledAt = invoice.paid_at || invoice.created_at;
      const meta = getOrderMeta({
        orderType: invoice.table_sessions?.order_type,
        tokenNo: invoice.table_sessions?.token_no,
        vehicleNo: invoice.table_sessions?.vehicle_no,
        tableNumber: invoice.table_sessions?.tables_table_sessions_table_idTotables?.table_number,
      });
      return {
        id: invoice.id,
        invoiceNumber: invoice.invoice_number,
        sessionId: invoice.session_id,
        orderType: meta.orderType,
        tokenNo: meta.tokenNo || null,
        vehicleNo: meta.vehicleNo || null,
        tableNumber: meta.orderType === "dine_in"
          ? invoice.table_sessions?.tables_table_sessions_table_idTotables?.table_number || null
          : meta.csvLabel,
        paymentMethod: invoice.payment_method,
        paymentStatus: invoice.payment_status,
        subtotal: values.subtotal,
        discount: values.discount,
        cgst: values.cgst,
        sgst: values.sgst,
        tax: cents(values.cgst + values.sgst),
        grandTotal: values.grandTotal,
        paidAt: settledAt.toISOString(),
        sessionStartedAt: invoice.table_sessions?.started_at?.toISOString() || null,
      };
    }).sort((a, b) => a.paidAt.localeCompare(b.paidAt));

    for (const method of paymentMethods) {
      const values = paymentBreakdown[method];
      values.subtotal = cents(values.subtotal);
      values.discount = cents(values.discount);
      values.tax = cents(values.tax);
      values.grandTotal = cents(values.grandTotal);
      values.sharePct = totals.grandTotalCollected
        ? cents((values.grandTotal / totals.grandTotalCollected) * 100)
        : 0;
    }

    taxSummary.grossSubtotal = cents(taxSummary.grossSubtotal);
    taxSummary.totalDiscounts = cents(taxSummary.totalDiscounts);
    taxSummary.netTaxableValue = cents(taxSummary.grossSubtotal - taxSummary.totalDiscounts);
    taxSummary.totalCgst = cents(taxSummary.totalCgst);
    taxSummary.totalSgst = cents(taxSummary.totalSgst);
    taxSummary.totalGst = cents(taxSummary.totalCgst + taxSummary.totalSgst);
    totals.expectedCashInDrawer = cents(totals.expectedCashInDrawer);
    totals.totalDigitalCollected = cents(totals.totalDigitalCollected);
    totals.grandTotalCollected = cents(totals.grandTotalCollected);

    const activeUnsettledCount = activeSessions.length;
    const activeUnsettledValue = cents(activeSessions.reduce((total, activeSession) => {
      if (!activeSession.invoices || activeSession.invoices.payment_status === "paid") return total;
      return total + numberField(activeSession.invoices.grand_total);
    }, 0));
    const paidInvoiceCount = invoices.length;
    const timeLabel = (iso) => iso
      ? new Intl.DateTimeFormat("en-IN", {
        timeZone: "Asia/Kolkata",
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
      }).format(new Date(iso))
      : null;

    return Response.json({
      restaurant: { name: restaurant.name, gstin: restaurant.gstin || "" },
      window: {
        date: window.date,
        shift: window.shift,
        shiftLabel: window.label,
        startTime: window.startTime,
        endTime: window.endTime,
        timezone: "Asia/Kolkata",
        start: window.start.toISOString(),
        endExclusive: window.endExclusive.toISOString(),
      },
      paymentBreakdown,
      cashDrawer: totals,
      taxSummary,
      operations: {
        paidInvoiceCount,
        averageBillValue: paidInvoiceCount ? cents(totals.grandTotalCollected / paidInvoiceCount) : 0,
        totalDineInSessions: new Set(invoices.map((invoice) => invoice.session_id)).size,
        activeUnsettledCount,
        activeUnsettledValue,
        firstInvoiceTime: invoiceRows.length ? timeLabel(invoiceRows[0].paidAt) : null,
        lastInvoiceTime: invoiceRows.length ? timeLabel(invoiceRows[invoiceRows.length - 1].paidAt) : null,
      },
      invoices: invoiceRows,
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return internalError(error);
  }
}
