"use client";

import { useEffect, useState } from "react";
import {
  Download,
  History,
  IndianRupee,
  Percent,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import { motion } from "framer-motion";

const DATE_PRESETS = [
  ["today", "Today"],
  ["yesterday", "Yesterday"],
  ["7d", "Last 7 Days"],
  ["30d", "Last 30 Days"],
  ["custom", "Custom"],
];

const ACTION_OPTIONS = [
  ["", "All Actions"],
  ["void_item", "Item Void"],
  ["cancel_round", "Round Cancelled"],
  ["apply_discount", "Discount Applied"],
  ["edit_bill", "Bill Edited"],
];

const ACTION_META = {
  void_item: {
    label: "Void Item",
    cls: "border-rose-200 bg-rose-50 text-rose-700",
  },
  cancel_round: {
    label: "Cancel Round",
    cls: "border-rose-200 bg-rose-50 text-rose-700",
  },
  apply_discount: {
    label: "Discount",
    cls: "border-[#D4E4B8] bg-[#F2F7E8] text-[#4D7C0F]",
  },
  edit_bill: {
    label: "Edit Bill",
    cls: "border-[#E8DCE5] bg-[#FDF2F8] text-[#6B214F]",
  },
};

const money = (value) => {
  if (value === null || value === undefined) return "—";
  return `₹${Number(value).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
};

function actionBadge(action) {
  const meta = ACTION_META[action] || {
    label: String(action || "Event").replace(/_/g, " "),
    cls: "border-[#E8DCE5] bg-[#FAF6F9] text-[#63545E]",
  };
  return (
    <span
      className={`inline-flex whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-extrabold ${meta.cls}`}
    >
      {meta.label}
    </span>
  );
}

function LoadingSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading audit log">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-24 animate-pulse rounded-2xl border border-[#E8DCE5] bg-white p-4">
            <div className="skeleton h-3 w-24 rounded-full" />
            <div className="skeleton mt-4 h-7 w-28 rounded-full" />
          </div>
        ))}
      </div>
      <div className="h-64 animate-pulse rounded-2xl border border-[#E8DCE5] bg-white p-5" />
    </div>
  );
}

export default function AuditLogView({ restaurantSlug }) {
  const [preset, setPreset] = useState("7d");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [action, setAction] = useState("");
  const [userId, setUserId] = useState("");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [csvBusy, setCsvBusy] = useState(false);

  const customInvalid = preset === "custom" && (!from || !to || from > to);

  useEffect(() => {
    if (!restaurantSlug) return undefined;
    if (customInvalid) {
      setLoading(false);
      setData(null);
      setError("");
      return undefined;
    }

    const controller = new AbortController();
    const params = new URLSearchParams({ preset });
    if (preset === "custom") {
      params.set("from", from);
      params.set("to", to);
    }
    if (action) params.set("action", action);
    if (userId) params.set("userId", userId);

    setLoading(true);
    setError("");
    fetch(`/api/admin/${encodeURIComponent(restaurantSlug)}/audit?${params}`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        if (response.status === 401) {
          window.location.assign("/login");
          return null;
        }
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "Could not load audit logs.");
        return body;
      })
      .then((body) => {
        if (!controller.signal.aborted && body) setData(body);
      })
      .catch((requestError) => {
        if (!controller.signal.aborted) setError(requestError.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [restaurantSlug, preset, from, to, action, userId, customInvalid]);

  const exportCsv = async () => {
    if (!restaurantSlug || customInvalid) return;
    setCsvBusy(true);
    setError("");
    try {
      const params = new URLSearchParams({ preset, format: "csv" });
      if (preset === "custom") {
        params.set("from", from);
        params.set("to", to);
      }
      if (action) params.set("action", action);
      if (userId) params.set("userId", userId);

      const response = await fetch(
        `/api/admin/${encodeURIComponent(restaurantSlug)}/audit?${params}`,
        { cache: "no-store" },
      );
      if (response.status === 401) {
        window.location.assign("/login");
        return;
      }
      if (!response.ok) {
        const body = await response.json();
        throw new Error(body.error || "Could not export audit CSV.");
      }

      const blob = await response.blob();
      const disposition = response.headers.get("Content-Disposition") || "";
      const filename = disposition.match(/filename="([^"]+)"/)?.[1] || "audit-log.csv";
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch (requestError) {
      setError(requestError.message || "Could not export audit CSV.");
    } finally {
      setCsvBusy(false);
    }
  };

  const summary = data?.summary;
  const events = data?.events || [];
  const staff = data?.staff || [];

  const kpis = [
    {
      label: "Total Voids",
      value: summary ? String(summary.voidCount) : "—",
      icon: Trash2,
      tone: "bg-rose-50 text-rose-700",
    },
    {
      label: "Void Value ₹",
      value: summary ? money(summary.totalVoidAmount) : "—",
      icon: IndianRupee,
      tone: "bg-[#FDF2F8] text-[#6B214F]",
    },
    {
      label: "Discount Edits",
      value: summary ? String(summary.discountCount) : "—",
      icon: Percent,
      tone: "bg-[#F2F7E8] text-[#4D7C0F]",
    },
    {
      label: "Logged Events",
      value: summary ? String(summary.totalEvents) : "—",
      icon: History,
      tone: "bg-[#FDF2F8] text-[#6B214F]",
    },
  ];

  return (
    <section className="min-w-0 space-y-4 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-black text-[#1F131B]">
            <ShieldAlert size={22} className="text-[#6B214F]" />
            Audit Log
          </h2>
          <p className="mt-1 text-sm text-[#63545E]">
            Immutable trail of voids, cancellations, and manual discounts (India Standard Time).
          </p>
        </div>
        <button
          type="button"
          onClick={exportCsv}
          disabled={loading || csvBusy || customInvalid}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#6B214F] px-4 py-2.5 text-sm font-extrabold text-white transition hover:bg-[#50163B] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Download size={16} />
          {csvBusy ? "Exporting…" : "Export Audit CSV"}
        </button>
      </div>

      <div className="rounded-2xl border border-[#E8DCE5] bg-white p-3 shadow-card sm:p-4">
        <div className="flex flex-wrap items-center gap-2">
          {DATE_PRESETS.map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setPreset(key)}
              aria-pressed={preset === key}
              className={`min-h-[40px] rounded-xl px-3.5 py-2 text-sm font-bold transition ${
                preset === key
                  ? "bg-[#6B214F] text-white"
                  : "border border-[#E8DCE5] bg-white text-[#63545E] hover:bg-[#FDF2F8]"
              }`}
            >
              {label}
            </button>
          ))}
          {preset === "custom" && (
            <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
              <label className="text-xs font-bold text-[#63545E]">
                From
                <input
                  type="date"
                  value={from}
                  max={to || undefined}
                  onChange={(event) => setFrom(event.target.value)}
                  className="ml-1.5 min-h-[40px] rounded-xl border border-[#E8DCE5] px-2.5 text-sm text-[#1F131B]"
                />
              </label>
              <label className="text-xs font-bold text-[#63545E]">
                To
                <input
                  type="date"
                  value={to}
                  min={from || undefined}
                  onChange={(event) => setTo(event.target.value)}
                  className="ml-1.5 min-h-[40px] rounded-xl border border-[#E8DCE5] px-2.5 text-sm text-[#1F131B]"
                />
              </label>
            </div>
          )}

          <div className="ml-auto flex w-full flex-wrap gap-2 sm:w-auto">
            <select
              aria-label="Filter by action"
              value={action}
              onChange={(event) => setAction(event.target.value)}
              className="min-h-[40px] flex-1 rounded-xl border border-[#E8DCE5] bg-white px-3 text-sm font-semibold text-[#1F131B] sm:flex-none"
            >
              {ACTION_OPTIONS.map(([value, label]) => (
                <option key={label} value={value}>{label}</option>
              ))}
            </select>
            <select
              aria-label="Filter by staff"
              value={userId}
              onChange={(event) => setUserId(event.target.value)}
              className="min-h-[40px] flex-1 rounded-xl border border-[#E8DCE5] bg-white px-3 text-sm font-semibold text-[#1F131B] sm:flex-none"
            >
              <option value="">All Staff</option>
              {staff.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.fullName} ({member.role})
                </option>
              ))}
            </select>
          </div>
        </div>
        {data?.range && (
          <p className="mt-3 text-xs font-medium text-[#63545E]">
            Showing {data.range.from === data.range.to ? data.range.from : `${data.range.from} – ${data.range.to}`} · India Standard Time · Discount total {money(summary?.totalDiscountDelta || 0)}
          </p>
        )}
      </div>

      {error && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
          {error}
        </p>
      )}

      {loading ? (
        <LoadingSkeleton />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {kpis.map(({ label, value, icon: Icon, tone }, index) => (
              <motion.article
                key={label}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.04 }}
                className="min-w-0 rounded-2xl border border-[#E8DCE5] bg-white p-4 shadow-card"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold uppercase tracking-wide text-[#63545E]">{label}</p>
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${tone}`}>
                    <Icon size={17} />
                  </span>
                </div>
                <p className="mt-2 truncate font-mono text-2xl font-black text-[#1F131B] tabular-nums">
                  {value}
                </p>
              </motion.article>
            ))}
          </div>

          <article className="min-w-0 overflow-hidden rounded-2xl border border-[#E8DCE5] bg-white shadow-card">
            {events.length === 0 ? (
              <div className="px-5 py-14 text-center">
                <History size={28} className="mx-auto text-[#6B214F]" />
                <h3 className="mt-3 font-extrabold text-[#1F131B]">No audit events recorded</h3>
                <p className="mt-1 text-sm text-[#63545E]">
                  Item voids and manual discounts applied in this range will appear here automatically.
                </p>
              </div>
            ) : (
              <>
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full min-w-[820px] text-left text-sm">
                    <thead className="border-b border-[#E8DCE5] bg-[#FAF6F9] text-xs uppercase tracking-wide text-[#63545E]">
                      <tr>
                        <th className="px-4 py-3">IST Time</th>
                        <th className="px-3 py-3">Staff</th>
                        <th className="px-3 py-3">Action</th>
                        <th className="px-3 py-3">Target</th>
                        <th className="px-3 py-3 text-right">Before → After ₹</th>
                        <th className="px-4 py-3">Reason</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F0E7ED]">
                      {events.map((event) => (
                        <tr key={event.id} className="hover:bg-[#FAF6F9]/70">
                          <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-[#1F131B] tabular-nums">
                            {event.createdAtIst}
                          </td>
                          <td className="px-3 py-3">
                            <p className="font-bold text-[#1F131B]">{event.userName}</p>
                            {event.userEmail && (
                              <p className="text-xs text-[#63545E]">{event.userEmail}</p>
                            )}
                          </td>
                          <td className="px-3 py-3">{actionBadge(event.action)}</td>
                          <td className="px-3 py-3">
                            <p className="font-mono text-xs font-semibold text-[#1F131B]">
                              {event.entityType}
                            </p>
                            <p className="font-mono text-[11px] text-[#63545E]">
                              {event.entityId.slice(0, 8)}
                            </p>
                          </td>
                          <td className="whitespace-nowrap px-3 py-3 text-right font-mono text-xs font-bold tabular-nums">
                            <span className="text-[#63545E]">{money(event.amountBefore)}</span>
                            <span className="mx-1 text-[#6B214F]">→</span>
                            <span className="text-[#1F131B]">{money(event.amountAfter)}</span>
                            {event.delta !== null && event.delta > 0 && (
                              <span className="block text-[11px] text-rose-700">
                                −{money(event.delta)}
                              </span>
                            )}
                          </td>
                          <td className="max-w-xs break-words px-4 py-3 text-sm text-[#1F131B]">
                            {event.reason}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="divide-y divide-[#F0E7ED] md:hidden">
                  {events.map((event) => (
                    <div key={event.id} className="space-y-2 p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-bold text-[#1F131B]">{event.userName}</p>
                          <p className="font-mono text-[11px] text-[#63545E] tabular-nums">
                            {event.createdAtIst}
                          </p>
                        </div>
                        {actionBadge(event.action)}
                      </div>
                      <p className="rounded-xl bg-[#FAF6F9] px-3 py-2 text-xs text-[#1F131B]">
                        {event.reason}
                      </p>
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-mono text-[#63545E]">
                          {event.entityType} · {event.entityId.slice(0, 8)}
                        </span>
                        <span className="font-mono font-bold tabular-nums">
                          {money(event.amountBefore)} → {money(event.amountAfter)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </article>
        </>
      )}
    </section>
  );
}
