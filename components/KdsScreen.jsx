"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { ChefHat, Moon, Sun, Volume2, VolumeX, ChevronDown, ChevronUp, Check, Flame, Clock, Utensils, BellRing, AlertTriangle, CheckCheck, Layers, LogOut, RefreshCw, ShoppingBag, Car } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import useLiveSync from "../hooks/useLiveSync";
import LanguageToggle from "./LanguageToggle";
import { getStoredLang, setStoredLang, getDishName, t as tr } from "../lib/i18n";

const fmt = (s) => String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0");
const VegMark = ({ veg }) => (
  <span className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[4px] border-2 ${veg ? "border-green-600" : "border-red-600"}`}>
    <span className={`h-3 w-3 rounded-full ${veg ? "bg-green-600" : "bg-red-600"}`} />
  </span>
);
const SOUND_STORAGE_KEY = "tabletap-kds-sound";

function App() {
  const [tickets, setTickets] = useState([]);
  const [summary, setSummary] = useState([]);
  const [restaurantName, setRestaurantName] = useState("Kitchen Display");
  const [restaurantSlug, setRestaurantSlug] = useState("");
  const [now, setNow] = useState(Date.now());
  const [dk, setDk] = useState(true);
  const [lang, setLang] = useState("en");
  const [sound, setSound] = useState(true);
  const [audioState, setAudioState] = useState("suspended");
  const [refreshing, setRefreshing] = useState(false);
  const [tab, setTab] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [open, setOpen] = useState(true);
  const [served, setServed] = useState(0);
  const [toast, setToast] = useState(null);
  const [error, setError] = useState("");
  const ctxRef = useRef(null);
  const tt = useRef(null);
  const soundRef = useRef(true);
  const soundHydratedRef = useRef(false);
  const hasLoadedRoundsRef = useRef(false);
  const seenNewRoundIdsRef = useRef(new Set());

  const ensureAudioContext = useCallback(async ({ resume = false } = {}) => {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) {
        setAudioState("unsupported");
        return null;
      }
      if (!ctxRef.current || ctxRef.current.state === "closed") {
        const ctx = new AudioCtx();
        ctx.onstatechange = () => {
          setAudioState(ctx.state);
        };
        ctxRef.current = ctx;
      }
      const ctx = ctxRef.current;
      if (resume && ctx.state === "suspended") {
        await ctx.resume();
      }
      setAudioState(ctx.state);
      return ctx;
    } catch {
      return null;
    }
  }, []);

  const playChime = useCallback(async ({ volume = 0.28, resume = false } = {}) => {
    const ctx = await ensureAudioContext({ resume });
    if (!ctx || ctx.state !== "running") return;
    try {
      const tones = [
        [659.25, 0, 0.55],
        [880.0, 0.16, 0.65],
      ];
      const baseTime = ctx.currentTime;
      for (const [freq, delay, duration] of tones) {
        const osc = ctx.createOscillator();
        const harmonic = ctx.createOscillator();
        const gain = ctx.createGain();
        const start = baseTime + delay;

        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, start);
        harmonic.type = "triangle";
        harmonic.frequency.setValueAtTime(freq * 2, start);

        const harmonicGain = ctx.createGain();
        harmonicGain.gain.setValueAtTime(0.18, start);

        osc.connect(gain);
        harmonic.connect(harmonicGain);
        harmonicGain.connect(gain);
        gain.connect(ctx.destination);

        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(volume, start + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

        osc.start(start);
        harmonic.start(start);
        osc.stop(start + duration + 0.05);
        harmonic.stop(start + duration + 0.05);
      }
    } catch {
      // Ignore Web Audio scheduling errors safely.
    }
  }, [ensureAudioContext]);

  useEffect(() => { const i = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(i); }, []);
  useEffect(() => {
    const saved = window.localStorage.getItem("tabletap-kds-theme");
    if (saved === "light" || saved === "dark") setDk(saved === "dark");
    setLang(getStoredLang());
  }, []);
  useEffect(() => {
    window.localStorage.setItem("tabletap-kds-theme", dk ? "dark" : "light");
  }, [dk]);
  useEffect(() => {
    try {
      const savedSound = window.localStorage.getItem(SOUND_STORAGE_KEY);
      if (savedSound === "on" || savedSound === "off") {
        const enabled = savedSound === "on";
        soundRef.current = enabled;
        setSound(enabled);
      }
    } catch {
      // Ignore storage read errors.
    }
    soundHydratedRef.current = true;
  }, []);
  useEffect(() => {
    soundRef.current = sound;
    if (!soundHydratedRef.current) return;
    try {
      window.localStorage.setItem(SOUND_STORAGE_KEY, sound ? "on" : "off");
    } catch {
      // Ignore storage write errors.
    }
  }, [sound]);
  useEffect(() => {
    const unlockOnGesture = () => {
      void ensureAudioContext({ resume: true });
    };
    window.addEventListener("pointerdown", unlockOnGesture, { passive: true });
    window.addEventListener("keydown", unlockOnGesture, { passive: true });
    window.addEventListener("click", unlockOnGesture, { passive: true });
    return () => {
      window.removeEventListener("pointerdown", unlockOnGesture);
      window.removeEventListener("keydown", unlockOnGesture);
      window.removeEventListener("click", unlockOnGesture);
    };
  }, [ensureAudioContext]);
  useEffect(() => {
    return () => {
      const ctx = ctxRef.current;
      if (ctx && ctx.state !== "closed") {
        ctx.close().catch(() => {});
      }
    };
  }, []);
  useEffect(() => {
    document.body.style.background = dk ? "#120B10" : "#F2ECF0";
    return () => { document.body.style.background = ""; };
  }, [dk]);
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
    const incomingRounds = data.rounds || [];
    const currentNewIds = incomingRounds
      .filter((round) => round.status === "new")
      .map((round) => round.id);

    if (!hasLoadedRoundsRef.current) {
      hasLoadedRoundsRef.current = true;
      seenNewRoundIdsRef.current = new Set(currentNewIds);
    } else {
      let hasNewRound = false;
      for (const id of currentNewIds) {
        if (!seenNewRoundIdsRef.current.has(id)) {
          hasNewRound = true;
        }
        seenNewRoundIdsRef.current.add(id);
      }
      if (hasNewRound && soundRef.current) {
        void playChime({ volume: 0.28, resume: false });
      }
    }

    setRestaurantName(data.restaurant?.name || "Kitchen Display");
    setTickets(incomingRounds.map((round) => ({
      id: round.id,
      table: round.tables?.table_number || "?",
      orderType: round.table_sessions?.order_type || "dine_in",
      tokenNo: round.table_sessions?.token_no || null,
      vehicleNo: round.table_sessions?.vehicle_no || null,
      round: round.round_number,
      oid: round.id.slice(0, 8).toUpperCase(),
      status: round.status,
      createdAt: new Date(round.created_at).getTime(),
      readyAt: round.ready_at ? new Date(round.ready_at).getTime() : null,
      items: round.order_items.map((item) => ({
        id: item.id,
        q: item.quantity,
        n: item.item_name,
        nameHi: item.menu_items?.name_hi || null,
        veg: item.is_veg,
        portion: item.portion === "half" ? "Half" : item.portion === "full" ? "Full" : null,
        modifiers: Array.isArray(item.selected_modifiers) ? item.selected_modifiers : [],
        done: item.is_plated,
      })),
      note: round.kitchen_notes || "",
    })));
    setSummary(data.allDaySummary || []);
    setError("");
  }, [playChime]);

  const refreshTickets = useLiveSync(
    restaurantSlug ? `/api/kds/${encodeURIComponent(restaurantSlug)}` : null,
    receiveData,
    (syncError) => setError(syncError.message),
    { intervalMs: 4000 },
  );
  const refreshNow = () => {
    setRefreshing(true);
    refreshTickets();
    window.setTimeout(() => setRefreshing(false), 700);
  };
  const logout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      window.location.assign("/login");
    }
  };

  const toggleSound = () => {
    const next = !sound;
    soundRef.current = next;
    setSound(next);
    if (next) {
      void playChime({ volume: 0.16, resume: true });
    }
  };
  const handleLangChange = (nextLang) => {
    setLang(setStoredLang(nextLang));
  };
  const testSound = () => {
    void playChime({ volume: 0.24, resume: true });
  };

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
  const shown = tickets
    .filter((t) => (tab === "all" || t.status === tab) && (typeFilter === "all" || t.orderType === typeFilter))
    .sort((a, b) => a.createdAt - b.createdAt);
  const C = dk
    ? { page: "text-[#FAF4F8]", card: "bg-[#1F141C] border-[#34232F]", sub: "text-[#B8A5B2]", panel: "bg-[#1F141C] border-[#34232F]", pill: "bg-[#1F141C] border-[#34232F]", tab: "bg-[#1F141C] text-[#FAF4F8] border-[#34232F]", note: "bg-amber-400/10 border-amber-400 text-amber-200", row: "hover:bg-white/[.04]", head: "bg-[#120B10]/95 border-[#34232F]", ok: "bg-[#34232F] text-[#FAF4F8]" }
    : { page: "text-[#1F131B]", card: "bg-white border-[#DFCFD9] shadow-sm", sub: "text-[#63545E]", panel: "bg-[#F8F3F7] border-[#DFCFD9]", pill: "bg-white border-[#DFCFD9]", tab: "bg-white text-[#63545E] border-[#DFCFD9]", note: "bg-amber-50 border-amber-500 text-amber-900", row: "hover:bg-[#F8F3F7]", head: "bg-[#F2ECF0]/95 border-[#DFCFD9]", ok: "bg-[#F8F3F7] text-[#1F131B]" };

  const Pill = ({ icon, label, val, color }) => (
    <div className={`flex items-center gap-3 rounded-2xl border px-4 py-2 ${C.pill}`}>
      <span className={color}>{icon}</span>
      <div><p className={`text-[11px] font-bold uppercase tracking-wider ${C.sub}`}>{label}</p><p className="text-2xl font-black leading-none tabular-nums">{val}</p></div>
    </div>
  );

  return (
    <div className={`min-h-screen ${dk ? "bg-[#120B10]" : "bg-[#F2ECF0]"} ${C.page}`}>
      <header className={`sticky top-0 z-30 backdrop-blur border-b px-4 py-3 space-y-3 ${C.head}`}>
        <div className="flex flex-wrap items-center gap-3">
          <span className="flex items-center gap-2 bg-saffron text-white font-extrabold rounded-xl px-3.5 py-2 text-lg"><ChefHat size={22} /> TableTap KDS</span>
          <div><p className="text-xl font-black leading-tight">{restaurantName}</p>
            <p className="flex items-center gap-2 text-sm font-semibold text-emerald-400"><span className="relative flex h-3 w-3"><span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-500 opacity-75" /><span className="relative inline-flex h-3 w-3 rounded-full bg-emerald-500" /></span>LIVE • {tr(lang, "kdsTitle")}</p></div>
          <LanguageToggle lang={lang} onChange={handleLangChange} tone={dk ? "dark" : "light"} layoutId="kds-lang-pill" className="ml-auto" />
          <button onClick={() => setDk(!dk)} aria-pressed={dk} className={`flex items-center gap-2 rounded-xl border px-4 py-3 font-bold ${dk ? "border-[#292524] bg-[#171412] text-stone-300" : "border-stone-300 bg-white text-stone-700"}`}>{dk ? <Sun size={20} /> : <Moon size={20} />} {dk ? "Light mode" : "Dark mode"}</button>
          <button onClick={refreshNow} className={`flex items-center gap-2 rounded-xl border px-4 py-3 font-bold ${C.tab}`}><RefreshCw size={18} className={refreshing ? "animate-spin" : ""} />Refresh</button>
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
          {[["all", tr(lang, "all")], ["new", tr(lang, "newStatus")], ["preparing", tr(lang, "preparingStatus")], ["ready", tr(lang, "readyStatus")]].map(([k, l]) => (
            <button key={k} onClick={() => setTab(k)} className={`relative rounded-xl border px-4 py-2.5 text-sm font-extrabold sm:px-5 sm:py-3 sm:text-base ${tab === k ? "text-white" : C.tab}`}>
              {tab === k && <motion.span layoutId="kds-filter" className="absolute inset-0 rounded-xl bg-saffron" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
              <span className="relative">{l} <span className="opacity-75 tabular-nums">{k === "all" ? tickets.length : cnt(k)}</span></span></button>
          ))}
          <div className="flex flex-wrap gap-1.5">
            {[
              ["all", tr(lang, "all")],
              ["dine_in", tr(lang, "dineIn")],
              ["takeaway", tr(lang, "parcel")],
              ["car_dine_in", tr(lang, "carDineIn")],
            ].map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTypeFilter(key)}
                aria-pressed={typeFilter === key}
                className={`min-h-[40px] rounded-xl border px-3 text-xs font-extrabold transition ${
                  typeFilter === key
                    ? "border-[#6B214F] bg-[#6B214F] text-white"
                    : C.tab
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            {sound && audioState === "suspended" && (
              <button
                type="button"
                onClick={testSound}
                className="flex min-h-[44px] items-center gap-1.5 rounded-full border border-amber-400/60 bg-amber-100 px-3.5 py-2 text-xs font-extrabold text-amber-900 transition hover:bg-amber-200"
              >
                <BellRing size={14} />
                {tr(lang, "tapToEnableAudio")}
              </button>
            )}
            <button
              type="button"
              onClick={testSound}
              disabled={!sound}
              className={`flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3.5 py-2 text-sm font-bold disabled:opacity-45 ${C.tab}`}
            >
              <Volume2 size={16} />
              {tr(lang, "testSound")}
            </button>
            <button onClick={toggleSound} aria-pressed={sound} className={`flex min-h-[44px] items-center gap-2 rounded-xl border-2 px-4 py-2.5 font-bold ${sound ? "border-emerald-600 text-emerald-600" : C.tab}`}>{sound ? <Volume2 size={20} /> : <VolumeX size={20} />} {sound ? tr(lang, "soundOn") : tr(lang, "soundOff")}</button>
          </div>
        </div>
      </header>

      {error && <p role="alert" className="mx-4 mt-3 rounded-xl bg-red-50 px-4 py-3 font-semibold text-red-700">{error}</p>}

      <section className={`mx-4 mt-4 rounded-2xl border ${C.panel}`}>
        <button onClick={() => setOpen(!open)} className="flex w-full items-center gap-2 px-4 py-3 text-left" aria-expanded={open}>
          <Utensils size={20} className="text-[#EA580C]" /><span className="text-lg font-black">{tr(lang, "allDaySummary")}</span>
          <span className={`text-sm ${C.sub}`}>{tr(lang, "pendingPlates")}</span>
          <span className="ml-auto">{open ? <ChevronUp /> : <ChevronDown />}</span>
        </button>
        {open && (
          <div className="flex flex-wrap gap-2 px-4 pb-4">
            {summary.length === 0 && <p className={C.sub}>{tr(lang, "noPendingDishes")}</p>}
            {summary.map((dish) => (
              <span key={dish.name} className={`flex items-center gap-2 rounded-xl px-3 py-2 text-lg font-bold ${C.ok}`}><VegMark veg={dish.isVeg} />{getDishName(dish, lang)}: <b className="text-[#EA580C] text-2xl tabular-nums">{dish.quantity}</b></span>
            ))}
          </div>
        )}
      </section>

      <main className="grid gap-4 p-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        {shown.length === 0 && <p className={`col-span-full py-20 text-center text-2xl font-bold ${C.sub}`}>{tr(lang, "noActiveTickets")}</p>}
        <AnimatePresence mode="popLayout">
        {shown.map((t) => {
          const s = el(t);
          const lv = t.status === "ready" ? "ready" : s > 900 ? "late" : s >= 600 ? "warn" : "ok";
          const head = { ready: "bg-emerald-600 text-white", late: "bg-[#DC2626] text-white", warn: "bg-[#EA580C] text-white", ok: C.ok }[lv];
          const timer = { ready: "bg-white/25", late: "bg-white/25", warn: "bg-white/25", ok: "bg-emerald-600 text-white" }[lv];
          const accent = t.status === "ready" ? "border-t-[#059669]" : lv === "late" ? "border-t-[#E11D48]" : t.status === "preparing" ? "border-t-[#6B214F]" : "border-t-[#D97706]";
          const fresh = false;
          return (
            <motion.article key={t.id} layout initial={{ opacity: 0, y: 12, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, scale: 0.94 }} transition={{ duration: 0.22 }} className={`flex flex-col overflow-hidden rounded-3xl border border-t-4 shadow-card ${C.card} ${accent} ${fresh ? "fresh" : ""} ${lv === "late" ? "border-[#FB7185]" : ""}`}>
              <div className={`flex items-center justify-between gap-2 px-4 py-3 ${head}`}>
                <div className="min-w-0">
                  {t.orderType === "takeaway" ? (
                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#4D7C0F] px-2.5 py-1 text-lg font-black leading-none text-white shadow-sm">
                      <ShoppingBag size={16} />
                      PARCEL • {t.tokenNo || "—"}
                    </span>
                  ) : t.orderType === "car_dine_in" ? (
                    <div className="space-y-1">
                      <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#6B214F] px-2.5 py-1 text-lg font-black leading-none text-white shadow-sm">
                        <Car size={16} />
                        CAR • {t.tokenNo || "—"}
                      </span>
                      {t.vehicleNo && (
                        <p className="font-mono text-sm font-black tracking-wide">
                          {t.vehicleNo}
                        </p>
                      )}
                    </div>
                  ) : (
                    <p className="text-3xl font-black leading-none">Table #{String(t.table).padStart(2, "0")}</p>
                  )}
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
                      <span className="min-w-0 flex-1">
                        <span className={`block text-xl font-extrabold leading-tight ${it.done ? "line-through" : ""}`}>{getDishName({ name: it.n, name_hi: it.nameHi }, lang)}</span>
                        {it.modifiers?.length > 0 && (
                          <span className="mt-1 flex flex-wrap gap-1.5">
                            {it.modifiers.map((mod, mi) => (
                              <span
                                key={`${mod.id || mod.label}-${mi}`}
                                className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-black uppercase tracking-wide ${
                                  dk
                                    ? "border-amber-400/70 bg-amber-400/20 text-amber-200"
                                    : "border-[#6B214F]/50 bg-[#FDF2F8] text-[#6B214F]"
                                }`}
                              >
                                {mod.label}
                              </span>
                            ))}
                          </span>
                        )}
                      </span>
                      {it.portion && <span className={`rounded-md px-2 py-0.5 text-sm font-bold ${C.ok}`}>{it.portion}</span>}
                    </button>
                  </li>
                ))}
              </ul>
              {t.note && <div className={`mx-3 mb-3 flex items-start gap-2 rounded-xl border-l-4 px-3 py-2 text-lg font-extrabold ${C.note}`}><AlertTriangle size={20} className="mt-0.5 shrink-0" /><span>{tr(lang, "kitchenNotes")}: {t.note}</span></div>}
              <div className="p-3 pt-0">
                {t.status === "new" && <button onClick={() => advance(t)} className="min-h-[68px] w-full rounded-2xl bg-[#EA580C] text-xl font-black text-white active:scale-[.98]">{tr(lang, "startCooking")}</button>}
                {t.status === "preparing" && <button onClick={() => advance(t)} className="min-h-[68px] w-full rounded-2xl bg-[#16A34A] text-xl font-black text-white active:scale-[.98]">{tr(lang, "markReady")}</button>}
                {t.status === "ready" && <button onClick={() => advance(t)} className="min-h-[68px] w-full rounded-2xl border-[3px] border-emerald-600 text-xl font-black text-emerald-600 active:scale-[.98]">{tr(lang, "markServed")}</button>}
              </div>
            </motion.article>
          );
        })}
        </AnimatePresence>
      </main>

      {toast && (
        <div className="fixed inset-x-0 bottom-4 z-50 flex justify-center px-4">
          <div className="flex items-center gap-4 rounded-2xl bg-[#1C1917] px-5 py-3 text-white shadow-2xl border border-stone-600 pop">
            <span className="font-bold">
              {toast.orderType === "takeaway"
                ? `Parcel ${toast.tokenNo || ""}`
                : toast.orderType === "car_dine_in"
                  ? `Car ${toast.tokenNo || ""}`
                  : `Table #${String(toast.table).padStart(2, "0")}`} served &amp; cleared
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
