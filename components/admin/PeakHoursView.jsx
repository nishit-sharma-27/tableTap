"use client";

import { useEffect, useMemo, useState } from "react";
import {
  BarChart3,
  CalendarDays,
  ChefHat,
  Clock3,
  ReceiptText,
  Timer,
  Utensils,
} from "lucide-react";
import { motion } from "framer-motion";

const PRESETS = [
  ["today", "Today"],
  ["7d", "Last 7 Days"],
  ["30d", "Last 30 Days"],
  ["custom", "Custom"],
];

const money = (value) => `₹${Number(value || 0).toLocaleString("en-IN", {
  minimumFractionDigits: 0,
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

function formatHour(hour) {
  const format = new Intl.DateTimeFormat("en-IN", {
    timeZone: "UTC",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
  const start = new Date(Date.UTC(2020, 0, 1, hour));
  const end = new Date(Date.UTC(2020, 0, 1, hour + 1));
  return `${format.format(start)} – ${format.format(end)}`;
}

function minutes(value) {
  return `${Number(value || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })} min`;
}

function Skeleton() {
  return (
    <div className="space-y-4" aria-label="Loading peak-hours report" aria-busy="true">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="h-28 rounded-2xl border border-[#E8DCE5] bg-white p-4">
            <div className="skeleton h-3 w-24 rounded-full" />
            <div className="skeleton mt-5 h-7 w-32 rounded-full" />
          </div>
        ))}
      </div>
      <div className="h-80 rounded-2xl border border-[#E8DCE5] bg-white p-5">
        <div className="skeleton h-4 w-40 rounded-full" />
        <div className="skeleton mt-6 h-56 rounded-xl" />
      </div>
    </div>
  );
}

function MetricCard({ label, value, icon: Icon, tone, note, pill, tooltip, index }) {
  return (
    <motion.article
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.04 }}
      className="min-w-0 rounded-2xl border border-[#E8DCE5] bg-white p-4 shadow-card"
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-bold uppercase tracking-wide text-[#63545E]">{label}</p>
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${tone}`}>
          <Icon size={18} />
        </span>
      </div>
      <p className="mt-3 flex min-w-0 items-center gap-2 font-extrabold text-[#1F131B]">
        <span className="min-w-0 truncate text-2xl tabular-nums" title={String(value)}>{value}</span>
        {pill}
      </p>
      {note && <p className="mt-1 text-xs text-[#63545E]" title={tooltip}>{note}</p>}
    </motion.article>
  );
}

