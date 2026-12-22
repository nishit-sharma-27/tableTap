"use client";

import { useEffect, useMemo, useState } from "react";
import { BarChart3, Download, Search, TrendingDown, TrendingUp, Utensils } from "lucide-react";
import { motion } from "framer-motion";
import PeakHoursView from "./PeakHoursView";
import ZReportView from "./ZReportView";

const money = (value) => `₹${Number(value || 0).toLocaleString("en-IN", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
})}`;

const DATE_PRESETS = [
  ["today", "Today"],
  ["yesterday", "Yesterday"],
  ["7d", "Last 7 Days"],
  ["30d", "Last 30 Days"],
  ["custom", "Custom"],
];

function Skeleton() {
  return (
    <div className="space-y-4" aria-label="Loading dish report" aria-busy="true">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => <div key={index} className="h-28 rounded-2xl border border-[#E8DCE5] bg-white p-4"><div className="skeleton h-3 w-24 rounded-full" /><div className="skeleton mt-5 h-7 w-32 rounded-full" /></div>)}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {[0, 1].map((index) => <div key={index} className="h-56 rounded-2xl border border-[#E8DCE5] bg-white p-5"><div className="skeleton h-4 w-40 rounded-full" /><div className="skeleton mt-6 h-28 rounded-xl" /></div>)}
      </div>
      <div className="h-72 rounded-2xl border border-[#E8DCE5] bg-white p-5"><div className="skeleton h-4 w-40 rounded-full" />{[0, 1, 2, 3].map((row) => <div key={row} className="skeleton mt-5 h-8 rounded-lg" />)}</div>
    </div>
  );
}

