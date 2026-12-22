"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Search, Receipt, ShoppingBag, Plus, Minus, X, ArrowRight, ArrowLeft, CheckCircle2, ChefHat, Flame, Sparkles, CreditCard, Banknote, FileText, RefreshCw, Loader2, ShieldCheck, Lock } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import useLiveSync from "../hooks/useLiveSync";
import { downloadGstInvoicePdf } from "../lib/invoicePdf";
import ReceiptActionsBar from "./receipts/ReceiptActionsBar";
import DishThumbnail from "./DishThumbnail";
import ModifierPickerSheet from "./ModifierPickerSheet";
import LanguageToggle from "./LanguageToggle";
import { modifierCartKey } from "../lib/modifier-keys";
import {
  getStoredLang,
  setStoredLang,
  normalizeLang,
  getDishName,
  getDishCategory,
  getDishDescription,
  matchesDishQuery,
  t,
} from "../lib/i18n";

const R = (n) => "₹" + Number(n).toLocaleString("en-IN", { maximumFractionDigits: 0 });
const R2 = (n) => "₹" + Number(n).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const VegMark = ({ veg }) => <span className={`inline-flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[3px] border-2 ${veg ? "border-[#16A34A]" : "border-red-600"}`}><span className={`h-2 w-2 ${veg ? "rounded-sm bg-[#16A34A]" : "bg-red-600 [clip-path:polygon(50%_0,0_100%,100%_100%)]"}`} /></span>;
const CHIPS = ["Less Spicy", "Extra Butter", "No Onion/Garlic", "Serve Hot Together"];
let razorpayScriptPromise;

function loadRazorpayCheckout() {
  if (typeof window === "undefined") return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);
  if (!razorpayScriptPromise) {
    razorpayScriptPromise = new Promise((resolve) => {
      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.async = true;
      script.onload = () => resolve(Boolean(window.Razorpay));
      script.onerror = () => {
        razorpayScriptPromise = null;
        resolve(false);
      };
      document.body.appendChild(script);
    });
  }
  return razorpayScriptPromise;
}

