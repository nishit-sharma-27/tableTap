"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  IndianRupee,
  ReceiptText,
  ShieldCheck,
} from "lucide-react";
import { motion } from "framer-motion";

const money = (value) => `₹${Number(value || 0).toLocaleString("en-IN", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})}`;

function currentMonthInIndia() {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}`;
}

function InvoiceNumberList({ numbers }) {
  if (!numbers?.length) return null;
  return (
    <ul className="mt-2 max-h-28 space-y-1 overflow-y-auto rounded-lg bg-white/70 p-2 font-mono text-xs text-[#63545E]">
      {numbers.map((number, index) => <li key={`${number}-${index}`} className="break-all">{number}</li>)}
    </ul>
  );
}

function RuleCheck({ check }) {
  const Icon = check.passed ? CheckCircle2 : AlertTriangle;
  const statusClass = check.passed
    ? "bg-[#F2F7E8] text-[#4D7C0F]"
    : "bg-amber-100 text-amber-800";
  return (
    <details className={`group rounded-xl border p-3 ${check.passed ? "border-[#D4E4B8] bg-[#FAFCF6]" : "border-amber-200 bg-[#FFFBEB]"}`}>
      <summary className="flex min-h-8 cursor-pointer list-none items-center gap-2">
        <Icon size={17} className={check.passed ? "shrink-0 text-[#4D7C0F]" : "shrink-0 text-amber-700"} />
        <span className="min-w-0 flex-1 text-sm font-bold text-[#1F131B]">{check.label}</span>
        <span className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-extrabold uppercase tracking-wide ${statusClass}`}>
          {check.passed ? "Passed" : "Attention Needed"}
        </span>
      </summary>
      <div className="pl-6 pt-2 text-xs leading-relaxed text-[#63545E]">
        <p>{check.details}</p>
        <InvoiceNumberList numbers={check.offendingInvoiceNumbers} />
      </div>
    </details>
  );
}

