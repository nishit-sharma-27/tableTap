"use client";

import { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  Flame,
  ShieldCheck,
  Users,
  Smartphone,
  Zap,
  Wallet,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  Wand2,
  UtensilsCrossed,
  Loader2,
  Lock,
  Eye,
} from "lucide-react";
import { motion } from "framer-motion";
import LanguageToggle from "./LanguageToggle";
import { getStoredLang, setStoredLang, normalizeLang, t } from "../lib/i18n";

const DEMO_PIN = "4829";
const DEFAULT_RESTAURANT_SLUG = "royal-highway-dhaba";

const VegMark = ({ veg }) => (
  <span className={`inline-flex h-4 w-4 items-center justify-center rounded-sm border-2 ${veg ? "border-green-600" : "border-red-700"}`}>
    <span className={`h-2 w-2 ${veg ? "rounded-sm bg-green-600" : "bg-red-700 [clip-path:polygon(50%_0,0_100%,100%_100%)]"}`} />
  </span>
);

function CheckInScreen({ initialSlug, initialTable }) {
  const router = useRouter();
  const [digits, setDigits] = useState(["", "", "", ""]);
  const [name, setName] = useState("");
  const [veg, setVeg] = useState(false);
  const [lang, setLang] = useState("en");
  const [error, setError] = useState("");
  const [shake, setShake] = useState(false);
  const [loading, setLoading] = useState(null);
  const [tableNumber, setTableNumber] = useState(initialTable || "07");
  const [restaurantSlug, setRestaurantSlug] = useState(initialSlug || DEFAULT_RESTAURANT_SLUG);
  const [restaurantOpen, setRestaurantOpen] = useState(true);
  const [restaurantStatusError, setRestaurantStatusError] = useState("");
  const [restaurantName, setRestaurantName] = useState("Royal Highway Dhaba");
  const refs = useRef([]);
  const pin = digits.join("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const table = params.get("table") || initialTable;
    const slug = params.get("slug") || initialSlug || DEFAULT_RESTAURANT_SLUG;
    if (table) setTableNumber(/^\d+$/.test(table) ? table.padStart(2, "0") : table);
    setRestaurantSlug(slug);

    try {
      if (localStorage.getItem("tabletap_veg_only") === "1") {
        setVeg(true);
      }
      const urlLang = params.get("lang");
      setLang(urlLang ? normalizeLang(urlLang) : getStoredLang());
    } catch {
      // Ignore storage errors in private browsers.
    }

    fetch(`/api/menu/${encodeURIComponent(slug)}`, { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Could not load restaurant status.");
        setRestaurantName(data.restaurant.name);
        setRestaurantOpen(Boolean(data.restaurant.is_open));
        setRestaurantStatusError("");
      })
      .catch((statusError) => setRestaurantStatusError(statusError.message));
  }, [initialSlug, initialTable]);

  const originCheckInUrl =
    initialSlug && initialTable
      ? `/r/${encodeURIComponent(restaurantSlug)}/t/${encodeURIComponent(tableNumber)}`
      : `/checkin?slug=${encodeURIComponent(restaurantSlug)}&table=${encodeURIComponent(tableNumber)}`;

  const persistPreferences = () => {
    try {
      localStorage.setItem("tabletap_restaurant_slug", restaurantSlug);
      localStorage.setItem("tabletap_table_number", tableNumber);
      localStorage.setItem("tabletap_checkin_url", originCheckInUrl);
      localStorage.setItem("tabletap_veg_only", veg ? "1" : "0");
    } catch {
      // Ignore storage errors in private browsers.
    }
  };

  const setDigit = (i, raw) => {
    const v = raw.replace(/\D/g, "");
    if (!v) {
      const d = [...digits];
      d[i] = "";
      setDigits(d);
      return;
    }
    const d = [...digits];
    v.slice(0, 4 - i).split("").forEach((c, k) => { d[i + k] = c; });
    setDigits(d);
    setError("");
    refs.current[Math.min(i + v.length, 3)]?.focus();
  };

  const onKey = (i, e) => {
    if (e.key === "Backspace" && !digits[i] && i > 0) refs.current[i - 1]?.focus();
    if (e.key === "ArrowLeft" && i > 0) refs.current[i - 1]?.focus();
    if (e.key === "ArrowRight" && i < 3) refs.current[i + 1]?.focus();
    if (e.key === "Enter") void submit("menu");
  };

  const autofill = () => {
    setDigits(DEMO_PIN.split(""));
    setError("");
    refs.current[3]?.focus();
  };

  const fail = (msg) => {
    setError(msg);
    setShake(true);
    window.setTimeout(() => setShake(false), 450);
    refs.current[pin.length < 4 ? pin.length : 0]?.focus();
  };

  const handleLangChange = (nextLang) => {
    setLang(setStoredLang(nextLang));
  };

  const browseOnly = () => {
    persistPreferences();
    const params = new URLSearchParams({
      slug: restaurantSlug,
      table: tableNumber,
      mode: "browse",
    });
    if (veg) params.set("veg", "1");
    if (lang === "hi") params.set("lang", "hi");
    router.push(`/order?${params.toString()}`);
  };

  const submit = async (target) => {
    if (loading) return;
    if (pin.length < 4) {
      fail("Please enter all 4 digits of the PIN.");
      return;
    }
    setError("");
    setLoading(target);
    try {
      const response = await fetch("/api/sessions/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: restaurantSlug,
          tableNumber,
          pin,
          guestName: name.trim() || undefined,
          mode: target,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Table verification failed.");

      const verifiedTable = result.session.tableNumber || tableNumber;
      try {
        localStorage.setItem("tabletap_session_id", result.session.id);
        localStorage.setItem("tabletap_table_number", verifiedTable);
        localStorage.setItem("tabletap_restaurant_slug", restaurantSlug);
        localStorage.setItem(
          "tabletap_checkin_url",
          initialSlug && initialTable
            ? `/r/${encodeURIComponent(restaurantSlug)}/t/${encodeURIComponent(verifiedTable)}`
            : `/checkin?slug=${encodeURIComponent(restaurantSlug)}&table=${encodeURIComponent(verifiedTable)}`,
        );
        localStorage.setItem("tabletap_veg_only", veg ? "1" : "0");
      } catch {
        // Ignore storage errors in private browsers.
      }

      const params = new URLSearchParams({
        sessionId: result.session.id,
        slug: restaurantSlug,
        table: verifiedTable,
      });
      if (target === "bill") params.set("view", "bill");
      if (veg) params.set("veg", "1");
      if (lang === "hi") params.set("lang", "hi");

      router.replace(`/order?${params.toString()}`);
    } catch (requestError) {
      fail(requestError.message);
      setLoading(null);
    }
  };

  const valid = pin.length === 4;

  return (
    <div className="culinary-grid flex min-h-screen justify-center px-3 py-0 sm:px-5 sm:py-8">
      <main className="flex min-h-screen w-full max-w-md flex-col overflow-hidden rounded-none border-x border-[#E8DCE5] bg-canvas shadow-warm sm:min-h-[calc(100vh-4rem)] sm:rounded-[30px] sm:border">
        <header className="relative overflow-hidden rounded-b-[2rem] bg-gradient-to-br from-[#1F131B] via-[#50163B] to-[#6B214F] px-5 pb-10 pt-8 text-white">
          <div className="absolute -right-8 -top-8 h-32 w-32 rounded-full bg-white/10" />
          <div className="absolute -bottom-16 -left-8 h-36 w-36 rounded-full bg-amber-300/10 blur-2xl" />
          <div className="relative flex items-center gap-3">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-[#6B214F] shadow-lg ring-4 ring-white/30">
              <Flame size={30} strokeWidth={2.4} />
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-xl font-extrabold leading-tight">{restaurantName}</h1>
              <p className="mt-0.5 text-xs text-pink-100">
                <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5">
                  <span className={`inline-block h-1.5 w-1.5 rounded-full ${restaurantOpen ? "bg-emerald-300" : "bg-rose-300"}`} />
                  {restaurantOpen ? t(lang, "open") : t(lang, "closed")}
                </span>
              </p>
            </div>
            <LanguageToggle
              lang={lang}
              onChange={handleLangChange}
              tone="plum"
              layoutId="checkin-lang-pill"
            />
          </div>
          <div className="relative mt-5 inline-flex items-center gap-2 rounded-full bg-white px-4 py-1.5 text-sm font-extrabold text-[#6B214F] shadow-md">
            <UtensilsCrossed size={16} /> {t(lang, "table")} #{tableNumber}
          </div>
        </header>

        {restaurantStatusError && (
          <p role="alert" className="mx-4 mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
            {restaurantStatusError}
          </p>
        )}
        {!restaurantOpen && (
          <p role="alert" className="mx-4 mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-extrabold text-red-800">
            {t(lang, "storeClosedTitle")}. {t(lang, "storeClosedBody")}
          </p>
        )}

        <div className="relative -mt-6 flex-1 px-4 pb-6">
          <div className="pop">
            <motion.section
              animate={shake ? { x: [0, -8, 8, -6, 6, 0] } : { x: 0 }}
              transition={{ duration: 0.38 }}
              className="rounded-3xl border border-[#E8DCE5] bg-white p-5 shadow-card"
            >
              <div className="mb-1 flex items-center gap-2 text-[#6B214F]">
                <ShieldCheck size={18} />
                <span className="text-[11px] font-bold uppercase tracking-wider">Table verification</span>
              </div>
              <h2 className="text-lg font-extrabold text-[#1F131B]">{t(lang, "enterTablePin")}</h2>
              <p className="mt-1 text-sm text-[#63545E]">
                {t(lang, "askStaffForPin")}
              </p>

              <div className={`mt-5 flex justify-between gap-3 ${shake ? "shake" : ""}`}>
                {digits.map((d, i) => (
                  <motion.div
                    key={i}
                    animate={d ? { scale: [1, 1.08, 1] } : { scale: 1 }}
                    transition={{ duration: 0.2 }}
                    className="flex-1"
                  >
                    <input
                      ref={(el) => { refs.current[i] = el; }}
                      value={d}
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={4}
                      aria-label={`PIN digit ${i + 1}`}
                      onChange={(e) => setDigit(i, e.target.value)}
                      onKeyDown={(e) => onKey(i, e)}
                      onFocus={(e) => e.target.select()}
                      className={`h-14 min-h-[56px] w-full min-w-0 rounded-2xl border-2 text-center font-mono text-2xl font-bold outline-none transition
                        ${error ? "border-red-400 bg-red-50 text-red-700" : valid ? "border-green-500 bg-green-50 text-green-700" : d ? "border-[#6B214F] bg-[#FDF2F8] text-[#1F131B]" : "border-[#E8DCE5] bg-[#FAF6F9] text-[#1F131B]"}
                        focus:border-[#6B214F] focus:ring-4 focus:ring-[#FDF2F8]`}
                    />
                  </motion.div>
                ))}
              </div>

              <div className="mt-2 min-h-[1.5rem]" aria-live="polite">
                {error && (
                  <p className="flex items-start gap-1.5 text-xs font-medium text-red-600">
                    <AlertCircle size={14} className="mt-0.5 shrink-0" />
                    {error}
                  </p>
                )}
                {valid && !error && (
                  <p className="flex items-center gap-1.5 text-xs font-medium text-green-600">
                    <CheckCircle2 size={14} />
                    PIN looks good!
                  </p>
                )}
              </div>

              {process.env.NEXT_PUBLIC_SHOW_DEMO_PIN === "true" && (
                <button
                  type="button"
                  onClick={autofill}
                  className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-[#FDF2F8] px-3 py-1.5 text-xs font-semibold text-[#6B214F] transition hover:bg-[#F9E3EE]"
                >
                  <Wand2 size={13} /> Auto-fill Demo PIN ({DEMO_PIN})
                </button>
              )}

              <label className="mt-4 block">
                <span className="text-xs font-semibold text-[#63545E]">
                  {t(lang, "yourNameOptional")}
                </span>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={20}
                  placeholder="e.g. Aman"
                  className="mt-1 min-h-[44px] w-full rounded-xl border-2 border-[#E8DCE5] bg-[#FAF6F9] px-3 py-2.5 text-sm text-[#1F131B] outline-none focus:border-[#6B214F] focus:bg-white focus:ring-4 focus:ring-[#FDF2F8]"
                />
              </label>
            </motion.section>

            <section className="mt-4">
              <p className="mb-2 px-1 text-xs font-bold uppercase tracking-wider text-[#63545E]">
                Menu preference
              </p>
              <div className="grid grid-cols-2 gap-1 rounded-2xl border border-[#E8DCE5] bg-[#F2ECF0] p-1">
                <button
                  type="button"
                  onClick={() => setVeg(false)}
                  aria-pressed={!veg}
                  className={`relative min-h-[42px] rounded-xl py-2.5 text-sm font-bold transition ${!veg ? "text-[#6B214F]" : "text-[#63545E]"}`}
                >
                  {!veg && <motion.span layoutId="checkin-preference" className="absolute inset-0 rounded-xl bg-white shadow-sm" />}
                  <span className="relative">{t(lang, "allMenu")}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setVeg(true)}
                  aria-pressed={veg}
                  className={`relative flex min-h-[42px] items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-bold transition ${veg ? "text-[#4D7C0F]" : "text-[#63545E]"}`}
                >
                  {veg && <motion.span layoutId="checkin-preference" className="absolute inset-0 rounded-xl bg-white shadow-sm" />}
                  <span className="relative flex items-center gap-2">
                    <VegMark veg /> {t(lang, "pureVegOnly")}
                  </span>
                </button>
              </div>
            </section>

            <div className="mt-5 space-y-2.5">
              <button
                type="button"
                onClick={() => void submit("menu")}
                disabled={Boolean(loading)}
                className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#6B214F] py-3.5 font-extrabold text-white shadow-lg shadow-[#50163B]/20 transition hover:bg-[#50163B] active:scale-[.98] disabled:opacity-80"
              >
                {loading === "menu" ? (
                  <>
                    <Loader2 size={18} className="animate-spin" /> {t(lang, "verifying")}
                  </>
                ) : (
                  <>
                    <Lock size={18} /> {t(lang, "verifyAndOrder")} <ArrowRight size={18} />
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => void submit("bill")}
                disabled={Boolean(loading)}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border-2 border-[#E8DCE5] bg-white py-3 font-bold text-[#1F131B] transition hover:border-[#6B214F]/40 hover:bg-[#FDF2F8] active:scale-[.98] disabled:opacity-70"
              >
                {loading === "bill" ? (
                  <>
                    <Loader2 size={18} className="animate-spin" /> {t(lang, "verifying")}
                  </>
                ) : (
                  <>
                    <Users size={18} /> {t(lang, "joinExistingBill")}
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={browseOnly}
                disabled={Boolean(loading)}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl border border-[#D4E4B8] bg-[#F2F7E8] py-2.5 text-sm font-extrabold text-[#4D7C0F] transition hover:bg-[#E7F0D6] active:scale-[.98] disabled:opacity-60"
              >
                <Eye size={16} /> {t(lang, "browseMenuOnly")}
              </button>
            </div>
          </div>
        </div>

        <footer className="grid grid-cols-3 gap-2 border-t border-[#E8DCE5] bg-white/80 px-4 py-3 text-center text-[11px] font-semibold text-[#63545E]">
          <div className="flex flex-col items-center gap-1">
            <Smartphone size={16} className="text-[#6B214F]" />
            No App Required
          </div>
          <div className="flex flex-col items-center gap-1">
            <Zap size={16} className="text-[#6B214F]" />
            Instant Kitchen Sync
          </div>
          <div className="flex flex-col items-center gap-1">
            <Wallet size={16} className="text-[#6B214F]" />
            UPI &amp; Cash Accepted
          </div>
        </footer>
      </main>
    </div>
  );
}

export default CheckInScreen;
