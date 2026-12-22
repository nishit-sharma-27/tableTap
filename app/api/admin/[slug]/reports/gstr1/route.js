import { z } from "zod";
import { prisma } from "../../../../../../lib/prisma";
import { getSessionFromRequest } from "../../../../../../lib/auth";
import { decimalToNumber } from "../../../../../../lib/billing";
import { getOrderMeta } from "../../../../../../lib/order-labels";
import { errorResponse, internalError } from "../../../../../../lib/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TIME_ZONE = "Asia/Kolkata";
const IST_OFFSET_MINUTES = 330;
const CSV_INVOICE_COLUMNS = [
  ["Invoice Number", "invoiceNumber"],
  ["Invoice Date (IST)", "invoiceDateIst"],
  ["Financial Year", "financialYear"],
  ["Restaurant GSTIN", "restaurantGstin"],
  ["Table No", "tableNo"],
  ["Payment Mode", "paymentMode"],
  ["Gross Subtotal (INR)", "grossSubtotal"],
  ["Discount (INR)", "discount"],
  ["Taxable Value (INR)", "taxableValue"],
  ["CGST Rate (%)", "cgstRatePct"],
  ["CGST Amount (INR)", "cgst"],
  ["SGST Rate (%)", "sgstRatePct"],
  ["SGST Amount (INR)", "sgst"],
  ["Total GST (INR)", "totalGst"],
  ["Grand Total (INR)", "grandTotal"],
  ["Rule 46 Check Status", "rule46CheckStatus"],
];
const CSV_RATE_COLUMNS = [
  ["Month", "month"],
  ["Financial Year", "financialYear"],
  ["GST Rate (%)", "totalTaxRatePct"],
  ["Invoice Count", "invoiceCount"],
  ["Taxable Value (INR)", "taxableValue"],
  ["CGST (INR)", "cgst"],
  ["SGST (INR)", "sgst"],
  ["Total GST (INR)", "totalTax"],
  ["Grand Total (INR)", "grandTotal"],
];

const querySchema = z.object({
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).optional(),
  format: z.enum(["json", "csv_invoices", "csv_rate_summary"]).default("json"),
});