function RushChart({ hourly, peakHour }) {
  const [metric, setMetric] = useState("rounds");
  const [hoverHour, setHoverHour] = useState(null);
  const [selectedHour, setSelectedHour] = useState(null);
  const activeHour = hoverHour ?? selectedHour ?? peakHour?.hour ?? 12;
  const activeBucket = hourly[activeHour] || hourly[0];
  const values = hourly.map((bucket) => metric === "rounds" ? bucket.roundCount : bucket.revenue);
  const maxValue = Math.max(1, ...values);
  const plot = { left: 44, top: 28, width: 912, height: 164 };
  const baseline = plot.top + plot.height;
  const columnWidth = plot.width / 24;
  const barWidth = 19;
  const ticks = [0, maxValue / 2, maxValue];

  return (
    <article className="min-w-0 rounded-2xl border border-[#E8DCE5] bg-white p-4 shadow-card sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-extrabold text-[#1F131B]">24-Hour Rush</h3>
          <p className="mt-1 text-xs text-[#63545E]">Hourly activity shown in India Standard Time.</p>
        </div>
        <div className="inline-flex shrink-0 rounded-xl border border-[#E8DCE5] bg-[#FAF6F9] p-1">
          {[["rounds", "Orders (Rounds)"], ["revenue", "Revenue (₹)"]].map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setMetric(key)}
              aria-pressed={metric === key}
              className={`min-h-9 rounded-lg px-3 text-xs font-extrabold transition ${metric === key ? "bg-white text-[#6B214F] shadow-sm" : "text-[#63545E]"}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4 rounded-xl border border-[#F0E7ED] bg-[#FFFCFE] px-3 py-2 text-sm" role="status" aria-live="polite">
        <p className="font-extrabold text-[#1F131B]">{activeBucket?.label || "No hourly activity"}</p>
        <p className="mt-0.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#63545E]">
          <span>{activeBucket?.roundCount || 0} rounds</span>
          <span>{activeBucket?.itemCount || 0} items</span>
          <span>{activeBucket?.billCount || 0} bills</span>
          <span>{money(activeBucket?.revenue || 0)}</span>
        </p>
      </div>

      <div className="mt-3 overflow-x-auto overscroll-x-contain">
        <svg
          viewBox="0 0 1000 250"
          role="group"
          aria-label={`24-hour chart for ${metric === "rounds" ? "order rounds" : "revenue"}`}
          className="h-[250px] w-[1000px] min-w-[1000px]"
        >
          <rect x={plot.left + 11 * columnWidth} y={plot.top} width={5 * columnWidth} height={plot.height} fill="#FDF2F8" />
          <rect x={plot.left + 16 * columnWidth} y={plot.top} width={8 * columnWidth} height={plot.height} fill="#F2F7E8" />
          <text x={plot.left + 13.5 * columnWidth} y="18" textAnchor="middle" className="fill-[#6B214F] text-[10px] font-bold">Lunch</text>
          <text x={plot.left + 20 * columnWidth} y="18" textAnchor="middle" className="fill-[#4D7C0F] text-[10px] font-bold">Dinner</text>

          {ticks.map((tick, index) => {
            const y = baseline - (index / 2) * plot.height;
            return (
              <g key={`tick-${index}`}>
                <line x1={plot.left} x2={plot.left + plot.width} y1={y} y2={y} stroke="#E8DCE5" strokeDasharray={index === 0 ? undefined : "3 5"} />
                <text x={plot.left - 7} y={y + 4} textAnchor="end" className="fill-[#8A7B85] text-[10px]">
                  {metric === "rounds" ? Math.round(tick) : money(tick)}
                </text>
              </g>
            );
          })}

          {hourly.map((bucket, index) => {
            const value = values[index];
            const height = (value / maxValue) * (plot.height - 4);
            const x = plot.left + index * columnWidth + (columnWidth - barWidth) / 2;
            const y = baseline - height;
            const isActive = activeHour === index;
            const barColor = metric === "rounds" ? "#6B214F" : "#4D7C0F";
            return (
              <g
                key={bucket.hour}
                role="button"
                tabIndex="0"
                aria-label={`${bucket.label}: ${bucket.roundCount} rounds, ${bucket.itemCount} items, ${bucket.billCount} bills, ${money(bucket.revenue)}`}
                onMouseEnter={() => setHoverHour(index)}
                onMouseLeave={() => setHoverHour(null)}
                onFocus={() => setHoverHour(index)}
                onBlur={() => setHoverHour(null)}
                onClick={() => setSelectedHour(index)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    setSelectedHour(index);
                  }
                }}
                className="cursor-pointer outline-none"
              >
                <title>{`${bucket.label}: ${bucket.roundCount} rounds, ${bucket.itemCount} items, ${bucket.billCount} bills, ${money(bucket.revenue)}`}</title>
                <rect x={plot.left + index * columnWidth} y={plot.top} width={columnWidth} height={plot.height} fill="transparent" />
                <motion.rect
                  initial={false}
                  animate={{ y, height }}
                  transition={{ duration: 0.3, ease: "easeOut" }}
                  x={x}
                  width={barWidth}
                  rx="5"
                  fill={barColor}
                  opacity={isActive ? 1 : 0.78}
                  stroke={isActive ? "#1F131B" : "none"}
                  strokeWidth="1.5"
                />
                {index % 2 === 0 && (
                  <text x={plot.left + index * columnWidth + columnWidth / 2} y="220" textAnchor="middle" className="fill-[#63545E] text-[10px]">
                    {formatHour(index).split(" – ")[0].replace(":00", "")}
                  </text>
                )}
              </g>
            );
          })}
          <text x={plot.left + plot.width} y="238" textAnchor="end" className="fill-[#8A7B85] text-[10px]">IST</text>
        </svg>
      </div>
    </article>
  );
}

function ShareBar({ label, value, color }) {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-3 text-xs">
        <span className="font-semibold text-[#63545E]">{label}</span>
        <span className="font-bold tabular-nums text-[#1F131B]">{Number(value || 0).toFixed(1)}%</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-[#F3EAF0]">
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${Math.min(100, Number(value || 0))}%` }}
          transition={{ duration: 0.45 }}
          className={`h-full rounded-full ${color}`}
        />
      </div>
    </div>
  );
}