export default function Gstr1ExportCard({ restaurantSlug }) {
  const [month, setMonth] = useState(currentMonthInIndia);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [downloading, setDownloading] = useState("");

  useEffect(() => {
    if (!restaurantSlug || !month) return undefined;
    const controller = new AbortController();
    setLoading(true);
    setError("");

    fetch(`/api/admin/${encodeURIComponent(restaurantSlug)}/reports/gstr1?month=${encodeURIComponent(month)}`, {
      cache: "no-store",
      signal: controller.signal,
    }).then(async (response) => {
      if (response.status === 401) {
        window.location.assign("/login");
        return null;
      }
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Could not load the GSTR-1 summary.");
      return body;
    }).then((body) => {
      if (!controller.signal.aborted && body) setReport(body);
    }).catch((requestError) => {
      if (!controller.signal.aborted) setError(requestError.message);
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });

    return () => controller.abort();
  }, [restaurantSlug, month]);

  const downloadCsv = async (format) => {
    setDownloading(format);
    setError("");
    try {
      const params = new URLSearchParams({ month, format });
      const response = await fetch(
        `/api/admin/${encodeURIComponent(restaurantSlug)}/reports/gstr1?${params}`,
        { cache: "no-store" },
      );
      if (response.status === 401) {
        window.location.assign("/login");
        return;
      }
      if (!response.ok) {
        const body = await response.json();
        throw new Error(body.error || "Could not download the GSTR-1 CSV.");
      }

      const blob = await response.blob();
      const disposition = response.headers.get("Content-Disposition") || "";
      const filename = disposition.match(/filename="([^"]+)"/)?.[1] || "gstr1-export.csv";
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch (requestError) {
      setError(requestError.message || "Could not download the GSTR-1 CSV.");
    } finally {
      setDownloading("");
    }
  };

  const summary = report?.monthlySummary;
  const checks = report?.rule46?.checks || [];
  const allPassed = checks.length > 0 && checks.every((check) => check.passed);
  const kpis = [
    { label: "Invoices", value: summary?.invoiceCount?.toLocaleString("en-IN") ?? "—", icon: ReceiptText, tone: "bg-[#FDF2F8] text-[#6B214F]" },
    { label: "Taxable Value", value: summary ? money(summary.taxableValue) : "—", icon: IndianRupee, tone: "bg-[#F2F7E8] text-[#4D7C0F]" },
    { label: "CGST", value: summary ? money(summary.cgst) : "—", icon: IndianRupee, tone: "bg-[#FDF2F8] text-[#6B214F]" },
    { label: "SGST", value: summary ? money(summary.sgst) : "—", icon: IndianRupee, tone: "bg-[#F2F7E8] text-[#4D7C0F]" },
    { label: "Total GST", value: summary ? money(summary.totalTax) : "—", icon: IndianRupee, tone: "bg-[#FDF2F8] text-[#6B214F]" },
    { label: "Grand Total", value: summary ? money(summary.grandTotal) : "—", icon: IndianRupee, tone: "bg-[#F2F7E8] text-[#4D7C0F]" },
  ];

  return (
    <article className="min-w-0 space-y-4 rounded-2xl border border-[#E8DCE5] bg-white p-4 shadow-card sm:p-5">
      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#FDF2F8] text-[#6B214F]">
            <FileSpreadsheet size={21} />
          </span>
          <div className="min-w-0">
            <h3 className="font-extrabold text-[#1F131B]">GSTR-1 &amp; Rule 46 Review</h3>
            <p className="mt-1 text-xs text-[#63545E]">
              Monthly paid invoices · {report?.financialYear || "Financial year"} · informational checks
            </p>
          </div>
        </div>
        <label className="flex min-h-10 items-center gap-2 text-sm font-bold text-[#63545E]">
          <span>Month</span>
          <input
            aria-label="GSTR-1 month"
            type="month"
            value={month}
            onChange={(event) => setMonth(event.target.value)}
            className="min-h-10 rounded-xl border border-[#E8DCE5] bg-white px-3 text-sm text-[#1F131B] outline-none focus:border-[#6B214F]"
          />
        </label>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => downloadCsv("csv_invoices")}
          disabled={loading || Boolean(downloading)}
          className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-[#6B214F] px-4 py-2 text-sm font-extrabold text-white transition hover:bg-[#50163B] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Download size={16} />
          {downloading === "csv_invoices" ? "Preparing…" : "Download GSTR-1 Invoice CSV"}
        </button>
        <button
          type="button"
          onClick={() => downloadCsv("csv_rate_summary")}
          disabled={loading || Boolean(downloading)}
          className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-[#D4E4B8] bg-[#F2F7E8] px-4 py-2 text-sm font-extrabold text-[#4D7C0F] transition hover:bg-[#E9F1D9] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Download size={16} />
          {downloading === "csv_rate_summary" ? "Preparing…" : "Download Rate Summary CSV"}
        </button>
      </div>

      {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">{error}</p>}

      {loading ? (
        <div className="grid gap-2 sm:grid-cols-3 xl:grid-cols-6" aria-label="Loading GSTR-1 totals" aria-busy="true">
          {kpis.map((kpi) => <div key={kpi.label} className="h-20 animate-pulse rounded-xl bg-[#FAF6F9]" />)}
        </div>
      ) : report && (
        <>
          <div className="grid gap-2 sm:grid-cols-3 xl:grid-cols-6">
            {kpis.map(({ label, value, icon: Icon, tone }, index) => (
              <motion.div
                key={label}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.025 }}
                className="min-w-0 rounded-xl border border-[#F0E7ED] bg-[#FFFCFE] p-3"
              >
                <p className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wide text-[#63545E]">
                  <span className={`flex h-6 w-6 items-center justify-center rounded-lg ${tone}`}><Icon size={13} /></span>
                  {label}
                </p>
                <p className="mt-2 truncate text-sm font-black tabular-nums text-[#1F131B]" title={String(value)}>{value}</p>
              </motion.div>
            ))}
          </div>

          <section className="rounded-2xl border border-[#E8DCE5] bg-[#FAF6F9] p-3 sm:p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck size={19} className="text-[#6B214F]" />
                <h4 className="font-extrabold text-[#1F131B]">Rule 46 Compliance Health</h4>
              </div>
              <span className={`rounded-full px-3 py-1 text-xs font-extrabold ${allPassed ? "bg-[#DCFCE7] text-[#166534]" : "bg-rose-100 text-rose-800"}`}>
                {allPassed ? "Passed" : "Attention Needed"}
              </span>
            </div>
            <p className="mb-3 text-xs text-[#63545E]">
              Checks cover paid invoices in {report.rule46.financialYear}; expand a check to review flagged invoice numbers.
              {!report.rule46.gstin && " Restaurant GSTIN is not configured."}
            </p>
            <div className="grid gap-2 lg:grid-cols-2">
              {checks.map((check) => <RuleCheck key={check.key} check={check} />)}
            </div>
          </section>

          <div className="flex items-start gap-2 rounded-xl border border-[#E8DCC5] bg-[#FBF7EC] px-3 py-3 text-xs leading-relaxed text-[#63545E]">
            <AlertTriangle size={16} className="mt-0.5 shrink-0 text-[#8A6A32]" />
            <p>
              <span className="font-extrabold text-[#6B214F]">CA Tax Note:</span>{" "}
              Informational check only — confirm GST rate (standalone restaurants typically charge 5% without regular ITC vs 18% on specified hotel premises), B2CS/place-of-supply details, and Rs. 5 Cr e-invoicing thresholds with a Chartered Accountant before filing.
            </p>
          </div>
        </>
      )}
    </article>
  );
}