function currentMonthInIndia() {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}`;
}

function monthRange(month) {
  const [year, monthNumber] = month.split("-").map(Number);
  return {
    start: istStart(year, monthNumber - 1, 1),
    end: istStart(year, monthNumber, 1),
  };
}

function istStart(year, monthIndex, day) {
  return new Date(Date.UTC(year, monthIndex, day) - IST_OFFSET_MINUTES * 60_000);
}

function financialYearFor(month) {
  const [year, monthNumber] = month.split("-").map(Number);
  const startYear = monthNumber >= 4 ? year : year - 1;
  return {
    label: `FY ${startYear}-${String(startYear + 1).slice(-2)}`,
    startYear,
    start: istStart(startYear, 3, 1),
    end: istStart(startYear + 1, 3, 1),
  };
}

function formatIstDate(value) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(value);
  const values = Object.fromEntries(parts.map(({ type, value: partValue }) => [type, partValue]));
  return `${values.year}-${values.month}-${values.day} ${values.hour}:${values.minute}:${values.second} IST`;
}

function cents(value) {
  return Number(value.toFixed(2));
}

function paymentMode(method) {
  const labels = {
    cash: "Cash",
    counter_upi: "Counter UPI",
    upi_online: "Online UPI",
    upi: "Online UPI",
    card: "Card",
  };
  return labels[method] || method;
}

function invoiceAmounts(invoice) {
  const grossSubtotal = decimalToNumber(invoice.subtotal);
  const discount = decimalToNumber(invoice.discount_amount);
  const cgst = decimalToNumber(invoice.cgst_amount);
  const sgst = decimalToNumber(invoice.sgst_amount);
  const grandTotal = decimalToNumber(invoice.grand_total);
  const taxableValue = grossSubtotal - discount;
  const totalGst = cgst + sgst;
  const effectiveRate = taxableValue > 0 ? (totalGst / taxableValue) * 100 : 0;
  return {
    grossSubtotal,
    discount,
    taxableValue,
    cgst,
    sgst,
    totalGst,
    grandTotal,
    cgstRatePct: taxableValue > 0 ? (cgst / taxableValue) * 100 : 0,
    sgstRatePct: taxableValue > 0 ? (sgst / taxableValue) * 100 : 0,
    effectiveRate,
    totalTaxRatePct: Math.round(effectiveRate),
  };
}

function serialParts(invoiceNumber) {
  const match = /^(.*?)(\d+)$/.exec(invoiceNumber);
  if (!match) return null;
  const serial = Number(match[2]);
  if (!Number.isSafeInteger(serial)) return null;
  return { prefix: match[1], serial, width: match[2].length };
}

function buildRule46(restaurant, fyInvoices) {
  const gstin = String(restaurant.gstin || "").trim();
  const gstinValid = /^[0-9A-Z]{15}$/.test(gstin);
  const configuredRate = decimalToNumber(restaurant.gst_rate);
  const invoiceCounts = new Map();
  const serialGroups = new Map();
  const lengthViolations = [];
  const charsetViolations = [];
  const taxRateMismatches = [];
  const duplicateInvoiceNumbers = new Set();
  const taxMismatchIds = new Set();

  for (const invoice of fyInvoices) {
    const invoiceNumber = invoice.invoice_number;
    invoiceCounts.set(invoiceNumber, (invoiceCounts.get(invoiceNumber) || 0) + 1);
    if (invoiceNumber.length > 16) {
      lengthViolations.push({ invoiceNumber, length: invoiceNumber.length });
    }
    if (/[^A-Za-z0-9/-]/.test(invoiceNumber)) {
      charsetViolations.push({ invoiceNumber });
    }

    const serial = serialParts(invoiceNumber);
    if (serial) {
      const group = serialGroups.get(serial.prefix) || { serials: new Set(), width: 0 };
      group.serials.add(serial.serial);
      group.width = Math.max(group.width, serial.width);
      serialGroups.set(serial.prefix, group);
    }

    const amounts = invoiceAmounts(invoice);
    if (amounts.taxableValue > 0
      && Math.abs(amounts.effectiveRate - configuredRate) > 0.2) {
      taxMismatchIds.add(invoice.id);
      taxRateMismatches.push({
        invoiceNumber,
        effectiveRatePct: cents(amounts.effectiveRate),
        configuredRatePct: configuredRate,
      });
    }
  }

  const duplicates = [];
  for (const [invoiceNumber, count] of invoiceCounts) {
    if (count > 1) {
      duplicateInvoiceNumbers.add(invoiceNumber);
      duplicates.push({ invoiceNumber, count });
    }
  }

  const sequenceGaps = [];
  const prefixesWithGaps = new Set();
  for (const [prefix, group] of serialGroups) {
    const serials = [...group.serials].sort((a, b) => a - b);
    const missingInvoiceNumbers = [];
    for (let index = 1; index < serials.length; index += 1) {
      for (let missing = serials[index - 1] + 1; missing < serials[index]; missing += 1) {
        missingInvoiceNumbers.push(`${prefix}${String(missing).padStart(group.width, "0")}`);
      }
    }
    if (missingInvoiceNumbers.length) {
      prefixesWithGaps.add(prefix);
      sequenceGaps.push({ prefix, missingInvoiceNumbers });
    }
  }

  const checks = [
    {
      key: "missingGstin",
      label: "Restaurant GSTIN present and valid",
      passed: gstinValid,
      details: gstinValid ? "GSTIN matches the basic 15-character format." : "GSTIN is blank or does not match the basic 15-character format.",
      offendingInvoiceNumbers: [],
    },
    {
      key: "lengthViolations",
      label: "Invoice number length (maximum 16)",
      passed: lengthViolations.length === 0,
      details: `${lengthViolations.length} invoice number(s) exceed 16 characters.`,
      offendingInvoiceNumbers: lengthViolations.map((item) => item.invoiceNumber),
    },
    {
      key: "charsetViolations",
      label: "Invoice number characters",
      passed: charsetViolations.length === 0,
      details: `${charsetViolations.length} invoice number(s) contain characters outside A–Z, a–z, 0–9, /, or -.`,
      offendingInvoiceNumbers: charsetViolations.map((item) => item.invoiceNumber),
    },
    {
      key: "duplicates",
      label: "Invoice number uniqueness",
      passed: duplicates.length === 0,
      details: `${duplicates.length} repeated invoice number(s) found in the financial year.`,
      offendingInvoiceNumbers: duplicates.map((item) => item.invoiceNumber),
    },
    {
      key: "sequenceGaps",
      label: "Invoice sequence continuity",
      passed: sequenceGaps.length === 0,
      details: `${sequenceGaps.reduce((total, item) => total + item.missingInvoiceNumbers.length, 0)} missing serial number(s) between observed invoice numbers.`,
      offendingInvoiceNumbers: sequenceGaps.flatMap((item) => item.missingInvoiceNumbers),
    },
    {
      key: "taxRateMismatches",
      label: "Effective tax rate matches configured rate",
      passed: taxRateMismatches.length === 0,
      details: `${taxRateMismatches.length} invoice(s) differ from the configured ${configuredRate}% rate by more than 0.2%.`,
      offendingInvoiceNumbers: taxRateMismatches.map((item) => item.invoiceNumber),
    },
  ];

  const statusByInvoiceId = new Map();
  for (const invoice of fyInvoices) {
    const invoiceNumber = invoice.invoice_number;
    const issues = [];
    if (!gstinValid) issues.push("GSTIN");
    if (invoiceNumber.length > 16) issues.push("length");
    if (/[^A-Za-z0-9/-]/.test(invoiceNumber)) issues.push("characters");
    if (duplicateInvoiceNumbers.has(invoiceNumber)) issues.push("duplicate");
    const serial = serialParts(invoiceNumber);
    if (serial && prefixesWithGaps.has(serial.prefix)) issues.push("sequence gap");
    if (taxMismatchIds.has(invoice.id)) issues.push("tax rate");
    statusByInvoiceId.set(invoice.id, issues.length ? `Attention Needed: ${issues.join(", ")}` : "Passed");
  }

  return {
    gstin,
    configuredRate,
    checks,
    details: {
      lengthViolations,
      charsetViolations,
      duplicates,
      sequenceGaps,
      taxRateMismatches,
    },
    statusByInvoiceId,
  };
}

function buildInvoiceRows(invoices, restaurantGstin, financialYear, ruleStatusByInvoiceId) {
  return invoices.map((invoice) => {
    const amounts = invoiceAmounts(invoice);
    const rawTableNo = invoice.table_sessions
      ?.tables_table_sessions_table_idTotables?.table_number || "";
    const meta = getOrderMeta({
      orderType: invoice.table_sessions?.order_type,
      tokenNo: invoice.table_sessions?.token_no,
      vehicleNo: invoice.table_sessions?.vehicle_no,
      tableNumber: rawTableNo,
    });
    const tableNo = meta.orderType === "dine_in" ? rawTableNo : meta.csvLabel;
    return {
      id: invoice.id,
      invoiceNumber: invoice.invoice_number,
      invoiceDateIst: formatIstDate(invoice.paid_at || invoice.created_at),
      financialYear,
      restaurantGstin,
      tableNo,
      paymentMode: paymentMode(invoice.payment_method),
      grossSubtotal: cents(amounts.grossSubtotal),
      discount: cents(amounts.discount),
      taxableValue: cents(amounts.taxableValue),
      cgstRatePct: cents(amounts.cgstRatePct),
      cgst: cents(amounts.cgst),
      sgstRatePct: cents(amounts.sgstRatePct),
      sgst: cents(amounts.sgst),
      totalGst: cents(amounts.totalGst),
      grandTotal: cents(amounts.grandTotal),
      totalTaxRatePct: amounts.totalTaxRatePct,
      rule46CheckStatus: ruleStatusByInvoiceId.get(invoice.id) || "Passed",
    };
  }).sort((a, b) => a.invoiceDateIst.localeCompare(b.invoiceDateIst)
    || a.invoiceNumber.localeCompare(b.invoiceNumber));
}

function buildMonthlySummary(invoices) {
  const summary = invoices.reduce((total, invoice) => {
    const amounts = invoiceAmounts(invoice);
    total.taxableValue += amounts.taxableValue;
    total.totalDiscount += amounts.discount;
    total.cgst += amounts.cgst;
    total.sgst += amounts.sgst;
    total.grandTotal += amounts.grandTotal;
    return total;
  }, {
    invoiceCount: invoices.length,
    taxableValue: 0,
    totalDiscount: 0,
    cgst: 0,
    sgst: 0,
    grandTotal: 0,
  });
  return {
    ...summary,
    taxableValue: cents(summary.taxableValue),
    totalDiscount: cents(summary.totalDiscount),
    cgst: cents(summary.cgst),
    sgst: cents(summary.sgst),
    totalTax: cents(summary.cgst + summary.sgst),
    grandTotal: cents(summary.grandTotal),
  };
}

function buildRateSummary(invoices, month, financialYear) {
  const rates = new Map();
  for (const invoice of invoices) {
    const amounts = invoiceAmounts(invoice);
    const rate = amounts.totalTaxRatePct;
    const row = rates.get(rate) || {
      totalTaxRatePct: rate,
      invoiceCount: 0,
      taxableValue: 0,
      totalDiscount: 0,
      cgst: 0,
      sgst: 0,
      grandTotal: 0,
    };
    row.invoiceCount += 1;
    row.taxableValue += amounts.taxableValue;
    row.totalDiscount += amounts.discount;
    row.cgst += amounts.cgst;
    row.sgst += amounts.sgst;
    row.grandTotal += amounts.grandTotal;
    rates.set(rate, row);
  }

  return [...rates.values()].map((row) => ({
    month,
    financialYear,
    ...row,
    taxableValue: cents(row.taxableValue),
    totalDiscount: cents(row.totalDiscount),
    cgst: cents(row.cgst),
    sgst: cents(row.sgst),
    totalTax: cents(row.cgst + row.sgst),
    grandTotal: cents(row.grandTotal),
  })).sort((a, b) => a.totalTaxRatePct - b.totalTaxRatePct);
}

function csvCell(value) {
  let text = String(value ?? "");
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

function buildCsv(columns, rows) {
  return [
    columns.map(([label]) => csvCell(label)).join(","),
    ...rows.map((row) => columns.map(([, key]) => csvCell(row[key])).join(",")),
  ].join("\r\n");
}

function csvResponse(filename, csv) {
  return new Response(`\uFEFF${csv}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}

