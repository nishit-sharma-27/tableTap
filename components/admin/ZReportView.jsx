"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Printer, ReceiptText } from "lucide-react";
import { motion } from "framer-motion";

const SHIFTS = [
  ["full_day", "Full Day"],
  ["lunch", "Lunch 11–4"],
  ["dinner", "Dinner 4–12"],
  ["custom", "Custom"],
];
const PAYMENTS = [
  ["cash", "Cash", "#4D7C0F"],
  ["counter_upi", "Counter UPI", "#6B214F"],
  ["upi_online", "Online UPI", "#7E285D"],
  ["card", "Card", "#63545E"],
];

const currency = (value) => `₹${Number(value || 0).toLocaleString("en-IN", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})}`;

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

function formatTime(value) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(new Date(value));
}

function LoadingState() {
  return (
    <div className="space-y-4" aria-label="Loading Z-Report" aria-busy="true">
      <div className="grid gap-3 md:grid-cols-2">{[0, 1].map((index) => <div key={index} className="h-28 rounded-2xl border border-[#E8DCE5] bg-white p-5"><div className="skeleton h-3 w-36 rounded-full" /><div className="skeleton mt-5 h-8 w-40 rounded-full" /></div>)}</div>
      <div className="grid gap-4 lg:grid-cols-2">{[0, 1].map((index) => <div key={index} className="h-64 rounded-2xl border border-[#E8DCE5] bg-white p-5"><div className="skeleton h-4 w-40 rounded-full" />{[0, 1, 2, 3].map((row) => <div key={row} className="skeleton mt-5 h-7 rounded-lg" />)}</div>)}</div>
    </div>
  );
}