function App() {
  const router = useRouter();
  const [view, setView] = useState("menu");
  const [lang, setLang] = useState("en");
  const [browseMode, setBrowseMode] = useState(false);
  const [savedCheckInUrl, setSavedCheckInUrl] = useState("");
  const [noContext, setNoContext] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [rounds, setRounds] = useState([]);
  const [menu, setMenu] = useState([]);
  const [menuLoading, setMenuLoading] = useState(true);
  const [categories, setCategories] = useState(["All"]);
  const [sessionId, setSessionId] = useState("");
  const [tableNumber, setTableNumber] = useState("");
  const [restaurantSlug, setRestaurantSlug] = useState("");
  const [restaurantName, setRestaurantName] = useState("TableTap");
  const [gstin, setGstin] = useState("");
  const [restaurantInfo, setRestaurantInfo] = useState({});
  const [invoice, setInvoice] = useState(null);
  const [gstRate, setGstRate] = useState(5);
  const [sessionStatus, setSessionStatus] = useState("active");
  const [serverBill, setServerBill] = useState({ subtotal: 0, cgst: 0, sgst: 0, grandTotal: 0 });
  const [pageError, setPageError] = useState("");
  const [sessionClosed, setSessionClosed] = useState(false);
  const [closedReason, setClosedReason] = useState("");
  const [cart, setCart] = useState({});
  const [por, setPor] = useState({});
  const [customizingDish, setCustomizingDish] = useState(null);
  const [drawer, setDrawer] = useState(false);
  const [note, setNote] = useState("");
  const [q, setQ] = useState(""), [vegOnly, setVegOnly] = useState(false), [best, setBest] = useState(false), [cat, setCat] = useState("All");
  const [toast, setToast] = useState("");
  const [pay, setPay] = useState(null);
  const [upi, setUpi] = useState(false), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  const [onlineUnavailable, setOnlineUnavailable] = useState(false);
  const [rcpt, setRcpt] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const modeParam = params.get("mode");
    const viewParam = params.get("view");
    const vegParam = params.get("veg");
    const paramSessionId = params.get("sessionId");
    const paramTable = params.get("table");
    const paramSlug = params.get("slug");

    let storedSessionId = "";
    let storedTable = "";
    let storedSlug = "";
    let storedCheckIn = "";
    let storedVeg = "";
    try {
      storedSessionId = localStorage.getItem("tabletap_session_id") || "";
      storedTable = localStorage.getItem("tabletap_table_number") || "";
      storedSlug = localStorage.getItem("tabletap_restaurant_slug") || "";
      storedCheckIn = localStorage.getItem("tabletap_checkin_url") || "";
      storedVeg = localStorage.getItem("tabletap_veg_only") || "";
    } catch {
      // Ignore storage errors in private browsers.
    }

    const isExplicitBrowse = modeParam === "browse";
    const resolvedSessionId = isExplicitBrowse ? "" : (paramSessionId || storedSessionId);
    const resolvedTable = paramTable || storedTable;
    const resolvedSlug = paramSlug || storedSlug;

    if (vegParam === "1" || (!vegParam && storedVeg === "1")) {
      setVegOnly(true);
    }
    if (viewParam === "bill" && resolvedSessionId) {
      setView("bill");
    }
    if (storedCheckIn) {
      setSavedCheckInUrl(storedCheckIn);
    }
    const urlLang = params.get("lang");
    setLang(urlLang ? normalizeLang(urlLang) : getStoredLang());

    if (!resolvedSessionId && !resolvedSlug) {
      setNoContext(true);
      setMenuLoading(false);
      router.replace("/checkin");
      return;
    }

    setSessionId(resolvedSessionId);
    setTableNumber(resolvedTable);
    setRestaurantSlug(resolvedSlug);
    setBrowseMode(isExplicitBrowse || !resolvedSessionId);
    setNoContext(false);
  }, [router]);

  const loadMenu = useCallback((slug) => {
    if (!slug) return Promise.resolve();
    return fetch(`/api/menu/${encodeURIComponent(slug)}`, { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Could not load the menu.");
        const items = data.menuItems;
        setMenu(items.map((item) => ({
          id: item.id,
          name: item.name,
          name_hi: item.name_hi || "",
          veg: item.is_veg,
          cat: item.category,
          category_hi: item.category_hi || "",
          best: item.is_bestseller,
          half: item.has_half_portion ? Number(item.price_half) : null,
          full: Number(item.price_full),
          desc: item.description || "",
          description_hi: item.description_hi || "",
          imageUrl: item.image_url || "",
          sold: !item.is_available,
          stockLimit: item.daily_stock_limit ?? null,
          stockRemaining: item.daily_stock_remaining ?? null,
          modifiers: (item.item_modifiers || []).map((mod) => ({
            id: mod.id,
            label: mod.label,
            extra_price: Number(mod.extra_price || 0),
          })),
        })));
        setCategories(["All", ...new Set(items.map((item) => item.category))]);
        setRestaurantName(data.restaurant.name);
        setGstin(data.restaurant.gstin || "");
        setRestaurantInfo(data.restaurant);
        setGstRate(Number(data.restaurant.gst_rate) || 5);
        setMenuLoading(false);
      })
      .catch((error) => { setPageError(error.message); setMenuLoading(false); });
  }, []);

  useEffect(() => {
    if (!restaurantSlug) return;
    void loadMenu(restaurantSlug);
  }, [restaurantSlug, loadMenu]);

  useEffect(() => { const i = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(i); }, []);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(""), 3000); return () => clearTimeout(t); }, [toast]);

  const clearStoredSession = useCallback((closedSessionId) => {
    try {
      localStorage.removeItem("tabletap_session_id");
      localStorage.removeItem("tabletap_cart");
      sessionStorage.removeItem("tabletap_session_id");
      sessionStorage.removeItem("tabletap_cart");
      if (closedSessionId) {
        localStorage.removeItem(`tabletap_cart_${closedSessionId}`);
        sessionStorage.removeItem(`tabletap_cart_${closedSessionId}`);
      }
    } catch {
      // Ignore storage access errors in private/restricted browsers.
    }
  }, []);

  const isSessionClosedMessage = (message) =>
    /active table session|no longer has that active session|session not found|session.*(closed|settled|expired)/i.test(
      String(message || ""),
    );

  const handleSessionClosed = useCallback((message) => {
    setSessionClosed(true);
    setClosedReason(
      message || "This table bill has already been settled or closed.",
    );
    clearStoredSession(sessionId);
    setSessionId("");
    setCart({});
    setDrawer(false);
    setUpi(false);
    setBusy(false);
    setPageError("");
    setErr("");
  }, [clearStoredSession, sessionId]);

  const checkInUrl =
    savedCheckInUrl ||
    (restaurantSlug && tableNumber
      ? `/r/${encodeURIComponent(restaurantSlug)}/t/${encodeURIComponent(tableNumber)}`
      : tableNumber
        ? `/checkin?table=${encodeURIComponent(tableNumber)}${restaurantSlug ? `&slug=${encodeURIComponent(restaurantSlug)}` : ""}`
        : `/checkin${restaurantSlug ? `?slug=${encodeURIComponent(restaurantSlug)}` : ""}`);

  const receiveBill = useCallback((data) => {
    if (data.restaurant.slug) {
      setRestaurantSlug(data.restaurant.slug);
      localStorage.setItem("tabletap_restaurant_slug", data.restaurant.slug);
    }
    setRestaurantName(data.restaurant.name);
    setGstin(data.restaurant.gstin || "");
    setRestaurantInfo(data.restaurant);
    setGstRate(Number(data.bill.gstRate) || 5);
    setTableNumber(data.table.table_number);
    setSessionStatus(data.session.status);
    setServerBill(data.bill);
    setInvoice(data.invoice || null);
    setRounds(data.rounds.map((round) => ({
      id: round.id,
      n: round.round_number,
      status: round.status,
      createdAt: new Date(round.created_at).getTime(),
      note: round.kitchen_notes || "",
      items: round.order_items.map((item) => ({
        name: item.item_name,
        veg: item.is_veg,
        portion: item.portion === "half" ? "Half" : item.portion === "full" ? "Full" : null,
        p: Number(item.unit_price),
        q: item.quantity,
        modifiers: Array.isArray(item.selected_modifiers) ? item.selected_modifiers : [],
      })),
    })));
    if (data.invoice?.payment_status === "paid") {
      const savedInvoice = {
        ...data.invoice,
        paid_at: data.invoice.paid_at ? new Date(data.invoice.paid_at) : new Date(data.invoice.created_at),
      };
      setPay({ mode: "paid", inv: data.invoice.invoice_number, at: savedInvoice.paid_at, via: data.invoice.payment_method });
    } else if (data.session.status === "closed" || data.session.status === "cancelled") {
      handleSessionClosed("This table session has already been closed.");
      return;
    } else {
      setPay(null);
    }
    setPageError("");
  }, [handleSessionClosed]);

  useLiveSync(
    !browseMode && sessionId && !sessionClosed ? `/api/sessions/${encodeURIComponent(sessionId)}/bill` : null,
    receiveBill,
    (syncError) => {
      const msg = syncError?.message || "";
      if (/HTTP 404|HTTP 409/.test(msg) || isSessionClosedMessage(msg)) {
        handleSessionClosed("This table bill has already been settled or closed.");
        return;
      }
      setPageError(msg);
    },
    { intervalMs: 12000, enabled: !browseMode && Boolean(sessionId) && !sessionClosed && (view === "bill" || sessionStatus !== "paid") },
  );

  const locked = browseMode || sessionClosed || sessionStatus === "paid" || (pay && pay.mode === "paid");
  const billRequested = sessionStatus === "bill_requested";
  const key = (id, p, modIds = []) => modifierCartKey(id, p || "full", modIds);
  const totalInCartForDish = (dishId) =>
    Object.values(cart).reduce((sum, entry) => {
      const id = typeof entry === "number" ? null : entry?.dishId;
      return id === dishId ? sum + Number(entry.qty || 0) : sum;
    }, 0);
  const addWithModifiers = (d, p, delta, selectedModifiers = []) => {
    if (locked || !d) return;
    const modIds = selectedModifiers.map((mod) => mod.id);
    const k = key(d.id, p || "full", modIds);
    if (delta > 0 && d.stockLimit !== null && d.stockRemaining !== null) {
      if (totalInCartForDish(d.id) + delta > d.stockRemaining) {
        setToast(`Only ${d.stockRemaining} left for ${d.name}`);
        return;
      }
    }
    setCart((c) => {
      const next = { ...c };
      const existing = next[k];
      const nextQty = (existing?.qty || 0) + delta;
      if (nextQty <= 0) {
        delete next[k];
      } else {
        const extraTotal = selectedModifiers.reduce((s, m) => s + Number(m.extra_price || 0), 0);
        const basePrice = p === "Half" || p === "half" ? Number(d.half) : Number(d.full);
        next[k] = {
          dishId: d.id,
          portion: p === "Half" || p === "half" ? "Half" : (d.half !== null ? "Full" : null),
          modifiers: selectedModifiers,
          unitPrice: existing?.unitPrice ?? Number((basePrice + extraTotal).toFixed(2)),
          qty: nextQty,
        };
      }
      return next;
    });
  };
  const adjustByKey = (k, delta) => {
    if (locked) return;
    const existing = cart[k];
    if (!existing) return;
    const dish = menu.find((entry) => entry.id === existing.dishId);
    if (!dish) return;
    addWithModifiers(dish, existing.portion || "Full", delta, existing.modifiers || []);
  };
  const lines = Object.entries(cart).flatMap(([k, entry]) => {
    if (!entry || !entry.qty) return [];
    const item = menu.find((m) => m.id === entry.dishId);
    if (!item) return [];
    return [{
      id: entry.dishId,
      name: item.name,
      veg: item.veg,
      portion: entry.portion,
      modifiers: entry.modifiers || [],
      modifierIds: (entry.modifiers || []).map((m) => m.id),
      p: Number(entry.unitPrice),
      q: Number(entry.qty),
      k,
    }];
  });
  const cCount = lines.reduce((s, l) => s + l.q, 0), cSub = lines.reduce((s, l) => s + l.q * l.p, 0);
  const sub = serverBill.subtotal;
  const cg = serverBill.cgst, sg = serverBill.sgst, grand = serverBill.grandTotal;
  const status = (round) => ({ new: "New", preparing: "Preparing", ready: "Ready to Serve", served: "Served", cancelled: "Cancelled" }[round.status] || "New");
  const ago = (round) => { const m = Math.floor((now - round.createdAt) / 60000); return m < 1 ? "Just Now" : m + " min ago"; };

  const list = menu.filter((d) => (cat === "All" || d.cat === cat) && (!vegOnly || d.veg) && (!best || d.best) && matchesDishQuery(d, q));
  const catLabel = (c) => {
    if (c === "All") return t(lang, "all");
    const sample = menu.find((d) => d.cat === c);
    return sample ? getDishCategory(sample, lang) : c;
  };
  const handleLangChange = (nextLang) => {
    setLang(setStoredLang(nextLang));
  };
  const send = async () => {
    if (!lines.length || sessionClosed || locked) return;
    if (!sessionId) { setPageError("Verify a table PIN on the check-in screen before placing an order."); return; }
    setBusy(true);
    try {
      const response = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId,
          kitchenNotes: note.trim(),
          items: lines.map((item) => ({
            menuItemId: item.id,
            portion: (item.portion || "Full").toLowerCase(),
            quantity: item.q,
            modifierIds: item.modifierIds?.length ? item.modifierIds : undefined,
          })),
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        if (response.status === 409 && isSessionClosedMessage(result.error)) {
          handleSessionClosed(result.error);
          return;
        }
        if (response.status === 409) {
          void loadMenu(restaurantSlug);
        }
        throw new Error(result.error || "Could not send this order.");
      }
      setCart({});
      setNote("");
      setDrawer(false);
      void loadMenu(restaurantSlug);
      setToast(`Round ${result.round.round_number} sent to the kitchen!`);
    } catch (error) {
      setPageError(error.message);
    } finally {
      setBusy(false);
    }
  };
  const requestBill = async () => {
    if (sessionClosed || locked) return;
    if (!sessionId) { setPageError("Verify a table PIN before requesting the bill."); return; }
    if (billRequested) return;
    setBusy(true);
    try {
      const response = await fetch(`/api/sessions/${encodeURIComponent(sessionId)}/request-bill`, { method: "POST" });
      const result = await response.json();
      if (!response.ok) {
        if (response.status === 404 || (response.status === 409 && isSessionClosedMessage(result.error))) {
          handleSessionClosed(result.error);
          return;
        }
        throw new Error(result.error || "Could not request the bill.");
      }
      setSessionStatus(result.session.status);
      setUpi(false);
      setToast("Bill requested • Please pay at the counter.");
    } catch (error) {
      setPageError(error.message);
    } finally {
      setBusy(false);
    }
  };
  const payOnline = async () => {
    if (!sessionId) { setErr("Verify a table PIN before paying online."); return; }
    setErr("");
    setOnlineUnavailable(false);
    setBusy(true);
    try {
      const response = await fetch("/api/payments/razorpay/order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId }),
      });
      const order = await response.json();
      if (response.status === 503) setOnlineUnavailable(true);
      if (!response.ok) {
        if (response.status === 404 || (response.status === 409 && isSessionClosedMessage(order.error))) {
          handleSessionClosed(order.error);
          return;
        }
        throw new Error(order.error || "Could not start online payment.");
      }

      const loaded = await loadRazorpayCheckout();
      if (!loaded) throw new Error("Secure checkout could not load. Please request the bill and pay at the counter.");

      const checkout = new window.Razorpay({
        key: order.keyId,
        amount: order.amount,
        currency: order.currency,
        name: order.restaurantName,
        description: `Table #${tableNumber} bill`,
        order_id: order.orderId,
        handler: async (payment) => {
          try {
            const verifyResponse = await fetch("/api/payments/razorpay/verify", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                sessionId,
                razorpay_order_id: payment.razorpay_order_id,
                razorpay_payment_id: payment.razorpay_payment_id,
                razorpay_signature: payment.razorpay_signature,
              }),
            });
            const verified = await verifyResponse.json();
            if (!verifyResponse.ok) throw new Error(verified.error || "Could not verify the Razorpay payment.");
            const paidAt = new Date(verified.invoice.paid_at || Date.now());
            setServerBill({
              subtotal: Number(verified.invoice.subtotal),
              discount: Number(verified.invoice.discount_amount),
              cgst: Number(verified.invoice.cgst_amount),
              sgst: Number(verified.invoice.sgst_amount),
              grandTotal: Number(verified.invoice.grand_total),
            });
            setSessionStatus("paid");
            setInvoice(verified.invoice);
            setPay({ mode: "paid", inv: verified.invoice.invoice_number, at: paidAt, via: "upi_online" });
            setUpi(false);
            setOnlineUnavailable(false);
            setRcpt(true);
            setToast("Payment verified • GST receipt is ready.");
          } catch (verificationError) {
            setErr(verificationError.message || "Could not verify the Razorpay payment.");
            setPageError(verificationError.message || "Could not verify the Razorpay payment.");
          } finally {
            setBusy(false);
          }
        },
        modal: { ondismiss: () => setBusy(false) },
        theme: { color: "#EA580C" },
      });
      checkout.on("payment.failed", (failure) => {
        setErr(failure.error?.description || "Payment did not complete. Try again or pay cash at the counter.");
        setBusy(false);
      });
      checkout.open();
    } catch (paymentError) {
      setErr(paymentError.message || "Could not start online payment.");
      setBusy(false);
    }
  };
  const downloadReceipt = () => {
    try {
      downloadGstInvoicePdf({
        restaurant: restaurantInfo,
        table: { table_number: tableNumber },
        session: { id: sessionId, status: sessionStatus },
        rounds: rounds.map((round) => ({
          round_number: round.n,
          items: round.items.map((item) => ({
            name: item.name,
            portion: item.portion,
            quantity: item.q,
            unit_price: item.p,
          })),
        })),
        invoice,
        bill: serverBill,
      });
    } catch (error) {
      setErr(error.message || "Could not generate the GST receipt PDF.");
      setPageError(error.message || "Could not generate the GST receipt PDF.");
    }
  };
  const reset = () => {
    clearStoredSession(sessionId);
    window.location.href = checkInUrl;
  };
  const lastN = rounds.length;

  if (noContext) {
    return (
      <div className="culinary-grid mx-auto flex min-h-screen max-w-lg items-center justify-center border-x border-[#E8DCE5] bg-canvas p-6 text-center text-ink">
        <div className="w-full rounded-3xl border border-[#E8DCE5] bg-white p-6 shadow-card">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FDF2F8] text-[#6B214F]">
            <Lock size={22} />
          </div>
          <h1 className="mt-4 text-lg font-black text-[#1F131B]">Select Your Table First</h1>
          <p className="mt-1.5 text-sm text-[#63545E]">
            Scan your table QR code or enter your table number to view the menu and order.
          </p>
          <a
            href="/checkin"
            className="mt-5 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#6B214F] px-4 text-sm font-extrabold text-white hover:bg-[#50163B]"
          >
            Go to Table Check-In <ArrowRight size={17} />
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="culinary-grid mx-auto min-h-screen max-w-lg border-x border-[#E8DCE5] bg-canvas text-ink shadow-warm">
      <div className="sticky top-0 z-30 border-b border-[#E8DCE5] bg-[#FAF6F9]/95 backdrop-blur-xl">
        <div className="flex items-center gap-2 px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1.5 truncate font-extrabold leading-tight"><ChefHat size={18} className="text-saffron" />{restaurantName}</p>
            <p className={`mt-0.5 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${browseMode ? "bg-[#FDF2F8] text-[#6B214F]" : billRequested ? "bg-rose-50 text-rose-700" : "bg-emerald-50 text-emerald-700"}`}><ShieldCheck size={12} />{tableNumber ? `${t(lang, "table")} #${tableNumber} • ` : ""}{browseMode ? t(lang, "browseMenuOnly") : sessionStatus === "paid" ? "Paid" : billRequested ? t(lang, "billRequested") : sessionId ? "Active" : "No Session"}</p>
          </div>
          <LanguageToggle lang={lang} onChange={handleLangChange} layoutId="order-lang-pill" />
          {browseMode ? (
            <a href={checkInUrl} className="flex shrink-0 items-center gap-1 rounded-full bg-[#6B214F] px-3 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-[#50163B]">
              <Lock size={13} /> {t(lang, "enterPinCta")}
            </a>
          ) : (
            <button onClick={() => setView(view === "menu" ? "bill" : "menu")} className="relative flex shrink-0 items-center gap-1 rounded-full bg-saffron px-3 py-2 text-xs font-extrabold text-white shadow-md shadow-orange-900/10 sm:text-sm">
              {view === "menu" ? <><Receipt size={15} />{R2(grand)}</> : <><ArrowLeft size={15} />{t(lang, "menu")}</>}
              {lastN > 0 && view === "menu" && <span className="absolute -bottom-2.5 right-2 flex items-center gap-1 rounded-full bg-[#16A34A] px-2 py-0.5 text-[10px] font-bold text-white"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />{lastN} {t(lang, "round")}</span>}
            </button>
          )}
        </div>
        {view === "menu" && (
          <div className="space-y-2 px-4 pb-2 pt-2">
            <div className="relative"><Search size={16} className="absolute left-3 top-3 text-stone-400" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`${t(lang, "searchDishes")}...`} className="w-full rounded-xl border border-[#EAE4DA] bg-white py-2.5 pl-9 pr-3 text-sm outline-none focus:border-saffron focus:ring-2 focus:ring-orange-100" /></div>
            <div className="flex items-center gap-2">
              <button role="switch" aria-checked={vegOnly} onClick={() => setVegOnly(!vegOnly)} className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-bold ${vegOnly ? "border-[#16A34A] bg-emerald-50 text-[#16A34A]" : "border-[#EAE4DA] bg-white text-stone-600"}`}>
                <VegMark veg /> {t(lang, "pureVegOnly")}
                <span className={`relative h-4 w-7 rounded-full ${vegOnly ? "bg-[#16A34A]" : "bg-stone-300"}`}><span className={`absolute top-0.5 h-3 w-3 rounded-full bg-white transition-all ${vegOnly ? "left-3.5" : "left-0.5"}`} /></span>
              </button>
              <button onClick={() => setBest(!best)} aria-pressed={best} className={`flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-bold ${best ? "border-saffron bg-saffron text-white" : "border-[#EAE4DA] bg-white text-stone-600"}`}><Flame size={13} />{t(lang, "bestseller")}</button>
            </div>
            <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 hide-scrollbar">{categories.map((c) => <button key={c} onClick={() => setCat(c)} className={`relative shrink-0 rounded-full px-3.5 py-1.5 text-sm font-bold ${cat === c ? "text-white" : "border border-[#EAE4DA] bg-white text-stone-600"}`}>{cat === c && <motion.span layoutId="order-category" className="absolute inset-0 rounded-full bg-ink" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}<span className="relative">{catLabel(c)}</span></button>)}</div>
          </div>
        )}
        {!browseMode && (
          <div className="grid grid-cols-2 gap-1 border-t border-[#EAE4DA] px-4 py-2">
            {["menu", "bill"].map((item) => <button key={item} onClick={() => setView(item)} className={`relative rounded-xl px-3 py-2.5 text-sm font-extrabold ${view === item ? "text-saffron" : "text-stone-500"}`}>{view === item && <motion.span layoutId="order-view" className="absolute inset-0 rounded-xl bg-orange-50" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}<span className="relative">{item === "menu" ? t(lang, "menu") : `${t(lang, "myBillAndOrders")}${lastN ? ` · ${lastN}` : ""}`}</span></button>)}
          </div>
        )}
      </div>

      {pageError && <p role="alert" className="mx-4 mt-3 rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">{pageError}</p>}
      <AnimatePresence mode="wait">
        {sessionClosed && (
          <motion.section
            key="session-closed"
            initial={{ opacity: 0, y: 14, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.98 }}
            transition={{ duration: 0.24 }}
            className="mx-4 mt-5 rounded-3xl border border-[#E8DCE5] bg-white p-6 text-center shadow-card"
            role="status"
            aria-live="polite"
          >
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FDF2F8] text-[#6B214F]">
              <Lock size={26} />
            </div>
            <h2 className="mt-4 text-xl font-black text-[#1F131B]">{t(lang, "sessionClosedTitle")}</h2>
            <p className="mt-2 text-sm leading-relaxed text-[#63545E]">
              {t(lang, "sessionClosedBody")}
            </p>
            {closedReason && (
              <p className="mt-2 rounded-xl border border-[#E8DCE5] bg-[#FAF6F9] px-3 py-2 text-xs font-semibold text-[#63545E]">
                {closedReason}
              </p>
            )}
            <div className="mt-5 space-y-2.5">
              <button
                type="button"
                onClick={reset}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#6B214F] px-4 py-3 text-sm font-extrabold text-white shadow-md transition hover:bg-[#50163B]"
              >
                <RefreshCw size={17} />
                {t(lang, "startFresh")}
              </button>
              {pay?.mode === "paid" && (
                <button
                  type="button"
                  onClick={() => setRcpt(true)}
                  className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl border border-[#E8DCE5] bg-[#FAF6F9] px-4 py-3 text-sm font-bold text-[#1F131B] transition hover:border-[#6B214F] hover:text-[#6B214F]"
                >
                  <FileText size={16} />
                  {t(lang, "viewLastReceipt")}
                </button>
              )}
            </div>
          </motion.section>
        )}
      </AnimatePresence>
      {!sessionClosed && !browseMode && !sessionId && <p className="mx-4 mt-3 rounded-xl bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900">Please <a href={checkInUrl} className="underline">verify your table PIN</a> before ordering.</p>}

      {!sessionClosed && view === "menu" && (
        <main className="space-y-3 px-4 pb-32 pt-3">
          {!browseMode && locked && <p className="rounded-xl bg-emerald-50 p-3 text-center text-sm font-semibold text-[#16A34A]">This bill is paid. Start a new session to order again.</p>}
          {menuLoading && Array.from({ length: 4 }, (_, index) => <div key={index} className="rounded-2xl border border-[#EAE4DA] bg-white p-4"><div className="skeleton h-4 w-2/5 rounded-full" /><div className="skeleton mt-3 h-3 w-4/5 rounded-full" /><div className="mt-4 flex justify-between"><div className="skeleton h-4 w-16 rounded-full" /><div className="skeleton h-9 w-20 rounded-xl" /></div></div>)}
          {!menuLoading && list.length === 0 && <p className="py-12 text-center text-stone-500">{menu.length ? t(lang, "noMatchingDishes") : "The menu is not available yet."}</p>}
          {list.map((d, index) => {
            const hp = d.half !== null, p = hp ? por[d.id] || "Full" : null, price = p === "Half" ? d.half : d.full;
            const hasModifiers = (d.modifiers?.length || 0) > 0;
            const dishTotalQty = totalInCartForDish(d.id);
            const qty = hasModifiers ? dishTotalQty : (cart[key(d.id, p || "full")]?.qty || 0);
            const other = hp && !hasModifiers ? (cart[key(d.id, p === "Half" ? "Full" : "Half")]?.qty || 0) : 0;
            const displayName = getDishName(d, lang);
            const displayDesc = getDishDescription(d, lang);
            return (
              <motion.article key={d.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.28, delay: Math.min(index * 0.035, 0.24) }} whileHover={{ y: -2 }} className={`rounded-2xl border border-[#E8DCE5] bg-white p-3.5 shadow-card/50 sm:p-4 ${d.sold ? "opacity-75" : ""}`}>
                <div className="flex items-start gap-3">
                  <DishThumbnail
                    src={d.imageUrl}
                    alt={displayName}
                    className="h-20 w-20 sm:h-24 sm:w-24"
                    iconSize={24}
                    soldOut={d.sold}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <VegMark veg={d.veg} />
                      <p className="font-extrabold leading-snug text-[#1F131B]">{displayName}</p>
                      {d.best && <span className="flex items-center gap-0.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-black text-amber-800"><Sparkles size={10} />{t(lang, "bestseller")}</span>}
                      {!d.sold && d.stockLimit !== null && d.stockRemaining >= 1 && d.stockRemaining <= 5 && <span className="rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-extrabold text-amber-800">{t(lang, "onlyLeft", d.stockRemaining)}</span>}
                    </div>
                    {displayDesc && <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#63545E]">{displayDesc}</p>}
                    <div className="mt-1.5 flex flex-wrap items-center gap-2">
                      <p className="font-mono text-base font-extrabold tabular-nums text-[#1F131B]">{R(price)}</p>
                      {hasModifiers && !d.sold && (
                        <span className="rounded-full border border-[#E8DCE5] bg-[#FDF2F8] px-2 py-0.5 text-[10px] font-extrabold text-[#6B214F]">
                          {t(lang, "customize")}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {hp && <div className="flex rounded-full border border-[#E8DCE5] bg-[#FAF6F9] p-0.5">{["Half", "Full"].map((x) => <button key={x} disabled={d.sold} onClick={() => setPor({ ...por, [d.id]: x })} className={`relative min-h-[34px] rounded-full px-3 py-1 text-xs font-bold ${p === x ? "text-[#6B214F]" : "text-[#63545E]"}`}>{p === x && <motion.span layoutId={`portion-${d.id}`} className="absolute inset-0 rounded-full bg-white shadow-sm" />}<span className="relative">{x === "Half" ? t(lang, "half") : t(lang, "full")}</span></button>)}</div>}
                  <div className="ml-auto">
                    {browseMode ? (
                      <span className="inline-flex min-h-[36px] items-center rounded-xl border border-[#E8DCE5] bg-[#FAF6F9] px-3 text-xs font-bold text-[#63545E]">
                        {t(lang, "browseModeHint").split(".")[0]}
                      </span>
                    ) : d.sold ? <button disabled className="min-h-[40px] rounded-xl bg-stone-200 px-4 py-2 text-sm font-bold text-stone-500">{t(lang, "soldOut")}</button>
                      : hasModifiers ? (
                        <button
                          type="button"
                          disabled={locked || (d.stockLimit !== null && d.stockRemaining !== null && dishTotalQty >= d.stockRemaining)}
                          onClick={() => setCustomizingDish({ dish: d, initialPortion: p || "Full" })}
                          className="flex min-h-[40px] items-center gap-1 rounded-xl bg-[#6B214F] px-4 py-2 text-sm font-extrabold text-white shadow-sm disabled:opacity-40"
                        >
                          <Plus size={16} />{qty > 0 ? `${t(lang, "add")} (${qty})` : t(lang, "add")}
                        </button>
                      )
                      : <AnimatePresence mode="wait" initial={false}>{qty === 0
                        ? <motion.button key="add" initial={{ opacity: 0, scale: 0.85 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.8 }} disabled={locked} onClick={() => addWithModifiers(d, p, 1, [])} className="flex min-h-[40px] items-center gap-1 rounded-xl bg-[#6B214F] px-4 py-2 text-sm font-extrabold text-white shadow-sm disabled:opacity-40"><Plus size={16} />{t(lang, "add")}</motion.button>
                        : <motion.div key="quantity" initial={{ opacity: 0, scale: 0.85 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.8 }} className="flex min-h-[40px] items-center gap-2 rounded-xl bg-[#6B214F] px-1 py-1 text-white"><button aria-label="Remove one" onClick={() => addWithModifiers(d, p, -1, [])} className="p-1.5"><Minus size={15} /></button><span className="w-4 text-center font-mono font-bold">{qty}</span><button aria-label="Add one" disabled={d.stockLimit !== null && d.stockRemaining !== null && dishTotalQty >= d.stockRemaining} onClick={() => addWithModifiers(d, p, 1, [])} className="p-1.5 disabled:opacity-40"><Plus size={15} /></button></motion.div>}</AnimatePresence>}
                  </div>
                </div>
                {other > 0 && <p className="mt-2 text-xs font-semibold text-[#4D7C0F]">Also in cart: {other} × {p === "Half" ? "Full" : "Half"}</p>}
                {d.sold && <p className="mt-2 text-xs font-bold text-rose-700">Sold out right now • updated live by the kitchen</p>}
              </motion.article>
            );
          })}
        </main>
      )}

      {!sessionClosed && view === "bill" && (
        <main className="space-y-4 px-4 pb-10 pt-4">
          <div className="flex items-center justify-between"><h2 className="text-xl font-black">Running Bill</h2>
            {locked ? <span className="flex items-center gap-1 rounded-full bg-[#16A34A] px-3 py-1 text-sm font-black text-white"><CheckCircle2 size={16} />PAID</span> : <span className="text-sm font-semibold text-stone-500">Table #{tableNumber}</span>}</div>
          {rounds.length === 0 && <div className="rounded-2xl border border-dashed border-stone-300 p-8 text-center text-stone-500">No orders yet.<button onClick={() => setView("menu")} className="mt-2 block w-full font-bold text-[#EA580C]">Browse the menu</button></div>}
          {rounds.map((r) => { const s = status(r); const col = s === "Preparing" ? "bg-amber-100 text-amber-800" : s === "Ready to Serve" ? "bg-emerald-100 text-emerald-800" : "bg-[#16A34A] text-white"; const stage = Math.max(0, ["new", "preparing", "ready", "served"].indexOf(r.status)); return (
            <motion.article key={r.n} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="rounded-2xl border border-[#EAE4DA] bg-white p-4 shadow-card">
              <div className="flex items-center justify-between"><p className="font-black">Round {r.n} <span className="text-xs font-semibold text-stone-500">• {ago(r)}</span></p><span className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold ${col}`}>{s === "Preparing" && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-600" />}{s}</span></div>
              <div className="mt-4 grid grid-cols-4">
                {["Sent", "Cooking", "Ready", "Served"].map((label, index) => <div key={label} className="relative text-center">
                  {index < 3 && <span className={`absolute left-1/2 top-3.5 h-px w-full ${index < stage ? "bg-emerald-500" : "bg-stone-200"}`} />}
                  <span className={`relative mx-auto flex h-7 w-7 items-center justify-center rounded-full text-[10px] font-extrabold ${index < stage ? "bg-emerald-600 text-white" : index === stage ? "bg-orange-100 text-saffron ring-2 ring-orange-200" : "bg-stone-100 text-stone-400"}`}>
                    {index === stage && <motion.span className="absolute inset-0 rounded-full bg-orange-300/50" animate={{ scale: [1, 1.45], opacity: [0.55, 0] }} transition={{ duration: 1.6, repeat: Infinity }} />}
                    <span className="relative">{index < stage ? <CheckCircle2 size={13} /> : index + 1}</span>
                  </span>
                  <span className={`mt-1 block text-[9px] font-bold ${index <= stage ? "text-stone-700" : "text-stone-400"}`}>{label}</span>
                </div>)}
              </div>
              <div className="mt-2 divide-y divide-stone-100">{r.items.map((i, k) => <div key={k} className="flex items-start gap-2 py-2 text-sm"><VegMark veg={i.veg} /><span className="min-w-0 flex-1"><span>{i.q} × {i.name}{i.portion && <span className="ml-1.5 rounded bg-stone-100 px-1.5 py-0.5 text-[11px] font-bold">{i.portion}</span>}</span>{i.modifiers?.length > 0 && <span className="mt-1 flex flex-wrap gap-1">{i.modifiers.map((m, mi) => <span key={`${m.id || m.label}-${mi}`} className="rounded-md border border-[#E8DCE5] bg-[#FDF2F8] px-1.5 py-0.5 text-[10px] font-bold text-[#6B214F]">{m.label}{Number(m.extra_price) > 0 ? ` +₹${Number(m.extra_price).toFixed(0)}` : ""}</span>)}</span>}</span><b>{R(i.q * i.p)}</b></div>)}</div>
              {r.note && <p className="mt-1 rounded-lg bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900">Note: {r.note}</p>}
            </motion.article>); })}
          {rounds.length > 0 && (
            <div className="rounded-2xl border border-[#E7E5E4] bg-white p-4 text-sm">
              <p className="mb-2 text-xs font-bold uppercase tracking-wide text-stone-500">GST Bill Summary</p>
              <p className="flex justify-between py-0.5"><span>Food Subtotal</span><b>{R2(sub)}</b></p>
              <p className="flex justify-between py-0.5 text-stone-600"><span>CGST ({gstRate / 2}%)</span><span>{R2(cg)}</span></p>
              <p className="flex justify-between py-0.5 text-stone-600"><span>SGST ({gstRate / 2}%)</span><span>{R2(sg)}</span></p>
              <p className="mt-2 flex justify-between border-t-2 border-dashed border-stone-200 pt-2 text-xl font-black"><span>Grand Total</span><span>{R(grand)}</span></p>
              {billRequested && <p className="mt-3 rounded-xl bg-red-50 p-3 text-center text-sm font-bold text-red-700">Bill requested. Please pay at the counter.</p>}
            </div>)}
          {rounds.length > 0 && !locked && (
            <div className="space-y-2">
              <button onClick={() => { setUpi(true); setErr(""); setOnlineUnavailable(false); }} className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#EA580C] py-4 font-extrabold text-white shadow-lg"><CreditCard size={20} />{t(lang, "payOnline")} (UPI / Card)</button>
              <button disabled={busy || !sessionId || billRequested} onClick={requestBill} className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-[#1C1917] py-3.5 font-extrabold disabled:opacity-50"><Banknote size={20} />{billRequested ? t(lang, "billRequested") : t(lang, "requestBill")}</button>
            </div>)}
          {locked && (
            <div className="space-y-2">
              <button onClick={() => setRcpt(true)} className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#16A34A] py-4 font-extrabold text-white"><FileText size={20} />{t(lang, "downloadGstReceipt")}</button>
              <button onClick={reset} className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-stone-300 py-3.5 font-bold text-stone-700"><RefreshCw size={18} />Start New Session</button>
            </div>)}
        </main>
      )}

      <AnimatePresence>
      {!sessionClosed && browseMode && (
        <motion.div key="browse-cta" initial={{ y: 90, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 90, opacity: 0 }} className="fixed inset-x-0 bottom-0 z-40 mx-auto max-w-lg p-3">
          <a
            href={checkInUrl}
            className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-[#6B214F] px-4 py-3.5 text-sm font-extrabold text-white shadow-2xl transition hover:bg-[#50163B]"
          >
            <Lock size={17} />
            {t(lang, "browseModeBanner")}
            <ArrowRight size={17} />
          </a>
        </motion.div>
      )}
      {!sessionClosed && !browseMode && view === "menu" && cCount > 0 && !drawer && (
        <motion.div key="cart-bar" initial={{ y: 90, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 90, opacity: 0 }} className="fixed inset-x-0 bottom-0 z-40 mx-auto max-w-lg p-3">
          <button onClick={() => { setDrawer(true); void loadMenu(restaurantSlug); }} className="flex w-full items-center justify-between rounded-2xl bg-ink px-4 py-3.5 text-white shadow-2xl">
            <span className="flex items-center gap-2 font-bold"><ShoppingBag size={18} /><motion.span key={cCount} initial={{ scale: 1.35 }} animate={{ scale: 1 }} className="inline-flex min-w-5 items-center justify-center rounded-full bg-white/15 px-1.5 py-0.5 text-xs tabular-nums">{cCount}</motion.span> • <span className="font-mono tabular-nums">{R(cSub)}</span></span>
            <span className="flex items-center gap-1 rounded-xl bg-saffron px-3 py-1.5 text-sm font-extrabold">{t(lang, "viewCart")} <ArrowRight size={16} /></span>
          </button>
        </motion.div>)}

      </AnimatePresence>

      <AnimatePresence>
      {drawer && (
        <div className="fixed inset-0 z-50"><motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 bg-black/55 backdrop-blur-sm" onClick={() => setDrawer(false)} />
          <motion.div initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ type: "spring", damping: 30, stiffness: 280 }} className="absolute inset-x-0 bottom-0 mx-auto max-h-[90vh] max-w-lg overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl">
            <div className="flex items-center justify-between"><h2 className="text-lg font-black">Round {rounds.length + 1} • Review Order</h2><button aria-label="Close" onClick={() => setDrawer(false)} className="rounded-full p-1.5 hover:bg-stone-100"><X size={20} /></button></div>
            {lines.length === 0 ? <p className="py-8 text-center text-stone-500">Your cart is empty.</p> : (<>
              <div className="mt-2 divide-y divide-stone-100">{lines.map((l) => (
                <div key={l.k} className="flex items-start gap-2 py-3"><VegMark veg={l.veg} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold">{l.name}{l.portion && <span className="ml-1.5 rounded bg-stone-100 px-1.5 py-0.5 text-[11px]">{l.portion}</span>}</p>
                    {l.modifiers?.length > 0 && (
                      <div className="mt-1 flex flex-wrap gap-1">
                        {l.modifiers.map((m) => (
                          <span key={m.id || m.label} className="rounded-md border border-[#E8DCE5] bg-[#FDF2F8] px-1.5 py-0.5 text-[10px] font-bold text-[#6B214F]">
                            {m.label}{Number(m.extra_price) > 0 ? ` +₹${Number(m.extra_price).toFixed(0)}` : ""}
                          </span>
                        ))}
                      </div>
                    )}
                    <p className="mt-0.5 text-xs text-stone-500">{R(l.p)} each</p>
                  </div>
                  <div className="flex items-center gap-1.5 rounded-lg border border-[#6B214F] text-[#6B214F]"><button aria-label="Remove one" onClick={() => adjustByKey(l.k, -1)} className="p-1.5"><Minus size={14} /></button><span className="w-4 text-center text-sm font-black">{l.q}</span><button aria-label="Add one" onClick={() => adjustByKey(l.k, 1)} className="p-1.5"><Plus size={14} /></button></div>
                  <b className="w-14 text-right text-sm">{R(l.q * l.p)}</b></div>))}</div>
              <p className="mt-3 text-xs font-bold uppercase tracking-wide text-stone-500">Cooking Instructions</p>
              <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={120} placeholder="Anything the chef should know?" className="mt-1 w-full rounded-xl border border-[#E7E5E4] p-3 text-sm outline-none focus:border-[#EA580C] focus:ring-2 focus:ring-orange-200" />
              <div className="mt-2 flex flex-wrap gap-2">{CHIPS.map((c) => { const on = note.includes(c); return <button key={c} onClick={() => setNote(on ? note.replace(new RegExp(",? ?" + c.replace("/", "\\/")), "").replace(/^, /, "") : (note ? note + ", " : "") + c)} className={`rounded-full border px-3 py-1.5 text-xs font-bold ${on ? "border-[#EA580C] bg-orange-50 text-[#EA580C]" : "border-[#E7E5E4] text-stone-600"}`}>{c}</button>; })}</div>
              <div className="mt-4 space-y-1 border-t-2 border-dashed border-stone-200 pt-3 text-sm">
                <p className="flex justify-between"><span>{t(lang, "subtotal")}</span><b>{R2(cSub)}</b></p><p className="flex justify-between text-stone-600"><span>{t(lang, "gst")} ({gstRate}%)</span><span>{R2(cSub * gstRate / 100)}</span></p>
                <p className="flex justify-between text-lg font-black"><span>{t(lang, "total")}</span><span>{R2(cSub * (1 + gstRate / 100))}</span></p></div>
              <button onClick={send} disabled={busy || !sessionId || sessionClosed || locked} className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#EA580C] py-4 font-extrabold text-white shadow-lg disabled:opacity-50">{busy ? t(lang, "sending") : sessionClosed ? t(lang, "sessionClosedTitle") : t(lang, "sendToKitchen")} <ArrowRight size={18} /></button>
            </>)}
          </motion.div></div>)}
      </AnimatePresence>

      {upi && (
        <div className="fixed inset-0 z-50"><div className="absolute inset-0 bg-black/50" onClick={() => !busy && setUpi(false)} />
          <div className="absolute inset-x-0 bottom-0 mx-auto max-w-md rounded-t-3xl bg-white p-5">
            <div className="flex items-center justify-between"><h2 className="text-lg font-black">Pay {R(grand)}</h2><button aria-label="Close" disabled={busy} onClick={() => setUpi(false)} className="rounded-full p-1.5 hover:bg-stone-100"><X size={20} /></button></div>
            <p className="text-xs text-stone-500">{restaurantName} • Table #{tableNumber} • UPI or card</p>
            <p className="mt-4 rounded-xl bg-stone-50 p-3 text-sm text-stone-600">Continue to Razorpay’s secure checkout to choose a UPI app or card. Your total is verified by the server.</p>
            {err && <p className="mt-2 text-sm font-semibold text-red-600">{err}</p>}
            {onlineUnavailable && <p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm font-semibold text-amber-900">Online checkout is not configured. You can request the bill and pay cash at the counter.</p>}
            <button onClick={payOnline} disabled={busy} className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#16A34A] py-4 font-extrabold text-white disabled:opacity-80">{busy ? <><Loader2 size={18} className="animate-spin" />Opening secure checkout…</> : "Continue to Secure Checkout"}</button>
            {onlineUnavailable && <button onClick={requestBill} disabled={busy || billRequested} className="mt-2 flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-[#1C1917] py-3.5 font-extrabold disabled:opacity-50"><Banknote size={18} />Pay Cash at Counter / Request Bill</button>}
          </div></div>)}

      {rcpt && pay && pay.mode === "paid" && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4"><div className="absolute inset-0 bg-black/50" onClick={() => setRcpt(false)} />
          <div className="relative max-h-[90vh] w-full max-w-sm overflow-y-auto rounded-2xl bg-white p-5">
            <div className="rounded-xl border border-dashed border-stone-400 p-4 font-mono text-xs">
              <p className="text-center text-base font-black">{restaurantName.toUpperCase()}</p><p className="text-center">GSTIN: {gstin || "Not configured"}</p><p className="text-center font-bold">TAX INVOICE</p>
              <p className="mt-2">Invoice: {pay.inv}</p><p>Date: {pay.at.toLocaleString("en-IN")}</p><p>Table: #{tableNumber}</p><p>Paid via: {({ cash: "Cash", counter_upi: "Counter UPI", upi_online: "Online UPI", card: "Card" })[pay.via] || pay.via}</p><hr className="my-2 border-stone-400" />
              {rounds.flatMap((r) => r.items).map((i, k) => <p key={k} className="flex justify-between"><span>{i.q} x {i.name}{i.portion ? ` (${i.portion})` : ""}</span><span>{R2(i.q * i.p)}</span></p>)}
              <hr className="my-2 border-stone-400" />
              <p className="flex justify-between"><span>Subtotal</span><span>{R2(sub)}</span></p><p className="flex justify-between"><span>CGST {gstRate / 2}%</span><span>{R2(cg)}</span></p><p className="flex justify-between"><span>SGST {gstRate / 2}%</span><span>{R2(sg)}</span></p>
              <p className="mt-1 flex justify-between text-sm font-black"><span>GRAND TOTAL</span><span>{R(grand)}</span></p><p className="mt-2 text-center font-bold">PAID ✔ Thank you, visit again!</p>
            </div>
            <div className="mt-3">
              <ReceiptActionsBar
                invoice={invoice || {
                  invoice_number: pay.inv,
                  paid_at: pay.at,
                  payment_method: pay.via,
                  subtotal: sub,
                  discount_amount: serverBill.discount ?? 0,
                  cgst_amount: cg,
                  sgst_amount: sg,
                  grand_total: grand,
                }}
                restaurant={restaurantInfo}
                table={{ table_number: tableNumber }}
                session={{ id: sessionId, status: sessionStatus }}
                rounds={rounds.map((round) => ({
                  round_number: round.n,
                  items: round.items.map((item) => ({
                    name: item.name,
                    portion: item.portion,
                    quantity: item.q,
                    unit_price: item.p,
                  })),
                }))}
                bill={{
                  ...serverBill,
                  gstRate,
                }}
                onDownloadPdf={downloadReceipt}
              />
            </div>
            <button onClick={() => setRcpt(false)} className="mt-2 min-h-[44px] w-full rounded-xl bg-[#1F131B] py-3 font-bold text-white hover:bg-[#6B214F]">Close</button>
          </div></div>)}

      {customizingDish && (
        <ModifierPickerSheet
          dish={customizingDish.dish}
          initialPortion={customizingDish.initialPortion}
          lang={lang}
          onClose={() => setCustomizingDish(null)}
          onConfirm={({ dish, portion, modifiers }) => {
            addWithModifiers(dish, portion === "half" ? "Half" : "Full", 1, modifiers);
            setCustomizingDish(null);
          }}
        />
      )}

      <AnimatePresence>
        {toast && <motion.div initial={{ opacity: 0, y: -12, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -8 }} className="pointer-events-none fixed inset-x-0 top-20 z-[70] flex justify-center px-4"><div className="flex items-center gap-2 rounded-2xl bg-[#059669] px-4 py-3 text-sm font-bold text-white shadow-xl"><CheckCircle2 size={18} />{toast}</div></motion.div>}
      </AnimatePresence>
    </div>
  );
}

export default App;