export async function GET(request, { params }) {
  try {
    const session = await getSessionFromRequest(request);
    if (!session) return errorResponse("Authentication required.", 401);
    if (!["owner", "super_admin"].includes(session.role)) {
      return errorResponse("You do not have permission to export GSTR-1 reports.", 403);
    }

    const { slug } = await params;
    if (typeof slug !== "string" || slug.length < 1 || slug.length > 120) {
      return errorResponse("Invalid restaurant.", 400);
    }
    const restaurant = await prisma.restaurants.findUnique({
      where: { slug },
      select: { id: true, owner_id: true, name: true, gstin: true, gst_rate: true },
    });
    if (!restaurant) return errorResponse("Restaurant not found.", 404);
    if (session.role !== "super_admin" && restaurant.owner_id !== session.userId) {
      return errorResponse("You do not have access to this restaurant.", 403);
    }

    const search = new URL(request.url).searchParams;
    const parsed = querySchema.safeParse({
      month: search.get("month") ?? undefined,
      format: search.get("format") ?? undefined,
    });
    if (!parsed.success) return errorResponse("Invalid GSTR-1 filters.", 400);

    const month = parsed.data.month || currentMonthInIndia();
    const format = parsed.data.format;
    const monthWindow = monthRange(month);
    const fy = financialYearFor(month);
    const fyInvoices = await prisma.invoices.findMany({
      where: {
        restaurant_id: restaurant.id,
        payment_status: "paid",
        OR: [
          { paid_at: { gte: fy.start, lt: fy.end } },
          { paid_at: null, created_at: { gte: fy.start, lt: fy.end } },
        ],
      },
      orderBy: [{ paid_at: "asc" }, { created_at: "asc" }],
      select: {
        id: true,
        invoice_number: true,
        subtotal: true,
        discount_amount: true,
        cgst_amount: true,
        sgst_amount: true,
        grand_total: true,
        payment_method: true,
        paid_at: true,
        created_at: true,
        table_sessions: {
          select: {
            order_type: true,
            token_no: true,
            vehicle_no: true,
            tables_table_sessions_table_idTotables: {
              select: { table_number: true },
            },
          },
        },
      },
    });

    const monthInvoices = fyInvoices.filter((invoice) => {
      const timestamp = invoice.paid_at || invoice.created_at;
      return timestamp >= monthWindow.start && timestamp < monthWindow.end;
    });
    const rule46 = buildRule46(restaurant, fyInvoices);
    const invoiceRows = buildInvoiceRows(
      monthInvoices,
      rule46.gstin,
      fy.label,
      rule46.statusByInvoiceId,
    );
    const monthlySummary = buildMonthlySummary(monthInvoices);
    const rateSummary = buildRateSummary(monthInvoices, month, fy.label);
    const safeSlug = slug.replace(/[^a-z0-9-]/gi, "-");

    if (format === "csv_invoices") {
      return csvResponse(
        `gstr1-invoices-${safeSlug}-${month}.csv`,
        buildCsv(CSV_INVOICE_COLUMNS, invoiceRows),
      );
    }
    if (format === "csv_rate_summary") {
      return csvResponse(
        `gstr1-rate-summary-${safeSlug}-${month}.csv`,
        buildCsv(CSV_RATE_COLUMNS, rateSummary),
      );
    }

    return Response.json({
      restaurant: {
        name: restaurant.name,
        gstin: rule46.gstin,
        configuredGstRatePct: rule46.configuredRate,
      },
      month,
      financialYear: fy.label,
      monthlySummary,
      rateSummary,
      rule46: {
        financialYear: fy.label,
        gstin: rule46.gstin,
        checks: rule46.checks,
        details: rule46.details,
      },
      invoices: invoiceRows,
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return internalError(error);
  }
}