export default function ZReportView({ restaurantSlug }) {
  const [date, setDate] = useState(todayInIndia);
  const [shift, setShift] = useState("full_day");
  const [startTime, setStartTime] = useState("11:00");
  const [endTime, setEndTime] = useState("15:59");
  const [paper, setPaper] = useState("a4");
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!restaurantSlug || !date || (shift === "custom" && (!startTime || !endTime || startTime >= endTime))) {
      setLoading(false);
      setReport(null);
      setError("");
      return undefined;
    }

    const controller = new AbortController();
    const params = new URLSearchParams({ date, shift });
    if (shift === "custom") {
      params.set("startTime", startTime);
      params.set("endTime", endTime);
    }
    setLoading(true);
    setError("");
    fetch(`/api/admin/${encodeURIComponent(restaurantSlug)}/reports/z-report?${params}`, {
      cache: "no-store",
      signal: controller.signal,
    }).then(async (response) => {
      if (response.status === 401) {
        window.location.assign("/login");
        return null;
      }
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Could not load the Z-Report.");
      return body;
    }).then((body) => {
      if (!controller.signal.aborted && body) setReport(body);
    }).catch((requestError) => {
      if (!controller.signal.aborted) setError(requestError.message);
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [restaurantSlug, date, shift, startTime, endTime]);

  const printReport = () => {
    if (!report) return;
    const clearPrintMode = () => {
      delete document.body.dataset.printMode;
      window.removeEventListener("afterprint", clearPrintMode);
    };
    document.body.dataset.printMode = "zreport";
    window.addEventListener("afterprint", clearPrintMode, { once: true });
    window.print();
    window.setTimeout(clearPrintMode, 60000);
  };

  const shiftValid = shift !== "custom" || (startTime && endTime && startTime < endTime);
  const windowLabel = report?.window
    ? `${report.window.startTime}–${report.window.endTime} IST`
    : "";
  const tax = report?.taxSummary;
  const operations = report?.operations;
  const cash = report?.cashDrawer;

  return (
    <section className={`zreport-print-root ${paper === "receipt" ? "zreport-receipt" : ""} min-w-0 space-y-4`}>
      <div className="zreport-no-print flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-black text-[#1F131B]">Z-Report</h2>
          <p className="mt-1 text-sm text-[#63545E]">Closing totals for paid invoices in India Standard Time.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-xs font-bold text-[#63545E]">Date
            <input aria-label="Z-Report date" type="date" value={date} onChange={(event) => setDate(event.target.value)} className="ml-2 min-h-10 rounded-xl border border-[#E8DCE5] bg-white px-3 text-sm text-[#1F131B]" />
          </label>
          <label className="text-xs font-bold text-[#63545E]">Paper
            <select value={paper} onChange={(event) => setPaper(event.target.value)} className="ml-2 min-h-10 rounded-xl border border-[#E8DCE5] bg-white px-3 text-sm text-[#1F131B]">
              <option value="a4">A4</option>
              <option value="receipt">80 mm</option>
            </select>
          </label>
          <button onClick={printReport} disabled={!report || loading} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-[#1F131B] px-4 py-2 text-sm font-extrabold text-white transition hover:bg-[#6B214F] disabled:opacity-50"><Printer size={16} />Print Z-Report</button>
        </div>
      </div>

      <div className="zreport-no-print flex flex-wrap gap-2">
        {SHIFTS.map(([key, label]) => <button key={key} onClick={() => setShift(key)} aria-pressed={shift === key} className={`min-h-10 rounded-xl px-4 py-2 text-sm font-bold transition ${shift === key ? "bg-[#6B214F] text-white shadow-sm" : "border border-[#E8DCE5] bg-white text-[#63545E] hover:border-[#6B214F]"}`}>{label}</button>)}
        {shift === "custom" && <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#E8DCE5] bg-white px-3 py-1.5">
          <label className="text-xs font-bold text-[#63545E]">Start
            <input aria-label="Custom shift start time" type="time" value={startTime} onChange={(event) => setStartTime(event.target.value)} className="ml-2 min-h-9 rounded-lg border border-[#E8DCE5] px-2 text-sm text-[#1F131B]" />
          </label>
          <label className="text-xs font-bold text-[#63545E]">End
            <input aria-label="Custom shift end time" type="time" value={endTime} onChange={(event) => setEndTime(event.target.value)} className="ml-2 min-h-9 rounded-lg border border-[#E8DCE5] px-2 text-sm text-[#1F131B]" />
          </label>
        </div>}
      </div>

      {shift === "custom" && !shiftValid && <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900">Select a valid time range where the end is later than the start.</p>}
      {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">{error}</p>}

      {loading ? <LoadingState /> : report && (
        <div className="space-y-4">
          <header className="zreport-print-heading hidden border-b-2 border-black pb-4">
            <p className="text-xl font-black">{report.restaurant.name}</p>
            <p className="mt-1 text-sm">GSTIN: {report.restaurant.gstin || "Not configured"}</p>
            <h1 className="mt-4 text-2xl font-black">Z-Report · {report.window.shiftLabel}</h1>
            <p className="mt-1">{report.window.date} · {windowLabel}</p>
          </header>
          {operations.activeUnsettledCount > 0 && <div className="flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-amber-950">
            <AlertTriangle size={20} className="mt-0.5 shrink-0 text-amber-700" />
            <div className="min-w-0"><p className="font-extrabold">{operations.activeUnsettledCount} {operations.activeUnsettledCount === 1 ? "table is" : "tables are"} still open — settle before closing.</p><p className="mt-0.5 text-sm">Recorded unsettled invoice value: <b className="font-mono tabular-nums">{currency(operations.activeUnsettledValue)}</b></p></div>
          </div>}

          <div className="grid gap-3 md:grid-cols-2">
            <motion.article initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="rounded-2xl border border-[#D4E4B8] bg-[#F2F7E8] p-5 shadow-card">
              <p className="text-xs font-extrabold uppercase tracking-wide text-[#4D7C0F]">Expected Cash in Drawer</p>
              <p className="mt-2 font-mono text-3xl font-black text-[#36590A] tabular-nums">{currency(cash.expectedCashInDrawer)}</p>
              <p className="mt-1 text-sm font-semibold text-[#4D7C0F]">Cash payments · {report.paymentBreakdown.cash.invoiceCount} invoices</p>
            </motion.article>
            <motion.article initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.06 }} className="rounded-2xl border border-[#E8DCE5] bg-[#FDF2F8] p-5 shadow-card">
              <p className="text-xs font-extrabold uppercase tracking-wide text-[#6B214F]">Digital Settlement</p>
              <p className="mt-2 font-mono text-3xl font-black text-[#50163B] tabular-nums">{currency(cash.totalDigitalCollected)}</p>
              <p className="mt-1 text-sm font-semibold text-[#6B214F]">UPI and card collections</p>
            </motion.article>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E8DCE5] bg-white px-4 py-3">
            <span className="text-sm font-bold text-[#63545E]">Grand Total Collected</span>
            <span className="font-mono text-xl font-black text-[#1F131B] tabular-nums">{currency(cash.grandTotalCollected)}</span>
          </div>

          <div className="grid min-w-0 gap-4 lg:grid-cols-2">
            <article className="min-w-0 rounded-2xl border border-[#E8DCE5] bg-white p-4 shadow-card sm:p-5">
              <h3 className="font-extrabold text-[#1F131B]">Payment Method Breakdown</h3>
              <div className="mt-4 space-y-4">
                {PAYMENTS.map(([key, label, color]) => {
                  const method = report.paymentBreakdown[key];
                  return <div key={key}>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-sm"><span className="font-bold text-[#1F131B]">{label}<span className="ml-1.5 text-xs font-medium text-[#63545E]">({method.invoiceCount})</span></span><span className="font-mono font-bold text-[#1F131B] tabular-nums">{currency(method.grandTotal)} <span className="text-xs font-medium text-[#63545E]">({method.sharePct}%)</span></span></div>
                    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-[#F3EAF0]"><motion.div initial={{ width: 0 }} animate={{ width: `${Math.min(100, method.sharePct)}%` }} transition={{ duration: 0.5 }} className="h-full rounded-full" style={{ backgroundColor: color }} /></div>
                    <div className="mt-1 flex flex-wrap justify-between gap-x-3 text-[11px] text-[#63545E]"><span>Subtotal {currency(method.subtotal)}</span><span>Discount {currency(method.discount)}</span><span>Tax {currency(method.tax)}</span></div>
                  </div>;
                })}
              </div>
            </article>

            <article className="min-w-0 rounded-2xl border border-[#E8DCE5] bg-white p-4 shadow-card sm:p-5">
              <h3 className="font-extrabold text-[#1F131B]">Tax &amp; Discount Reconciliation</h3>
              <dl className="mt-4 divide-y divide-[#F0E7ED] text-sm">
                {[["Gross Subtotal", tax.grossSubtotal], ["Total Discounts", tax.totalDiscounts], ["Net Taxable Value", tax.netTaxableValue], ["CGST", tax.totalCgst], ["SGST", tax.totalSgst], ["Total GST", tax.totalGst]].map(([label, amount]) => <div key={label} className="flex justify-between gap-3 py-2"><dt className={label === "Total GST" ? "font-extrabold text-[#1F131B]" : "text-[#63545E]"}>{label}</dt><dd className="font-mono font-bold text-[#1F131B] tabular-nums">{currency(amount)}</dd></div>)}
              </dl>
            </article>
          </div>

          <article className="rounded-2xl border border-[#E8DCE5] bg-white p-4 shadow-card sm:p-5">
            <h3 className="font-extrabold text-[#1F131B]">Shift Operations</h3>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {[["Paid Invoices", operations.paidInvoiceCount], ["Average Bill", currency(operations.averageBillValue)], ["Dine-in Sessions", operations.totalDineInSessions], ["First Bill", operations.firstInvoiceTime || "—"], ["Last Bill", operations.lastInvoiceTime || "—"]].map(([label, value]) => <div key={label} className="min-w-0 rounded-xl bg-[#FAF6F9] p-3"><p className="truncate text-[11px] font-bold uppercase tracking-wide text-[#63545E]">{label}</p><p className="mt-1 truncate font-mono text-base font-extrabold text-[#1F131B] tabular-nums">{value}</p></div>)}
            </div>
          </article>

          <details open className="rounded-2xl border border-[#E8DCE5] bg-white shadow-card">
            <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3.5 font-extrabold text-[#1F131B]"><ReceiptText size={18} className="text-[#6B214F]" />Invoices in this shift <span className="rounded-full bg-[#FDF2F8] px-2 py-0.5 text-xs font-bold text-[#6B214F]">{report.invoices.length}</span></summary>
            <div className="overflow-x-auto border-t border-[#E8DCE5]">
              <table className="w-full min-w-[680px] text-left text-sm">
                <thead className="bg-[#FAF6F9] text-[11px] uppercase tracking-wide text-[#63545E]"><tr><th className="px-4 py-3">Invoice</th><th className="px-3 py-3">Table</th><th className="px-3 py-3">Paid at</th><th className="px-3 py-3">Method</th><th className="px-3 py-3 text-right">Subtotal</th><th className="px-3 py-3 text-right">Discount</th><th className="px-3 py-3 text-right">GST</th><th className="px-4 py-3 text-right">Total</th></tr></thead>
                <tbody>{report.invoices.map((invoice) => <tr key={invoice.id} className="border-t border-[#F0E7ED]">
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-bold">{invoice.invoiceNumber}</td><td className="px-3 py-3">{invoice.tableNumber ? `#${invoice.tableNumber}` : "—"}</td><td className="whitespace-nowrap px-3 py-3">{formatTime(invoice.paidAt)}</td><td className="whitespace-nowrap px-3 py-3">{PAYMENTS.find(([key]) => key === invoice.paymentMethod)?.[1] || invoice.paymentMethod}</td><td className="px-3 py-3 text-right font-mono tabular-nums">{currency(invoice.subtotal)}</td><td className="px-3 py-3 text-right font-mono tabular-nums">{currency(invoice.discount)}</td><td className="px-3 py-3 text-right font-mono tabular-nums">{currency(invoice.tax)}</td><td className="px-4 py-3 text-right font-mono font-bold tabular-nums">{currency(invoice.grandTotal)}</td>
                </tr>)}</tbody>
              </table>
              {!report.invoices.length && <p className="px-4 py-8 text-center text-sm text-[#63545E]">No paid invoices in this shift.</p>}
            </div>
          </details>

          <footer className="hidden border-t border-black pt-5 text-xs text-black sm:flex sm:items-end sm:justify-between">
            <span>Generated for {report.restaurant.name} · {report.restaurant.gstin || "GSTIN not configured"}</span>
            <span className="ml-10 inline-block w-56 border-t border-black pt-2 text-center">Manager / Cashier Sign</span>
          </footer>
        </div>
      )}
    </section>
  );
}