function VegBadge({ veg }) {
  return (
    <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-[3px] border-2 border-white bg-white shadow-[0_0_0_1px_#D8C9D3]" aria-label={veg ? "Vegetarian" : "Non-vegetarian"} title={veg ? "Vegetarian" : "Non-vegetarian"}>
      <span className={`h-2.5 w-2.5 ${veg ? "rounded-sm bg-[#16A34A]" : "bg-[#DC2626] [clip-path:polygon(50%_0,0_100%,100%_100%)]"}`} />
    </span>
  );
}

export default function ReportsPanel({ restaurantSlug }) {
  const [reportTab, setReportTab] = useState("dishes");
  const [preset, setPreset] = useState("today");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [scope, setScope] = useState("paid");
  const [category, setCategory] = useState("");
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [csvBusy, setCsvBusy] = useState(false);
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState({ key: "grossRevenue", direction: "desc" });

  useEffect(() => {
    if (reportTab !== "dishes") return undefined;
    if (!restaurantSlug) return undefined;
    if (preset === "custom" && (!from || !to || from > to)) {
      setLoading(false);
      setReport(null);
      setError("");
      return undefined;
    }

    const controller = new AbortController();
    const params = new URLSearchParams({ preset, scope });
    if (preset === "custom") {
      params.set("from", from);
      params.set("to", to);
    }
    if (category) params.set("category", category);

    setLoading(true);
    setError("");
    fetch(`/api/admin/${encodeURIComponent(restaurantSlug)}/reports/dishes?${params}`, {
      cache: "no-store",
      signal: controller.signal,
    }).then(async (response) => {
      if (response.status === 401) {
        window.location.assign("/login");
        return null;
      }
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Could not load dish sales.");
      return body;
    }).then((body) => {
      if (!controller.signal.aborted && body) setReport(body);
    }).catch((requestError) => {
      if (!controller.signal.aborted) setError(requestError.message);
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [restaurantSlug, preset, from, to, scope, category, reportTab]);

  const downloadCsv = async () => {
    setCsvBusy(true);
    setError("");
    try {
      const params = new URLSearchParams({ preset, scope, format: "csv" });
      if (preset === "custom") {
        params.set("from", from);
        params.set("to", to);
      }
      if (category) params.set("category", category);
      const response = await fetch(`/api/admin/${encodeURIComponent(restaurantSlug)}/reports/dishes?${params}`, { cache: "no-store" });
      if (response.status === 401) {
        window.location.assign("/login");
        return;
      }
      if (!response.ok) {
        const body = await response.json();
        throw new Error(body.error || "Could not download the CSV report.");
      }
      const blob = await response.blob();
      const disposition = response.headers.get("Content-Disposition") || "";
      const filename = disposition.match(/filename="([^"]+)"/)?.[1] || "dish-sales.csv";
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(link.href);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setCsvBusy(false);
    }
  };

  const sortedDishes = useMemo(() => {
    const rows = (report?.dishes || []).filter((dish) => dish.name.toLowerCase().includes(search.trim().toLowerCase()));
    return rows.sort((a, b) => {
      const left = a[sort.key], right = b[sort.key];
      const result = typeof left === "string" ? left.localeCompare(right) : left - right;
      return result * (sort.direction === "asc" ? 1 : -1);
    });
  }, [report, search, sort]);

  const setSortKey = (key) => setSort((current) => ({
    key,
    direction: current.key === key && current.direction === "desc" ? "asc" : "desc",
  }));
  const summary = report?.summary;
  const cards = [
    { label: "Units Sold", value: summary?.totalUnitsSold?.toLocaleString("en-IN") ?? "—", icon: Utensils, halo: "bg-[#FDF2F8] text-[#6B214F]" },
    { label: "Gross Dish Revenue", value: summary ? money(summary.totalGrossItemRevenue) : "—", icon: TrendingUp, halo: "bg-[#F2F7E8] text-[#4D7C0F]" },
    { label: "Top Selling Dish", value: summary?.topDish || "—", icon: BarChart3, halo: "bg-[#FDF2F8] text-[#6B214F]", compact: true },
    { label: "Top Category", value: summary?.topCategory || "—", icon: TrendingDown, halo: "bg-[#F2F7E8] text-[#4D7C0F]", compact: true },
  ];

  return (
    <section className="min-w-0 space-y-4 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-black text-[#1F131B]">Reports</h2>
          <p className="mt-1 text-sm text-[#63545E]">Sales insights for smarter prep and menu decisions.</p>
        </div>
        {reportTab === "dishes" && <button onClick={downloadCsv} disabled={loading || csvBusy || (preset === "custom" && (!from || !to || from > to))} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#6B214F] px-4 py-2.5 text-sm font-extrabold text-white transition hover:bg-[#50163B] disabled:cursor-not-allowed disabled:opacity-50">
          <Download size={17} />{csvBusy ? "Preparing CSV…" : "Download CSV"}
        </button>}
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1">
        {[["dishes", "Dish-Wise Sales"], ["z-report", "Z-Report"], ["peak-hours", "Peak Hours"]].map(([key, label]) => (
          <button key={key} onClick={() => setReportTab(key)} className={`min-h-10 shrink-0 rounded-full border px-4 py-2 text-sm font-bold transition ${reportTab === key ? "border-[#6B214F] bg-[#6B214F] text-white" : "border-[#E8DCE5] bg-white text-[#63545E] hover:border-[#6B214F]"}`}>{label}</button>
        ))}
      </div>

      {reportTab === "z-report" ? <ZReportView restaurantSlug={restaurantSlug} /> : reportTab === "peak-hours" ? (
        <PeakHoursView restaurantSlug={restaurantSlug} />
      ) : (
        <>
          <div className="rounded-2xl border border-[#E8DCE5] bg-white p-3 shadow-card sm:p-4">
            <div className="flex flex-wrap items-center gap-2">
              {DATE_PRESETS.map(([key, label]) => <button key={key} onClick={() => setPreset(key)} aria-pressed={preset === key} className={`min-h-10 rounded-xl px-3 py-2 text-sm font-bold transition ${preset === key ? "bg-[#6B214F] text-white" : "border border-[#E8DCE5] bg-white text-[#63545E] hover:bg-[#FDF2F8]"}`}>{label}</button>)}
              {preset === "custom" && <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                <label className="text-xs font-bold text-[#63545E]">From <input aria-label="From date" type="date" value={from} max={to || undefined} onChange={(event) => setFrom(event.target.value)} className="ml-1 min-h-10 rounded-lg border border-[#E8DCE5] px-2 text-sm text-[#1F131B]" /></label>
                <label className="text-xs font-bold text-[#63545E]">To <input aria-label="To date" type="date" value={to} min={from || undefined} onChange={(event) => setTo(event.target.value)} className="ml-1 min-h-10 rounded-lg border border-[#E8DCE5] px-2 text-sm text-[#1F131B]" /></label>
              </div>}
              <span className="hidden h-8 border-l border-[#E8DCE5] sm:block" />
              <div className="inline-flex rounded-xl border border-[#E8DCE5] bg-[#FAF6F9] p-1">
                {[["paid", "Paid Only"], ["all", "Include Open"]].map(([key, label]) => <button key={key} onClick={() => setScope(key)} aria-pressed={scope === key} className={`min-h-9 rounded-lg px-3 text-xs font-extrabold ${scope === key ? "bg-white text-[#6B214F] shadow-sm" : "text-[#63545E]"}`}>{label}</button>)}
              </div>
              <label className="ml-auto flex min-h-10 items-center gap-2 text-sm font-bold text-[#63545E]">
                <span className="sr-only">Category</span>
                <select value={category} onChange={(event) => setCategory(event.target.value)} className="min-h-10 max-w-[190px] rounded-xl border border-[#E8DCE5] bg-white px-3 text-sm text-[#1F131B]">
                  <option value="">All categories</option>
                  {(report?.categories || []).map((name) => <option key={name} value={name}>{name}</option>)}
                </select>
              </label>
            </div>
            {report?.range && <p className="mt-3 text-xs font-medium text-[#63545E]">Showing {report.range.from === report.range.to ? report.range.from : `${report.range.from} – ${report.range.to}`} · India Standard Time · {scope === "paid" ? "settled sessions" : "settled and open sessions"}</p>}
          </div>

          {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">{error}</p>}
          {loading ? <Skeleton /> : report && (
            <>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {cards.map(({ label, value, icon: Icon, halo, compact }, index) => (
                  <motion.article key={label} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.04 }} className="min-w-0 rounded-2xl border border-[#E8DCE5] bg-white p-4 shadow-card">
                    <div className="flex items-center justify-between gap-2"><p className="text-xs font-bold uppercase tracking-wide text-[#63545E]">{label}</p><span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${halo}`}><Icon size={18} /></span></div>
                    <p className={`mt-3 truncate font-extrabold text-[#1F131B] tabular-nums ${compact ? "text-lg" : "text-2xl"}`} title={String(value)}>{value}</p>
                  </motion.article>
                ))}
              </div>

              {report.dishes.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#D8C9D3] bg-white px-5 py-14 text-center">
                  <Utensils className="mx-auto text-[#6B214F]" size={28} />
                  <h3 className="mt-3 font-extrabold text-[#1F131B]">No dish sales in this date range</h3>
                  <p className="mt-1 text-sm text-[#63545E]">Try another date range or include open sessions.</p>
                </div>
              ) : (
                <>
                  <div className="grid gap-4 lg:grid-cols-2">
                    <article className="min-w-0 rounded-2xl border border-[#E8DCE5] bg-white p-4 shadow-card sm:p-5">
                      <h3 className="font-extrabold text-[#1F131B]">Category Share</h3>
                      <div className="mt-4 space-y-4">
                        {report.categoryBreakdown.map((item) => <div key={item.category}>
                          <div className="mb-1.5 flex items-center justify-between gap-3 text-sm"><span className="truncate font-bold text-[#1F131B]">{item.category}</span><span className="shrink-0 font-mono text-xs font-semibold text-[#63545E] tabular-nums">{money(item.revenue)} · {item.sharePct}%</span></div>
                          <div className="h-2.5 overflow-hidden rounded-full bg-[#F3EAF0]"><motion.div initial={{ width: 0 }} animate={{ width: `${Math.min(100, item.sharePct)}%` }} transition={{ duration: 0.55 }} className="h-full rounded-full bg-gradient-to-r from-[#6B214F] to-[#7E285D]" /></div>
                        </div>)}
                        {!report.categoryBreakdown.length && <p className="text-sm text-[#63545E]">No category totals for this selection.</p>}
                      </div>
                    </article>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <article className="min-w-0 rounded-2xl border border-[#E8DCE5] bg-white p-4 shadow-card">
                        <h3 className="flex items-center gap-2 font-extrabold text-[#1F131B]"><TrendingUp size={17} className="text-[#4D7C0F]" />Top 5 Bestsellers</h3>
                        <ol className="mt-3 space-y-2">{report.top5.map((dish, index) => <li key={`${dish.name}-${index}`} className="flex min-w-0 items-center gap-2 text-sm"><span className="font-mono text-xs font-bold text-[#6B214F]">{String(index + 1).padStart(2, "0")}</span><span className="min-w-0 flex-1 truncate font-semibold text-[#1F131B]">{dish.name}</span><span className="font-mono text-xs text-[#63545E] tabular-nums">{money(dish.grossRevenue)}</span></li>)}</ol>
                        {!report.top5.length && <p className="mt-3 text-sm text-[#63545E]">No dishes sold.</p>}
                      </article>
                      <article className="min-w-0 rounded-2xl border border-[#E8DCE5] bg-white p-4 shadow-card">
                        <h3 className="flex items-center gap-2 font-extrabold text-[#1F131B]"><TrendingDown size={17} className="text-[#6B214F]" />Slow Movers</h3>
                        <ul className="mt-3 space-y-2">{report.slowMovers.map((dish) => <li key={`${dish.name}-${dish.category}`} className="flex min-w-0 items-center justify-between gap-2 text-sm"><span className="min-w-0 truncate font-semibold text-[#1F131B]">{dish.name}</span><span className="shrink-0 rounded-full bg-[#FDF2F8] px-2 py-0.5 text-xs font-bold text-[#6B214F]">{dish.totalQty} sold</span></li>)}</ul>
                        <div className="mt-4 border-t border-[#E8DCE5] pt-3">
                          <p className="text-xs font-extrabold uppercase tracking-wide text-[#63545E]">Zero-sale active dishes</p>
                          {report.zeroSaleActiveItems.length ? <ul className="mt-2 max-h-32 space-y-1.5 overflow-y-auto">{report.zeroSaleActiveItems.map((dish, index) => <li key={`${dish.name}-${dish.category}-${index}`} className="truncate text-sm text-[#1F131B]" title={`${dish.name} · ${dish.category}`}>{dish.name}<span className="ml-1 text-xs text-[#63545E]">· {dish.category}</span></li>)}</ul> : <p className="mt-2 text-sm text-[#63545E]">All active dishes sold at least once.</p>}
                        </div>
                      </article>
                    </div>
                  </div>

                  <article className="min-w-0 overflow-hidden rounded-2xl border border-[#E8DCE5] bg-white shadow-card">
                    <div className="flex flex-wrap items-center gap-3 border-b border-[#E8DCE5] p-4">
                      <div className="min-w-0 flex-1"><h3 className="font-extrabold text-[#1F131B]">Dish Sales</h3><p className="text-xs text-[#63545E]">{sortedDishes.length} dishes · click a column heading to sort</p></div>
                      <label className="relative w-full sm:w-64"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#63545E]" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search dishes…" className="min-h-10 w-full rounded-xl border border-[#E8DCE5] bg-white pl-9 pr-3 text-sm outline-none focus:border-[#6B214F]" /></label>
                    </div>
                    <div className="hidden overflow-x-auto md:block">
                      <table className="w-full text-left text-sm">
                        <thead className="bg-[#FAF6F9] text-xs uppercase tracking-wide text-[#63545E]"><tr>
                          <th className="px-4 py-3">Dish</th><th className="px-3 py-3">Category</th>
                          {[["halfQty", "Half Qty"], ["fullQty", "Full Qty"], ["totalQty", "Total Qty"], ["grossRevenue", "Gross ₹"], ["revenueSharePct", "Share %"]].map(([key, label]) => <th key={key} className="px-3 py-3 text-right"><button onClick={() => setSortKey(key)} className="whitespace-nowrap hover:text-[#6B214F]">{label}{sort.key === key ? sort.direction === "desc" ? " ↓" : " ↑" : ""}</button></th>)}
                        </tr></thead>
                        <tbody>{sortedDishes.map((dish, index) => <tr key={`${dish.name}-${index}`} className="border-t border-[#F0E7ED] hover:bg-[#FAF6F9]/70">
                          <td className="px-4 py-3"><span className="flex min-w-0 items-center gap-2"><VegBadge veg={dish.is_veg} /><span className="truncate font-bold text-[#1F131B]">{dish.name}</span></span></td>
                          <td className="px-3 py-3 text-[#63545E]">{dish.category}</td><td className="px-3 py-3 text-right font-mono tabular-nums">{dish.halfQty}</td><td className="px-3 py-3 text-right font-mono tabular-nums">{dish.fullQty}</td><td className="px-3 py-3 text-right font-mono font-bold tabular-nums">{dish.totalQty}</td><td className="px-3 py-3 text-right font-mono font-bold tabular-nums">{money(dish.grossRevenue)}</td><td className="px-3 py-3 text-right font-mono tabular-nums">{dish.revenueSharePct}%</td>
                        </tr>)}</tbody>
                      </table>
                      {!sortedDishes.length && <p className="p-6 text-center text-sm text-[#63545E]">No dishes match your search.</p>}
                    </div>
                    <div className="divide-y divide-[#F0E7ED] md:hidden">
                      {sortedDishes.map((dish, index) => <div key={`${dish.name}-${index}`} className="min-w-0 p-4">
                        <div className="flex min-w-0 items-start justify-between gap-3"><div className="flex min-w-0 items-center gap-2"><VegBadge veg={dish.is_veg} /><div className="min-w-0"><p className="truncate font-bold text-[#1F131B]">{dish.name}</p><p className="truncate text-xs text-[#63545E]">{dish.category}</p></div></div><div className="shrink-0 text-right"><p className="font-mono font-bold text-[#1F131B] tabular-nums">{money(dish.grossRevenue)}</p><p className="text-xs text-[#63545E]">{dish.revenueSharePct}% share</p></div></div>
                        <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl bg-[#FAF6F9] p-2 text-center"><div><p className="text-[10px] font-bold uppercase text-[#63545E]">Half</p><p className="font-mono text-sm font-bold tabular-nums">{dish.halfQty}</p></div><div><p className="text-[10px] font-bold uppercase text-[#63545E]">Full</p><p className="font-mono text-sm font-bold tabular-nums">{dish.fullQty}</p></div><div><p className="text-[10px] font-bold uppercase text-[#63545E]">Total</p><p className="font-mono text-sm font-bold tabular-nums">{dish.totalQty}</p></div></div>
                      </div>)}
                      {!sortedDishes.length && <p className="p-6 text-center text-sm text-[#63545E]">No dishes match your search.</p>}
                    </div>
                  </article>
                </>
              )}
            </>
          )}
        </>
      )}
    </section>
  );
}
