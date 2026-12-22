"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  Car,
  CheckCircle2,
  ChefHat,
  LogOut,
  MessageSquarePlus,
  Minus,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  ShoppingBag,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import ModifierPickerSheet from "./ModifierPickerSheet";
import LanguageToggle from "./LanguageToggle";
import { modifierCartKey } from "../lib/modifier-keys";
import {
  getStoredLang,
  setStoredLang,
  getDishName,
  getDishCategory,
  matchesDishQuery,
  t,
} from "../lib/i18n";

const R = (n) => `₹${Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
const R2 = (n) =>
  `₹${Number(n || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
const pad = (n) => String(n ?? "").padStart(2, "0");

function VegMark({ veg }) {
  return (
    <span
      className={`inline-flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[3px] border-2 ${
        veg ? "border-[#16A34A]" : "border-red-600"
      }`}
    >
      <span
        className={`h-2 w-2 ${
          veg
            ? "rounded-sm bg-[#16A34A]"
            : "bg-red-600 [clip-path:polygon(50%_0,0_100%,100%_100%)]"
        }`}
      />
    </span>
  );
}

export default function WaiterApp() {
  const [slug, setSlug] = useState("");
  const [user, setUser] = useState(null);
  const [restaurant, setRestaurant] = useState({ name: "Waiter Pad", gst_rate: 5, is_open: true });
  const [tables, setTables] = useState([]);
  const [quickOrders, setQuickOrders] = useState([]);
  const [menu, setMenu] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [lang, setLang] = useState("en");

  // Step A destination: null | { orderType: "dine_in", table } | { orderType: "takeaway"|"car_dine_in", session? }
  const [destination, setDestination] = useState(null);
  const [vehicleNo, setVehicleNo] = useState("");
  const [guestName, setGuestName] = useState("");

  // Step B order punch state
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [vegOnly, setVegOnly] = useState(false);
  const [portionById, setPortionById] = useState({});
  const [cart, setCart] = useState({});
  const [customizingDish, setCustomizingDish] = useState(null);
  const [itemNotes, setItemNotes] = useState({});
  const [openNoteKey, setOpenNoteKey] = useState(null);
  const [overallNote, setOverallNote] = useState("");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setLang(getStoredLang());
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(""), 3500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const loadBootstrap = useCallback(async (targetSlug, silent = false) => {
    if (!targetSlug) return;
    if (!silent) setLoading(true);
    else setRefreshing(true);
    try {
      const response = await fetch(
        `/api/waiter/${encodeURIComponent(targetSlug)}/bootstrap`,
        { cache: "no-store" },
      );
      if (response.status === 401) {
        window.location.assign("/login?next=/waiter");
        return;
      }
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not load tables and menu.");
      setRestaurant(data.restaurant || { name: "Waiter Pad", gst_rate: 5, is_open: true });
      setTables(data.tables || []);
      setQuickOrders(data.quickOrders || []);
      setMenu(data.menuItems || []);
      setError("");
    } catch (fetchError) {
      setError(fetchError.message || "Could not reach the server.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/me", { cache: "no-store" })
      .then(async (response) => {
        if (response.status === 401) {
          window.location.assign("/login?next=/waiter");
          return null;
        }
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Could not load account.");
        return data;
      })
      .then((data) => {
        if (!active || !data) return;
        setUser(data.user || null);
        const restaurantSlug = data.restaurant?.slug || "";
        if (!restaurantSlug) {
          setError("No restaurant is assigned to this account.");
          setLoading(false);
          return;
        }
        setSlug(restaurantSlug);
        loadBootstrap(restaurantSlug);
      })
      .catch((authError) => {
        if (active) {
          setError(authError.message);
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [loadBootstrap]);

  useEffect(() => {
    if (!slug) return undefined;
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void loadBootstrap(slug, true);
      }
    }, 10000);
    return () => window.clearInterval(interval);
  }, [slug, loadBootstrap]);

  const handleLangChange = (nextLang) => {
    setLang(setStoredLang(nextLang));
  };

  const categories = useMemo(
    () => ["All", ...new Set(menu.map((item) => item.category))],
    [menu],
  );

  const catLabel = (cat) => {
    if (cat === "All") return t(lang, "all");
    const sample = menu.find((item) => item.category === cat);
    return sample ? getDishCategory(sample, lang) : cat;
  };

  const filteredMenu = useMemo(() => {
    return menu.filter(
      (item) =>
        (category === "All" || item.category === category) &&
        (!vegOnly || item.is_veg) &&
        matchesDishQuery(item, search),
    );
  }, [menu, category, vegOnly, search]);

  const keyFor = (id, portion, modIds = []) => modifierCartKey(id, portion, modIds);

  const totalInCartForItem = (itemId) =>
    Object.values(cart).reduce((sum, entry) => (entry?.dishId === itemId ? sum + Number(entry.qty || 0) : sum), 0);

  const adjust = (item, portion, delta, modifiers = []) => {
    if (
      delta > 0 &&
      item.daily_stock_limit !== null &&
      item.daily_stock_limit !== undefined &&
      item.daily_stock_remaining !== null &&
      item.daily_stock_remaining !== undefined
    ) {
      if (totalInCartForItem(item.id) + delta > item.daily_stock_remaining) {
        setToast(`Only ${item.daily_stock_remaining} left for ${item.name}`);
        return;
      }
    }
    const modIds = modifiers.map((mod) => mod.id);
    const key = keyFor(item.id, portion, modIds);
    setCart((prev) => {
      const next = { ...prev };
      const existing = next[key];
      const qty = (existing?.qty || 0) + delta;
      if (qty <= 0) delete next[key];
      else {
        const basePrice = portion === "half" ? Number(item.price_half) : Number(item.price_full);
        const extraTotal = modifiers.reduce((s, m) => s + Number(m.extra_price || 0), 0);
        next[key] = {
          dishId: item.id,
          portion,
          modifiers,
          unitPrice: existing?.unitPrice ?? Number((basePrice + extraTotal).toFixed(2)),
          qty: Math.min(99, qty),
        };
      }
      return next;
    });
  };

  const adjustByKey = (key, delta) => {
    const existing = cart[key];
    if (!existing) return;
    const item = menu.find((entry) => entry.id === existing.dishId);
    if (!item) return;
    adjust(item, existing.portion, delta, existing.modifiers || []);
  };

  const cartLines = useMemo(() => {
    const byId = new Map(menu.map((item) => [item.id, item]));
    return Object.entries(cart).flatMap(([key, entry]) => {
      if (!entry?.qty) return [];
      const item = byId.get(entry.dishId);
      if (!item) return [];
      return [{
        key,
        id: entry.dishId,
        name: item.name,
        isVeg: item.is_veg,
        portion: entry.portion,
        modifiers: entry.modifiers || [],
        modifierIds: (entry.modifiers || []).map((m) => m.id),
        quantity: entry.qty,
        unitPrice: Number(entry.unitPrice),
        note: (itemNotes[key] || "").trim(),
      }];
    });
  }, [cart, menu, itemNotes]);

  const cartCount = cartLines.reduce((sum, line) => sum + line.quantity, 0);
  const cartSubtotal = cartLines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0);
  const gstRate = Number(restaurant.gst_rate || 5);
  const cartTotalEstimate = cartSubtotal * (1 + gstRate / 100);

  const resetToGrid = useCallback(() => {
    setDestination(null);
    setVehicleNo("");
    setGuestName("");
    setSearch("");
    setCategory("All");
    setVegOnly(false);
    setCart({});
    setItemNotes({});
    setOpenNoteKey(null);
    setOverallNote("");
    setDrawerOpen(false);
  }, []);

  const currentSessionId =
    destination?.orderType === "dine_in"
      ? destination.table?.activeSessionId || null
      : destination?.session?.id || null;

  const destinationTitle = !destination
    ? ""
    : destination.orderType === "dine_in"
      ? `Table #${pad(destination.table.table_number)}`
      : destination.session
        ? `${destination.orderType === "car_dine_in" ? "Car" : "Parcel"} • ${destination.session.token_no}`
        : destination.orderType === "car_dine_in"
          ? "New Car Dine-In"
          : "New Parcel";

  const sendOrder = async () => {
    if (!destination || !cartLines.length || busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/waiter/${encodeURIComponent(slug)}/orders`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderType: destination.orderType,
          tableId: destination.orderType === "dine_in" ? destination.table.id : undefined,
          sessionId: destination.orderType !== "dine_in" ? destination.session?.id || undefined : undefined,
          vehicleNo: destination.orderType === "car_dine_in" && !destination.session
            ? vehicleNo.trim().toUpperCase() || undefined
            : undefined,
          guestName: guestName.trim() || undefined,
          kitchenNotes: overallNote.trim() || undefined,
          items: cartLines.map((line) => ({
            menuItemId: line.id,
            portion: line.portion,
            quantity: line.quantity,
            note: line.note || undefined,
            modifierIds: line.modifierIds?.length ? line.modifierIds : undefined,
          })),
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        if (response.status === 409) {
          setError(result.error || "Session changed — refreshed latest table state.");
          await loadBootstrap(slug, true);
          return;
        }
        throw new Error(result.error || "Could not send order.");
      }

      const tokenLabel = result.session?.token_no
        ? `${result.session.order_type === "car_dine_in" ? "Car" : "Parcel"} ${result.session.token_no}`
        : destinationTitle;
      setToast(`${tokenLabel} • Round ${result.round.round_number} sent to kitchen!`);
      resetToGrid();
      void loadBootstrap(slug, true);
    } catch (requestError) {
      setError(requestError.message || "Could not reach the order service.");
    } finally {
      setBusy(false);
    }
  };

  const requestBill = async () => {
    if (!currentSessionId || busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(
        `/api/waiter/${encodeURIComponent(slug)}/sessions/${encodeURIComponent(currentSessionId)}/request-bill`,
        { method: "POST" },
      );
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not request bill.");
      setToast(`Bill requested for ${destinationTitle}`);
      resetToGrid();
      void loadBootstrap(slug, true);
    } catch (requestError) {
      setError(requestError.message || "Could not reach the billing service.");
    } finally {
      setBusy(false);
    }
  };

  const logout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      window.location.assign("/login?next=/waiter");
    }
  };

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#FAF6F9] text-[#1F131B]">
      <header className="sticky top-0 z-30 border-b border-[#E8DCE5] bg-[#FAF6F9]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-2xl items-center gap-2 px-3 py-3 sm:px-4">
          {destination ? (
            <button
              type="button"
              onClick={resetToGrid}
              aria-label="Back to tables"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#E8DCE5] bg-white text-[#1F131B]"
            >
              <ArrowLeft size={20} />
            </button>
          ) : (
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#6B214F] text-white">
              <UtensilsCrossed size={20} />
            </span>
          )}

          <div className="min-w-0 flex-1">
            <p className="truncate text-base font-black leading-tight text-[#1F131B]">
              {destination ? destinationTitle : restaurant.name}
            </p>
            <p className="truncate text-xs font-semibold text-[#63545E]">
              {destination
                ? destination.orderType === "dine_in" && destination.table.roundCount > 0
                  ? `${destination.table.roundCount} round(s) • ${R(destination.table.runningTotal)} running`
                  : "Fast order punch • No PIN needed"
                : `${user?.full_name || "Staff"} • ${restaurant.is_open ? "Open" : "Closed"}`}
            </p>
          </div>

          <LanguageToggle lang={lang} onChange={handleLangChange} layoutId="waiter-lang-pill" />

          <button
            type="button"
            onClick={() => loadBootstrap(slug, true)}
            aria-label="Refresh"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#E8DCE5] bg-white text-[#1F131B]"
          >
            <RefreshCw size={18} className={refreshing ? "animate-spin" : ""} />
          </button>
          <button
            type="button"
            onClick={logout}
            aria-label="Logout"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#E8DCE5] bg-white text-[#1F131B]"
          >
            <LogOut size={18} />
          </button>
        </div>
      </header>

      <main className={`mx-auto max-w-2xl px-3 pt-4 sm:px-4 ${cartCount > 0 && destination ? "pb-32" : "pb-10"}`}>
        {error && (
          <p role="alert" className="mb-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm font-semibold text-red-700">
            {error}
          </p>
        )}

        {!restaurant.is_open && (
          <p role="alert" className="mb-3 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-3 text-sm font-bold text-amber-900">
            Restaurant is currently closed. New orders are paused.
          </p>
        )}

        {loading ? (
          <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4" aria-busy="true">
            {Array.from({ length: 8 }, (_, index) => (
              <div key={index} className="h-24 animate-pulse rounded-2xl border border-[#E8DCE5] bg-white" />
            ))}
          </div>
        ) : !destination ? (
          <div className="space-y-5">
            <section>
              <p className="mb-2.5 text-xs font-extrabold uppercase tracking-wide text-[#63545E]">
                Quick Counter Orders
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setDestination({ orderType: "takeaway" });
                    setVehicleNo("");
                    setGuestName("");
                  }}
                  className="flex min-h-[60px] items-center justify-center gap-2 rounded-2xl bg-[#4D7C0F] px-3 py-3 text-sm font-extrabold text-white shadow-sm active:scale-[0.98]"
                >
                  <ShoppingBag size={18} />
                  + {t(lang, "newParcel")}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDestination({ orderType: "car_dine_in" });
                    setVehicleNo("");
                    setGuestName("");
                  }}
                  className="flex min-h-[60px] items-center justify-center gap-2 rounded-2xl bg-[#6B214F] px-3 py-3 text-sm font-extrabold text-white shadow-sm active:scale-[0.98]"
                >
                  <Car size={18} />
                  + {t(lang, "newCarOrder")}
                </button>
              </div>
            </section>

            {quickOrders.length > 0 && (
              <section>
                <p className="mb-2.5 text-xs font-extrabold uppercase tracking-wide text-[#63545E]">
                  Active Parcel &amp; Car Tokens ({quickOrders.length})
                </p>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {quickOrders.map((order) => {
                    const isCar = order.order_type === "car_dine_in";
                    return (
                      <button
                        key={order.id}
                        type="button"
                        onClick={() => setDestination({ orderType: order.order_type, session: order })}
                        className={`min-h-[82px] rounded-2xl border-2 bg-white p-3 text-left shadow-card active:scale-[0.98] ${
                          isCar ? "border-[#6B214F]" : "border-[#4D7C0F]"
                        }`}
                      >
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold text-white ${
                            isCar ? "bg-[#6B214F]" : "bg-[#4D7C0F]"
                          }`}
                        >
                          {isCar ? <Car size={11} /> : <ShoppingBag size={11} />}
                          {order.token_no}
                        </span>
                        {order.vehicle_no && (
                          <p className="mt-1 truncate font-mono text-xs font-black text-[#6B214F]">
                            {order.vehicle_no}
                          </p>
                        )}
                        <p className="mt-1 font-mono text-base font-black text-[#1F131B] tabular-nums">
                          {R(order.runningTotal)}
                        </p>
                        <p className="text-[11px] font-semibold text-[#63545E]">
                          {order.roundCount} round{order.roundCount !== 1 ? "s" : ""}
                          {order.status === "bill_requested" ? " • Bill Req." : ""}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            <section>
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <p className="text-xs font-extrabold uppercase tracking-wide text-[#63545E]">
                  {t(lang, "tables")} ({tables.length})
                </p>
                <div className="flex items-center gap-2 text-[10px] font-bold text-[#63545E]">
                  <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[#16A34A]" />{t(lang, "free")}</span>
                  <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[#D97706]" />{t(lang, "occupied")}</span>
                  <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-rose-600" />{t(lang, "billReqShort")}</span>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
                {tables.map((table) => {
                  const isBill = table.status === "bill_requested";
                  const isOcc = table.status === "occupied";
                  const borderCls = isBill
                    ? "border-rose-600 bg-rose-50"
                    : isOcc
                      ? "border-[#D97706] bg-amber-50/60"
                      : "border-[#16A34A] bg-white";
                  const badgeCls = isBill
                    ? "bg-rose-600 text-white"
                    : isOcc
                      ? "bg-amber-200 text-amber-900"
                      : "bg-emerald-100 text-emerald-800";
                  const label = isBill ? t(lang, "billReqShort") : isOcc ? t(lang, "occupied") : t(lang, "free");
                  return (
                    <motion.button
                      key={table.id}
                      type="button"
                      whileTap={{ scale: 0.96 }}
                      onClick={() => setDestination({ orderType: "dine_in", table })}
                      className={`flex min-h-[96px] flex-col items-start justify-between rounded-2xl border-2 p-3 text-left shadow-card ${borderCls}`}
                    >
                      <span className="font-mono text-lg font-black leading-none text-[#1F131B]">
                        #{pad(table.table_number)}
                      </span>
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${badgeCls}`}>
                        {label}
                      </span>
                      <span className="font-mono text-xs font-bold text-[#63545E] tabular-nums">
                        {table.roundCount > 0 ? R(table.runningTotal) : `${table.capacity} seats`}
                      </span>
                    </motion.button>
                  );
                })}
              </div>
            </section>
          </div>
        ) : (
          <div className="space-y-3">
            {destination.orderType === "car_dine_in" && !destination.session && (
              <div className="rounded-2xl border border-[#E8DCE5] bg-white p-3">
                <label className="block text-xs font-bold text-[#63545E]">
                  Vehicle No. (optional)
                  <input
                    type="text"
                    maxLength={20}
                    value={vehicleNo}
                    onChange={(event) => setVehicleNo(event.target.value.toUpperCase())}
                    placeholder="e.g. MP09AB1234"
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-[#E8DCE5] bg-[#FAF6F9] px-3 font-mono text-sm font-bold uppercase text-[#1F131B] outline-none focus:border-[#6B214F] focus:bg-white"
                  />
                </label>
              </div>
            )}

            {currentSessionId && (
              <button
                type="button"
                disabled={busy}
                onClick={requestBill}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3 text-sm font-extrabold text-rose-700"
              >
                <Receipt size={16} />
                Request Bill for {destinationTitle}
              </button>
            )}

            <div className="sticky top-[69px] z-20 -mx-3 space-y-2 border-b border-[#E8DCE5] bg-[#FAF6F9]/95 px-3 pb-2.5 pt-1 backdrop-blur-md sm:-mx-4 sm:px-4">
              <div className="flex items-center gap-2">
                <div className="relative min-w-0 flex-1">
                  <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#63545E]" />
                  <input
                    type="text"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder={`${t(lang, "searchDishes")}…`}
                    className="min-h-[44px] w-full rounded-xl border border-[#E8DCE5] bg-white pl-9 pr-3 text-sm outline-none focus:border-[#6B214F]"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setVegOnly((prev) => !prev)}
                  aria-pressed={vegOnly}
                  className={`flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border px-3 text-xs font-extrabold ${
                    vegOnly
                      ? "border-[#16A34A] bg-emerald-50 text-[#16A34A]"
                      : "border-[#E8DCE5] bg-white text-[#63545E]"
                  }`}
                >
                  <VegMark veg />
                  {t(lang, "veg")}
                </button>
              </div>
              <div className="flex gap-2 overflow-x-auto pb-0.5 hide-scrollbar">
                {categories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`min-h-[40px] shrink-0 rounded-full border px-3.5 text-xs font-extrabold ${
                      category === cat
                        ? "border-[#6B214F] bg-[#6B214F] text-white"
                        : "border-[#E8DCE5] bg-white text-[#63545E]"
                    }`}
                  >
                    {catLabel(cat)}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2.5">
              {filteredMenu.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-[#E8DCE5] bg-white py-10 text-center text-sm text-[#63545E]">
                  No available dishes match your filters.
                </p>
              ) : (
                filteredMenu.map((item) => {
                  const selectedPortion = item.has_half_portion
                    ? portionById[item.id] || "full"
                    : "full";
                  const price =
                    selectedPortion === "half" ? Number(item.price_half) : Number(item.price_full);
                  const hasModifiers = (item.item_modifiers?.length || 0) > 0;
                  const key = keyFor(item.id, selectedPortion);
                  const qty = hasModifiers ? totalInCartForItem(item.id) : (cart[key]?.qty || 0);
                  const noteOpen = openNoteKey === key;

                  return (
                    <div
                      key={item.id}
                      className="rounded-2xl border border-[#E8DCE5] bg-white p-3.5 shadow-card"
                    >
                      <div className="flex items-start gap-2.5">
                        <div className="pt-0.5"><VegMark veg={item.is_veg} /></div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="font-extrabold text-[#1F131B]">{getDishName(item, lang)}</p>
                            {hasModifiers && (
                              <span className="rounded-full border border-[#E8DCE5] bg-[#FDF2F8] px-2 py-0.5 text-[10px] font-extrabold text-[#6B214F]">
                                {t(lang, "customize")}
                              </span>
                            )}
                            {item.daily_stock_limit !== null &&
                              item.daily_stock_remaining >= 1 &&
                              item.daily_stock_remaining <= 5 && (
                                <span className="rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-extrabold text-amber-800">
                                  {t(lang, "onlyLeft", item.daily_stock_remaining)}
                                </span>
                              )}
                          </div>
                          <p className="mt-0.5 font-mono text-sm font-bold text-[#6B214F] tabular-nums">
                            {R(price)}
                          </p>
                        </div>
                        {hasModifiers ? (
                          <button
                            type="button"
                            disabled={
                              item.daily_stock_limit !== null &&
                              item.daily_stock_remaining !== null &&
                              qty >= item.daily_stock_remaining
                            }
                            onClick={() =>
                              setCustomizingDish({
                                dish: {
                                  id: item.id,
                                  name: item.name,
                                  name_hi: item.name_hi || "",
                                  hasHalf: item.has_half_portion,
                                  half: item.price_half,
                                  full: item.price_full,
                                  modifiers: item.item_modifiers || [],
                                },
                                initialPortion: selectedPortion,
                              })
                            }
                            className="inline-flex min-h-[44px] items-center gap-1 rounded-xl bg-[#6B214F] px-4 text-sm font-extrabold text-white active:scale-[0.97] disabled:opacity-40"
                          >
                            <Plus size={16} /> {qty > 0 ? `ADD (${qty})` : "ADD"}
                          </button>
                        ) : (
                        <AnimatePresence mode="wait" initial={false}>
                          {qty === 0 ? (
                            <motion.button
                              key="add"
                              type="button"
                              initial={{ scale: 0.9, opacity: 0 }}
                              animate={{ scale: 1, opacity: 1 }}
                              exit={{ scale: 0.9, opacity: 0 }}
                              onClick={() => adjust(item, selectedPortion, 1)}
                              className="inline-flex min-h-[44px] items-center gap-1 rounded-xl bg-[#6B214F] px-4 text-sm font-extrabold text-white active:scale-[0.97]"
                            >
                              <Plus size={16} /> ADD
                            </motion.button>
                          ) : (
                            <motion.div
                              key="stepper"
                              initial={{ scale: 0.9, opacity: 0 }}
                              animate={{ scale: 1, opacity: 1 }}
                              exit={{ scale: 0.9, opacity: 0 }}
                              className="inline-flex min-h-[44px] items-center gap-1 rounded-xl bg-[#6B214F] px-1 text-white"
                            >
                              <button
                                type="button"
                                aria-label="Remove one"
                                onClick={() => adjust(item, selectedPortion, -1)}
                                className="flex h-10 w-10 items-center justify-center"
                              >
                                <Minus size={16} />
                              </button>
                              <span className="w-6 text-center font-mono text-sm font-black tabular-nums">
                                {qty}
                              </span>
                              <button
                                type="button"
                                aria-label="Add one"
                                disabled={
                                  item.daily_stock_limit !== null &&
                                  item.daily_stock_remaining !== null &&
                                  totalInCartForItem(item.id) >= item.daily_stock_remaining
                                }
                                onClick={() => adjust(item, selectedPortion, 1)}
                                className="flex h-10 w-10 items-center justify-center disabled:opacity-40"
                              >
                                <Plus size={16} />
                              </button>
                            </motion.div>
                          )}
                        </AnimatePresence>
                        )}
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-center gap-2">
                        {item.has_half_portion && (
                          <div className="inline-flex rounded-xl border border-[#E8DCE5] bg-[#FAF6F9] p-0.5 text-xs font-bold">
                            {["half", "full"].map((p) => (
                              <button
                                key={p}
                                type="button"
                                onClick={() =>
                                  setPortionById((prev) => ({ ...prev, [item.id]: p }))
                                }
                                className={`min-h-[36px] rounded-lg px-3 ${
                                  selectedPortion === p
                                    ? "bg-white text-[#6B214F] shadow-sm"
                                    : "text-[#63545E]"
                                }`}
                              >
                                {p === "half" ? t(lang, "half") : t(lang, "full")}
                              </button>
                            ))}
                          </div>
                        )}
                        {qty > 0 && (
                          <button
                            type="button"
                            onClick={() => setOpenNoteKey(noteOpen ? null : key)}
                            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#E8DCE5] bg-[#FAF6F9] px-2.5 text-xs font-bold text-[#63545E]"
                          >
                            <MessageSquarePlus size={14} />
                            {itemNotes[key] ? "Edit Note" : "Kitchen Note"}
                          </button>
                        )}
                      </div>

                      {noteOpen && qty > 0 && (
                        <input
                          type="text"
                          maxLength={120}
                          value={itemNotes[key] || ""}
                          onChange={(event) =>
                            setItemNotes((prev) => ({ ...prev, [key]: event.target.value }))
                          }
                          placeholder="e.g. Less spicy, no onion"
                          className="mt-2 min-h-[40px] w-full rounded-xl border border-[#E8DCE5] bg-[#FAF6F9] px-3 text-xs text-[#1F131B] outline-none focus:border-[#6B214F] focus:bg-white"
                        />
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </main>

      <AnimatePresence>
        {destination && cartCount > 0 && !drawerOpen && (
          <motion.div
            initial={{ y: 80, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 80, opacity: 0 }}
            className="fixed inset-x-0 bottom-0 z-40 mx-auto max-w-2xl p-3"
          >
            <button
              type="button"
              onClick={() => { setDrawerOpen(true); void loadBootstrap(slug, true); }}
              className="flex min-h-[56px] w-full items-center justify-between rounded-2xl bg-[#1F131B] px-4 py-3 text-white shadow-2xl"
            >
              <span className="flex items-center gap-2 font-bold">
                <ShoppingBag size={18} />
                <span className="font-mono tabular-nums">{cartCount}</span> item{cartCount !== 1 ? "s" : ""} ·{" "}
                <span className="font-mono tabular-nums">{R(cartSubtotal)}</span>
              </span>
              <span className="rounded-xl bg-[#6B214F] px-3.5 py-2 text-xs font-extrabold">
                {t(lang, "reviewOrder")}
              </span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {drawerOpen && destination && (
          <div className="fixed inset-0 z-50">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => !busy && setDrawerOpen(false)}
              className="absolute inset-0 bg-black/55 backdrop-blur-sm"
            />
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 32, stiffness: 320 }}
              className="absolute inset-x-0 bottom-0 mx-auto max-h-[88vh] max-w-2xl overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-black text-[#1F131B]">{destinationTitle}</h2>
                  <p className="text-xs font-semibold text-[#63545E]">Review order before firing to KDS</p>
                </div>
                <button
                  type="button"
                  aria-label="Close"
                  onClick={() => setDrawerOpen(false)}
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-[#E8DCE5]"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="mt-3 divide-y divide-[#F0E7ED]">
                {cartLines.map((line) => (
                  <div key={line.key} className="flex items-start justify-between gap-2 py-2.5 text-sm">
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-[#1F131B]">
                        {line.quantity} × {line.name}
                        <span className="ml-1.5 rounded bg-[#FAF6F9] px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#63545E]">
                          {line.portion}
                        </span>
                      </p>
                      {line.modifiers?.length > 0 && (
                        <div className="mt-1 flex flex-wrap gap-1">
                          {line.modifiers.map((m) => (
                            <span
                              key={m.id || m.label}
                              className="rounded-md border border-[#E8DCE5] bg-[#FDF2F8] px-1.5 py-0.5 text-[10px] font-bold text-[#6B214F]"
                            >
                              {m.label}{Number(m.extra_price) > 0 ? ` +₹${Number(m.extra_price).toFixed(0)}` : ""}
                            </span>
                          ))}
                        </div>
                      )}
                      {line.note && (
                        <p className="mt-0.5 text-xs font-semibold text-[#6B214F]">
                          Note: {line.note}
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <div className="inline-flex items-center rounded-lg border border-[#E8DCE5] bg-[#FAF6F9] text-[#6B214F]">
                        <button type="button" aria-label="Remove one" onClick={() => adjustByKey(line.key, -1)} className="p-1.5"><Minus size={13} /></button>
                        <span className="w-4 text-center font-mono text-xs font-black">{line.quantity}</span>
                        <button type="button" aria-label="Add one" onClick={() => adjustByKey(line.key, 1)} className="p-1.5"><Plus size={13} /></button>
                      </div>
                      <span className="w-16 text-right font-mono font-bold text-[#1F131B] tabular-nums">
                        {R2(line.unitPrice * line.quantity)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              <label className="mt-3 block text-xs font-bold text-[#63545E]">
                Order kitchen note (optional)
                <input
                  type="text"
                  maxLength={300}
                  value={overallNote}
                  onChange={(event) => setOverallNote(event.target.value)}
                  placeholder="e.g. Serve starters first"
                  className="mt-1 min-h-[42px] w-full rounded-xl border border-[#E8DCE5] bg-[#FAF6F9] px-3 text-sm text-[#1F131B] outline-none focus:border-[#6B214F] focus:bg-white"
                />
              </label>

              <div className="mt-4 flex items-center justify-between border-t border-dashed border-[#E8DCE5] pt-3 text-sm">
                <span className="font-semibold text-[#63545E]">
                  Est. total incl. {gstRate}% GST
                </span>
                <span className="font-mono text-xl font-black text-[#1F131B] tabular-nums">
                  {R2(cartTotalEstimate)}
                </span>
              </div>

              <div className="mt-4 space-y-2">
                <button
                  type="button"
                  disabled={busy || !cartLines.length || !restaurant.is_open}
                  onClick={sendOrder}
                  className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#6B214F] px-4 text-base font-extrabold text-white shadow-md transition hover:bg-[#50163B] disabled:opacity-50"
                >
                  <ChefHat size={19} />
                  {busy ? t(lang, "sending") : t(lang, "punchOrder")}
                </button>
                {currentSessionId && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={requestBill}
                    className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl border border-rose-300 bg-rose-50 px-4 text-sm font-extrabold text-rose-700"
                  >
                    <Receipt size={17} />
                    {t(lang, "requestBill")}
                  </button>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {customizingDish && (
        <ModifierPickerSheet
          dish={customizingDish.dish}
          initialPortion={customizingDish.initialPortion}
          lang={lang}
          onClose={() => setCustomizingDish(null)}
          onConfirm={({ dish, portion, modifiers }) => {
            const fullItem = menu.find((entry) => entry.id === dish.id);
            if (fullItem) {
              adjust(fullItem, portion, 1, modifiers);
            }
            setCustomizingDish(null);
          }}
        />
      )}

      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="pointer-events-none fixed inset-x-0 top-20 z-[70] flex justify-center px-4"
          >
            <div className="flex items-center gap-2 rounded-2xl bg-[#4D7C0F] px-4 py-3 text-sm font-bold text-white shadow-xl">
              <CheckCircle2 size={18} />
              {toast}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