function ShiftColumn({ title, data, tone }) {
  return (
    <div className="min-w-0 rounded-xl border border-[#F0E7ED] bg-[#FFFCFE] p-3.5">
      <div className="flex items-center justify-between gap-2">
        <h4 className="font-extrabold text-[#1F131B]">{title}</h4>
        <span className="text-xs font-semibold text-[#63545E]">{data.roundCount} rounds</span>
      </div>
      <p className="mt-2 text-xl font-black tabular-nums text-[#1F131B]">{money(data.revenue)}</p>
      <p className="mt-0.5 text-xs text-[#63545E]">{data.billCount} bills · avg ticket {money(data.avgTicket)}</p>
      <div className="mt-4 space-y-3">
        <ShareBar label="Revenue share" value={data.revenueSharePct} color={tone} />
        <ShareBar label="Round share" value={data.roundSharePct} color="bg-[#B89AAE]" />
      </div>
    </div>
  );
}

function ShiftComparison({ shifts }) {
  const lunch = shifts.lunch;
  const dinner = shifts.dinner;
  const other = shifts.other;
  return (
    <article className="min-w-0 rounded-2xl border border-[#E8DCE5] bg-white p-4 shadow-card sm:p-5">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FDF2F8] text-[#6B214F]">
          <ReceiptText size={19} />
        </span>
        <div>
          <h3 className="font-extrabold text-[#1F131B]">Lunch vs Dinner</h3>
          <p className="mt-1 text-xs text-[#63545E]">Shares use all rounds and paid revenue in the selected range.</p>
        </div>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <ShiftColumn title="Lunch · 11 AM–3:59 PM" data={lunch} tone="bg-[#6B214F]" />
        <ShiftColumn title="Dinner · 4 PM–11:59 PM" data={dinner} tone="bg-[#84A94D]" />
      </div>
      <p className="mt-3 text-xs text-[#63545E]">
        Other / Breakfast · 12 AM–10:59 AM: {other.roundCount} rounds · {other.billCount} bills · {money(other.revenue)}
      </p>
    </article>
  );
}

