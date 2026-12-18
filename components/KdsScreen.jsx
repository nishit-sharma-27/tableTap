"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { ChefHat, Moon, Sun, Volume2, VolumeX, ChevronDown, ChevronUp, Check, Flame, Clock, Utensils, BellRing, AlertTriangle, CheckCheck, Layers, LogOut, RefreshCw } from "lucide-react";
import useLiveSync from "../hooks/useLiveSync";

const fmt = (s) => String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0");
const VegMark = ({ veg }) => (
  <span className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[4px] border-2 ${veg ? "border-green-600" : "border-red-600"}`}>
    <span className={`h-3 w-3 rounded-full ${veg ? "bg-green-600" : "bg-red-600"}`} />
  </span>
);
const TABS = [["all", "All Active"], ["new", "New"], ["preparing", "Preparing"], ["ready", "Ready"]];

function App() {
  const [tickets, setTickets] = useState([]);
  const [summary, setSummary] = useState([]);
  const [restaurantName, setRestaurantName] = useState("Kitchen Display");
  const [restaurantSlug, setRestaurantSlug] = useState("");
  const [now, setNow] = useState(Date.now());
  const [dk, setDk] = useState(false);
  const [sound, setSound] = useState(true);
  const [tab, setTab] = useState("all");
  const [open, setOpen] = useState(true);
  const [served, setServed] = useState(0);
  const [toast, setToast] = useState(null);
  const [error, setError] = useState("");
  const ctxRef = useRef(null), tt = useRef(null);

  useEffect(() => { const i = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(i); }, []);
  useEffect(() => { document.body.style.background = dk ? "#1C1917" : "#FAFAF9"; }, [dk]);
  useEffect(() => {
    let active = true;
    fetch("/api/auth/me", { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Could not load the signed-in account.");
        if (active) {
          setRestaurantSlug(data.restaurant?.slug || "");
          setRestaurantName(data.restaurant?.name || "Kitchen Display");
        }
      })
      .catch((authError) => {
        if (!active) return;
        if (authError.message === "Authentication required.") window.location.assign("/login");
        else setError(authError.message);
      });
    return () => { active = false; };
  }, []);

  const receiveData = useCallback((data) => {
    setRestaurantName(data.restaurant?.name || "Kitchen Display");
    setTickets((data.rounds || []).map((round) => ({
      id: round.id,
      table: round.tables?.table_number || "?",
      round: round.round_number,
      oid: round.id.slice(0, 8).toUpperCase(),
      status: round.status,
      createdAt: new Date(round.created_at).getTime(),
      readyAt: round.ready_at ? new Date(round.ready_at).getTime() : null,
      items: round.order_items.map((item) => ({
        id: item.id,
        q: item.quantity,
        n: item.item_name,
        veg: item.is_veg,
        portion: item.portion === "half" ? "Half" : item.portion === "full" ? "Full" : null,
        done: item.is_plated,
      })),
      note: round.kitchen_notes || "",
    })));
    setSummary(data.allDaySummary || []);
    setError("");
  }, []);

  const refreshTickets = useLiveSync(
    restaurantSlug ? `/api/kds/${encodeURIComponent(restaurantSlug)}` : null,
    receiveData,
    (syncError) => setError(syncError.message),
    { intervalMs: 4000 },
  );
  const logout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      window.location.assign("/login");
    }
  };

  const audio = () => {
    try {
      if (!ctxRef.current) ctxRef.current = new (window.AudioContext || window.webkitAudioContext)();
      if (ctxRef.current.state === "suspended") ctxRef.current.resume();
      return ctxRef.current;
    } catch (e) { return null; }
  };
  const chime = () => {
    const c = audio(); if (!c) return;
    [[659.25, 0], [880, 0.18]].forEach(([f, d]) => {
      const o = c.createOscillator(), g = c.createGain(), s = c.currentTime + d;
      o.type = "sine"; o.frequency.value = f; o.connect(g); g.connect(c.destination);
      g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(0.28, s + 0.02); g.gain.exponentialRampToValueAtTime(0.001, s + 0.7);
      o.start(s); o.stop(s + 0.75);
    });
  };
  const toggleSound = () => { const n = !sound; setSound(n); if (n) { audio(); chime(); } };

  const advance = async (ticket) => {
    const status = ticket.status === "new" ? "preparing" : ticket.status === "preparing" ? "ready" : "served";
    try {
      const response = await fetch(`/api/kds/rounds/${encodeURIComponent(ticket.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error || "Could not update ticket.");
        return;
      }
      if (status === "served") {
        setTickets((current) => current.filter((entry) => entry.id !== ticket.id));
        setServed((count) => count + 1);
        clearTimeout(tt.current);
        setToast(ticket);
        tt.current = setTimeout(() => setToast(null), 6000);
      } else {
        setTickets((current) => current.map((entry) => entry.id === ticket.id
          ? { ...entry, status, readyAt: status === "ready" ? Date.now() : entry.readyAt }
          : entry));
      }
    } catch (requestError) {
      setError(requestError.message || "Could not reach the kitchen service.");
    }
  };
  const tick = async (ticketId, item) => {
    try {
      const response = await fetch(`/api/kds/items/${encodeURIComponent(item.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_plated: !item.done }),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error || "Could not update dish plating.");
        return;
      }
      setTickets((current) => current.map((ticket) => ticket.id === ticketId
        ? { ...ticket, items: ticket.items.map((entry) => entry.id === item.id ? { ...entry, done: !item.done } : entry) }
        : ticket));
    } catch (requestError) {
      setError(requestError.message || "Could not reach the kitchen service.");
    }
  };

  const el = (t) => Math.max(0, Math.floor(((t.readyAt || now) - t.createdAt) / 1000));
  const cnt = (s) => tickets.filter((t) => t.status === s).length;
  const avg = tickets.length ? Math.round(tickets.reduce((a, t) => a + el(t), 0) / tickets.length) : 0;
  const shown = tickets.filter((t) => tab === "all" || t.status === tab).sort((a, b) => a.createdAt - b.createdAt);
  const C = dk
    ? { page: "text-stone-50", card: "bg-[#292524] border-stone-700", sub: "text-stone-400", panel: "bg-[#292524] border-stone-700", pill: "bg-[#292524] border-stone-700", tab: "bg-[#292524] text-stone-300 border-stone-700", note: "bg-amber-400/15 border-amber-400 text-amber-200", row: "hover:bg-stone-700/50", head: "bg-[#1C1917]/95 border-stone-700", ok: "bg-stone-700 text-stone-50" }
    : { page: "text-[#1C1917]", card: "bg-white border-stone-200", sub: "text-stone-500", panel: "bg-white border-stone-200", pill: "bg-white border-stone-200", tab: "bg-white text-stone-600 border-stone-200", note: "bg-amber-50 border-amber-500 text-amber-900", row: "hover:bg-stone-100", head: "bg-[#FAFAF9]/95 border-stone-200", ok: "bg-stone-100 text-[#1C1917]" };

  const Pill = ({ icon, label, val, color }) => (
    <div className={`flex items-center gap-3 rounded-2xl border px-4 py-2 ${C.pill}`}>
      <span className={color}>{icon}</span>
      <div><p className={`text-[11px] font-bold uppercase tracking-wider ${C.sub}`}>{label}</p><p className="text-2xl font-black leading-none tabular-nums">{val}</p></div>
    </div>
  );

  return (
    <div className={`min-h-screen ${C.page}`}>
      <header className={`sticky top-0 z-30 backdrop-blur border-b px-4 py-3 space-y-3 ${C.head}`}>
        <div className="flex flex-wrap items-center gap-3">
          <span className="flex items-center gap-2 bg-[#EA580C] text-white font-black rounded-xl px-3.5 py-2 text-lg"><ChefHat size={22} /> TableTap KDS</span>
          <div><p className="text-xl font-black leading-tight">{restaurantName}</p>
            <p className="flex items-center gap-2 text-sm font-semibold text-emerald-600"><span className="relative flex h-3 w-3"><span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-500 opacity-75" /><span className="relative inline-flex h-3 w-3 rounded-full bg-emerald-600" /></span>Live • Auto-refreshing</p></div>
          <button onClick={() => setDk(!dk)} aria-pressed={dk} className={`ml-auto flex items-center gap-2 rounded-xl border-2 px-4 py-3 font-bold ${dk ? "bg-amber-400 text-stone-900 border-amber-400" : C.tab}`}>{dk ? <Sun size={20} /> : <Moon size={20} />} Kitchen Dark Mode: {dk ? "ON" : "OFF"}</button>
          <button onClick={refreshTickets} className={`flex items-center gap-2 rounded-xl border-2 px-4 py-3 font-bold ${C.tab}`}><RefreshCw size={18} />Refresh</button>
          <button onClick={logout} className={`flex items-center gap-2 rounded-xl border-2 px-4 py-3 font-bold ${C.tab}`}><LogOut size={18} />Logout</button>
        </div>
        <div className="flex flex-wrap gap-3">
          <Pill icon={<Layers size={26} />} label="Active Tickets" val={tickets.length} color="text-[#EA580C]" />
          <Pill icon={<Flame size={26} />} label="Preparing" val={cnt("preparing")} color="text-amber-500" />
          <Pill icon={<BellRing size={26} />} label="Ready to Serve" val={cnt("ready")} color="text-emerald-600" />
          <Pill icon={<Clock size={26} />} label="Avg Prep Time" val={fmt(avg)} color="text-stone-500" />
          <Pill icon={<CheckCheck size={26} />} label="Served Today" val={served} color="text-emerald-600" />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {TABS.map(([k, l]) => (
            <button key={k} onClick={() => setTab(k)} className={`rounded-xl border-2 px-5 py-3 text-lg font-extrabold ${tab === k ? "bg-[#EA580C] border-[#EA580C] text-white" : C.tab}`}>
              {l} <span className="opacity-75 tabular-nums">{k === "all" ? tickets.length : cnt(k)}</span></button>
          ))}
          <div className="ml-auto flex flex-wrap gap-2">
            <button onClick={toggleSound} aria-pressed={sound} className={`flex items-center gap-2 rounded-xl border-2 px-4 py-3 font-bold ${sound ? "border-emerald-600 text-emerald-600" : C.tab}`}>{sound ? <Volume2 size={20} /> : <VolumeX size={20} />} Sound Alert: {sound ? "ON" : "OFF"}</button>
          </div>
        </div>
      </header>

      {error && <p role="alert" className="mx-4 mt-3 rounded-xl bg-red-50 px-4 py-3 font-semibold text-red-700">{error}</p>}

      <section className={`mx-4 mt-4 rounded-2xl border ${C.panel}`}>
        <button onClick={() => setOpen(!open)} className="flex w-full items-center gap-2 px-4 py-3 text-left" aria-expanded={open}>
          <Utensils size={20} className="text-[#EA580C]" /><span className="text-lg font-black">All-Day Dish Summary</span>
          <span className={`text-sm ${C.sub}`}>pending across active tickets</span>
          <span className="ml-auto">{open ? <ChevronUp /> : <ChevronDown />}</span>
        </button>
        {open && (
          <div className="flex flex-wrap gap-2 px-4 pb-4">
            {summary.length === 0 && <p className={C.sub}>Nothing pending. Kitchen is clear!</p>}
            {summary.map((dish) => (
              <span key={dish.name} className={`flex items-center gap-2 rounded-xl px-3 py-2 text-lg font-bold ${C.ok}`}><VegMark veg={dish.isVeg} />{dish.name}: <b className="text-[#EA580C] text-2xl tabular-nums">{dish.quantity}</b></span>
            ))}
          </div>
        )}
      </section>

      <main className="grid gap-4 p-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        {shown.length === 0 && <p className={`col-span-full py-20 text-center text-2xl font-bold ${C.sub}`}>No tickets in this view.</p>}
        {shown.map((t) => {
          const s = el(t);
          const lv = t.status === "ready" ? "ready" : s > 1080 ? "late" : s >= 600 ? "warn" : "ok";
          const head = { ready: "bg-emerald-600 text-white", late: "bg-[#DC2626] text-white", warn: "bg-[#EA580C] text-white", ok: C.ok }[lv];
          const timer = { ready: "bg-white/25", late: "bg-white/25", warn: "bg-white/25", ok: "bg-emerald-600 text-white" }[lv];
          const fresh = false;
          return (
            <article key={t.id} className={`flex flex-col overflow-hidden rounded-3xl border-2 shadow-sm ${C.card} ${fresh ? "fresh" : ""} ${lv === "late" ? "border-[#DC2626]" : ""}`}>
              <div className={`flex items-center justify-between gap-2 px-4 py-3 ${head}`}>
                <div>
                  <p className="text-3xl font-black leading-none">Table #{String(t.table).padStart(2, "0")}</p>
                  <p className="mt-1 text-sm font-bold opacity-90">{t.oid} • {t.round > 1 ? "Add-On Round " + t.round : "Round 1"}</p>
                </div>
                <div className="text-right">
                  <p className={`rounded-xl px-3 py-1 text-3xl font-black tabular-nums ${timer}`}>{fmt(s)}</p>
                  {lv === "late" && <p className="mt-1 inline-flex items-center gap-1 rounded bg-white px-2 py-0.5 text-xs font-black text-[#DC2626]"><AlertTriangle size={12} /> DELAYED</p>}
                  {lv === "ready" && <p className="mt-1 text-xs font-black">READY</p>}
                </div>
              </div>
              <ul className="flex-1 p-2">
                {t.items.map((it, i) => (
                  <li key={i}>
                    <button onClick={() => tick(t.id, it)} aria-pressed={it.done} className={`flex w-full items-center gap-3 rounded-xl px-2 py-3 text-left ${C.row} ${it.done ? "opacity-50" : ""}`}>
                      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border-2 ${it.done ? "bg-emerald-600 border-emerald-600 text-white" : dk ? "border-stone-500" : "border-stone-300"}`}>{it.done && <Check size={20} strokeWidth={4} />}</span>
                      <VegMark veg={it.veg} />
                      <span className="rounded-lg bg-[#EA580C] px-2.5 py-0.5 text-xl font-black text-white tabular-nums">{it.q}x</span>
                      <span className={`flex-1 text-xl font-extrabold leading-tight ${it.done ? "line-through" : ""}`}>{it.n}</span>
                      {it.portion && <span className={`rounded-md px-2 py-0.5 text-sm font-bold ${C.ok}`}>{it.portion}</span>}
                    </button>
                  </li>
                ))}
              </ul>
              {t.note && <div className={`mx-3 mb-3 flex items-start gap-2 rounded-xl border-l-4 px-3 py-2 text-lg font-extrabold ${C.note}`}><AlertTriangle size={20} className="mt-0.5 shrink-0" /><span>Chef Note: {t.note}</span></div>}
              <div className="p-3 pt-0">
                {t.status === "new" && <button onClick={() => advance(t)} className="min-h-[68px] w-full rounded-2xl bg-[#EA580C] text-xl font-black text-white active:scale-[.98]">Accept &amp; Start Cooking</button>}
                {t.status === "preparing" && <button onClick={() => advance(t)} className="min-h-[68px] w-full rounded-2xl bg-[#16A34A] text-xl font-black text-white active:scale-[.98]">Mark Ready for Waiter</button>}
                {t.status === "ready" && <button onClick={() => advance(t)} className="min-h-[68px] w-full rounded-2xl border-[3px] border-emerald-600 text-xl font-black text-emerald-600 active:scale-[.98]">Served / Clear Ticket</button>}
              </div>
            </article>
          );
        })}
      </main>

      {toast && (
        <div className="fixed inset-x-0 bottom-4 z-50 flex justify-center px-4">
          <div className="flex items-center gap-4 rounded-2xl bg-[#1C1917] px-5 py-3 text-white shadow-2xl border border-stone-600 pop">
            <span className="font-bold">Table #{String(toast.table).padStart(2, "0")} served &amp; cleared</span>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