function KitchenDistribution({ prep }) {
  const colors = {
    under10: "bg-[#4D7C0F]",
    "10to15": "bg-[#D97706]",
    over15: "bg-[#E11D48]",
  };
  return (
    <article className="min-w-0 rounded-2xl border border-[#E8DCE5] bg-white p-4 shadow-card sm:p-5">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F2F7E8] text-[#4D7C0F]">
          <ChefHat size={20} />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="font-extrabold text-[#1F131B]">Kitchen Speed Distribution</h3>
          <p className="mt-1 text-xs text-[#63545E]" title={`Duration measured from ${prep.timingSource}.`}>
            {prep.isEstimated ? "Est. Prep Time" : "Prep Time"} · {prep.sampleCount} completed tickets
          </p>
        </div>
      </div>
      {prep.sampleCount <= 10 && (
        <p className="mt-3 rounded-lg bg-[#FFFBEB] px-3 py-2 text-xs font-semibold text-[#92400E]">
          Small sample: based on {prep.sampleCount} completed {prep.sampleCount === 1 ? "ticket" : "tickets"}.
        </p>
      )}
      <div className="mt-4 space-y-4">
        {prep.distribution.map((bucket) => (
          <div key={bucket.key}>
            <div className="mb-1.5 flex items-center justify-between gap-3 text-xs">
              <span className="font-semibold text-[#63545E]">{bucket.label}</span>
              <span className="font-bold tabular-nums text-[#1F131B]">{bucket.count} · {bucket.sharePct.toFixed(1)}%</span>
            </div>
            <div className="h-2.5 overflow-hidden rounded-full bg-[#F3EAF0]">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${Math.min(100, bucket.sharePct)}%` }}
                transition={{ duration: 0.45 }}
                className={`h-full rounded-full ${colors[bucket.key]}`}
              />
            </div>
          </div>
        ))}
      </div>
      <p className="mt-4 text-xs text-[#63545E]">
        {prep.excludedOutliers} outliers excluded
        {prep.excludedMissing ? ` · ${prep.excludedMissing} missing start timestamps` : ""}
      </p>
    </article>
  );
}

export default function PeakHoursView({ restaurantSlug }) {
  const [preset, setPreset] = useState("7d");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!restaurantSlug) return undefined;
    if (preset === "custom" && (!from || !to || from > to)) {
      setLoading(false);
      setReport(null);
      setError("");
      return undefined;
    }

    const controller = new AbortController();
    const params = new URLSearchParams({ preset });
    if (preset === "custom") {
      params.set("from", from);
      params.set("to", to);
    }

    setLoading(true);
    setError("");
    fetch(`/api/admin/${encodeURIComponent(restaurantSlug)}/reports/peak-hours?${params}`, {
      cache: "no-store",
      signal: controller.signal,
    }).then(async (response) => {
      if (response.status === 401) {
        window.location.assign("/login");
        return null;
      }
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Could not load peak-hours report.");
      return body;
    }).then((body) => {
      if (!controller.signal.aborted && body) setReport(body);
    }).catch((requestError) => {
      if (!controller.signal.aborted) setError(requestError.message);
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });

    return () => controller.abort();
  }, [restaurantSlug, preset, from, to]);

  const dateIsValid = useMemo(() => preset !== "custom" || (
    /^\d{4}-\d{2}-\d{2}$/.test(from)
    && /^\d{4}-\d{2}-\d{2}$/.test(to)
    && from <= to
  ), [preset, from, to]);

  const choosePreset = (value) => {
    if (value === "custom" && (!from || !to)) {
      const today = todayInIndia();
      setFrom(today);
      setTo(today);
    }
    setPreset(value);
  };

  const prep = report?.prep;
  const slowPct = prep?.over15MinPct || 0;
  const slowTone = slowPct >= 30
    ? "bg-rose-100 text-rose-700"
    : slowPct >= 15
      ? "bg-amber-100 text-amber-800"
      : "bg-[#F2F7E8] text-[#4D7C0F]";
  const cards = [
    {
      label: "Peak Rush Hour",
      value: report?.peakHour?.label || "—",
      icon: BarChart3,
      tone: "bg-[#FDF2F8] text-[#6B214F]",
      note: report?.peakHour ? `${report.peakHour.roundCount} rounds · ${money(report.peakHour.revenue)}` : "No rounds in this range",
    },
    {
      label: "Avg Dining Duration",
      value: report?.dining.sampleCount ? minutes(report.dining.avgDiningMins) : "—",
      icon: Clock3,
      tone: "bg-[#F2F7E8] text-[#4D7C0F]",
      note: report ? `${report.dining.sampleCount} closed/paid sessions` : "",
    },
    {
      label: "Avg Kitchen Prep Time",
      value: prep?.sampleCount ? minutes(prep.avgPrepMins) : "—",
      icon: ChefHat,
      tone: "bg-[#FDF2F8] text-[#6B214F]",
      note: prep ? `Median ${minutes(prep.medianPrepMins)} · ${prep.sampleCount} tickets` : "",
      tooltip: prep?.isEstimated ? "Est. Prep Time: derived from available round timestamps." : `Prep Time measured from ${prep?.timingSource || "accepted_at to ready_at"}.`,
      pill: prep?.isEstimated ? (
        <span title="Est. Prep Time: derived from available round timestamps." className="shrink-0 rounded-full bg-amber-100 px-2 py-1 text-[10px] font-extrabold uppercase tracking-wide text-amber-800">Est.</span>
      ) : null,
    },
    {
      label: "Slow Tickets (>15 min)",
      value: prep?.sampleCount ? `${slowPct.toFixed(1)}%` : "—",
      icon: Timer,
      tone: "bg-[#FFFBEB] text-[#B45309]",
      note: prep?.sampleCount ? (
        <span className={`inline-flex rounded-full px-2 py-1 font-bold ${slowTone}`}>
          {slowPct >= 30 ? "High" : slowPct >= 15 ? "Elevated" : "On track"}
        </span>
      ) : "No completed ticket samples",
    },
  ];

  return (
    <section className="min-w-0 space-y-4 pb-8">
      <div className="rounded-2xl border border-[#E8DCE5] bg-white p-3 shadow-card sm:p-4">
        <div className="flex flex-wrap items-center gap-2">
          {PRESETS.map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => choosePreset(key)}
              aria-pressed={preset === key}
              className={`min-h-10 rounded-xl px-3 py-2 text-sm font-bold transition ${preset === key ? "bg-[#6B214F] text-white" : "border border-[#E8DCE5] bg-white text-[#63545E] hover:bg-[#FDF2F8]"}`}
            >
              {label}
            </button>
          ))}
          {preset === "custom" && (
            <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
              <label className="text-xs font-bold text-[#63545E]">
                From
                <input
                  aria-label="From date"
                  type="date"
                  value={from}
                  max={to || undefined}
                  onChange={(event) => setFrom(event.target.value)}
                  className="ml-1 min-h-10 rounded-lg border border-[#E8DCE5] px-2 text-sm text-[#1F131B]"
                />
              </label>
              <label className="text-xs font-bold text-[#63545E]">
                To
                <input
                  aria-label="To date"
                  type="date"
                  value={to}
                  min={from || undefined}
                  onChange={(event) => setTo(event.target.value)}
                  className="ml-1 min-h-10 rounded-lg border border-[#E8DCE5] px-2 text-sm text-[#1F131B]"
                />
              </label>
            </div>
          )}
          {report?.range && (
            <p className="ml-auto flex items-center gap-1.5 text-xs font-medium text-[#63545E]">
              <CalendarDays size={14} />
              {report.range.from === report.range.to ? report.range.from : `${report.range.from} – ${report.range.to}`} · IST
            </p>
          )}
        </div>
      </div>

      {!dateIsValid && <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-800">Choose a valid custom date range.</p>}
      {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">{error}</p>}
      {loading ? <Skeleton /> : report && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {cards.map((card, index) => (
              <MetricCard key={card.label} {...card} index={index} />
            ))}
          </div>

          {report.busiestDay && (
            <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#D4E4B8] bg-[#F2F7E8] p-4 text-sm">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-[#4D7C0F]"><CalendarDays size={18} /></span>
              <div>
                <p className="font-extrabold text-[#1F131B]">Busiest day: {report.busiestDay.roundCount ? report.busiestDay.day : "No activity"}</p>
                <p className="text-xs text-[#63545E]">{report.busiestDay.roundCount} rounds · {money(report.busiestDay.revenue)} paid revenue</p>
              </div>
            </div>
          )}

          <RushChart hourly={report.hourly} peakHour={report.peakHour} />

          <div className="grid min-w-0 gap-4 lg:grid-cols-2">
            <ShiftComparison shifts={report.shifts} />
            <KitchenDistribution prep={report.prep} />
          </div>

          <p className="flex items-start gap-2 px-1 text-xs text-[#63545E]">
            <Utensils size={14} className="mt-0.5 shrink-0" />
            Prep duration uses accepted_at → ready_at for ready/served rounds. Dining duration uses started_at → closed_at or paid_at; sessions under 1 minute or over 6 hours are excluded.
          </p>
        </>
      )}
    </section>
  );
}
