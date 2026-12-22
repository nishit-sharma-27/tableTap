"use client";

import { useState, useRef, useEffect } from "react";
import { Flame, ShieldCheck, Leaf, Users, Smartphone, Zap, Wallet, CheckCircle2, AlertCircle, ArrowRight, Wand2, Receipt, ArrowLeft, UtensilsCrossed, Loader2, Lock, Search, Plus, Minus, ShoppingBag, X, Trash2, Clock } from "lucide-react";
import { motion } from "framer-motion";

const PIN = "4829";
const DEFAULT_RESTAURANT_SLUG = "royal-highway-dhaba";
const VegMark = ({ veg }) => (
  <span className={`inline-flex h-4 w-4 items-center justify-center rounded-sm border-2 ${veg ? "border-green-600" : "border-red-700"}`}>
    <span className={`h-2 w-2 ${veg ? "rounded-sm bg-green-600" : "bg-red-700 [clip-path:polygon(50%_0,0_100%,100%_100%)]"}`} />
  </span>
);

function App({ initialSlug, initialTable }) {
  const [digits, setDigits] = useState(["", "", "", ""]);
  const [name, setName] = useState("");
  const [veg, setVeg] = useState(false);
  const [error, setError] = useState("");
  const [shake, setShake] = useState(false);
  const [loading, setLoading] = useState(null);
  const [view, setView] = useState("start"); // start | menu | bill
  const [tableNumber, setTableNumber] = useState(initialTable || "07");
  const [restaurantSlug, setRestaurantSlug] = useState(initialSlug || DEFAULT_RESTAURANT_SLUG);
  const [restaurantOpen, setRestaurantOpen] = useState(true);
  const [restaurantStatusError, setRestaurantStatusError] = useState("");
  const [sessionId, setSessionId] = useState("");
  const [billData, setBillData] = useState(null);
  const [restaurantName, setRestaurantName] = useState("Royal Highway Dhaba");
  const refs = useRef([]);
  const pin = digits.join("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const table = params.get("table") || initialTable;
    const slug = params.get("slug") || initialSlug || DEFAULT_RESTAURANT_SLUG;
    if (table) setTableNumber(/^\d+$/.test(table) ? table.padStart(2, "0") : table);
    setRestaurantSlug(slug);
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

  const setDigit = (i, raw) => {
    const v = raw.replace(/\D/g, "");
    if (!v) { const d = [...digits]; d[i] = ""; setDigits(d); return; }
    const d = [...digits];
    v.slice(0, 4 - i).split("").forEach((c, k) => (d[i + k] = c));
    setDigits(d); setError("");
    refs.current[Math.min(i + v.length, 3)]?.focus();
  };
  const onKey = (i, e) => {
    if (e.key === "Backspace" && !digits[i] && i > 0) refs.current[i - 1]?.focus();
    if (e.key === "ArrowLeft" && i > 0) refs.current[i - 1]?.focus();
    if (e.key === "ArrowRight" && i < 3) refs.current[i + 1]?.focus();
    if (e.key === "Enter") submit("menu");
  };
  const autofill = () => { setDigits(PIN.split("")); setError(""); refs.current[3]?.focus(); };

  const submit = async (target) => {
    if (loading) return;
    if (pin.length < 4) { fail("Please enter all 4 digits of the PIN."); return; }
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

      setSessionId(result.session.id);
      setRestaurantName(result.session.restaurant);
      localStorage.setItem("tabletap_session_id", result.session.id);
      localStorage.setItem("tabletap_table_number", result.session.tableNumber);
      localStorage.setItem("tabletap_restaurant_slug", restaurantSlug);
      if (target === "bill") {
        const billResponse = await fetch(`/api/sessions/${encodeURIComponent(result.session.id)}/bill`, { cache: "no-store" });
        const bill = await billResponse.json();
        if (!billResponse.ok) throw new Error(bill.error || "Could not load this table bill.");
        setBillData(bill);
      }
      setView(target);
    } catch (requestError) {
      fail(requestError.message);
    } finally {
      setLoading(null);
    }
  };
  const fail = (msg) => {
    setError(msg); setShake(true); setTimeout(() => setShake(false), 450);
    refs.current[pin.length < 4 ? pin.length : 0]?.focus();
  };
  const reset = () => { setView("start"); setDigits(["", "", "", ""]); setError(""); };

  const who = name.trim() || "Guest";
  const valid = pin.length === 4;
  if (view === "menu") return <MenuScreen veg={veg} setVeg={setVeg} name={name} sessionId={sessionId} tableNumber={tableNumber} restaurantName={restaurantName} restaurantSlug={restaurantSlug} onBack={reset} />;

  return (
    <div className="culinary-grid min-h-screen flex justify-center px-3 py-0 sm:px-5 sm:py-8">
      <main className="w-full max-w-md min-h-screen sm:min-h-[calc(100vh-4rem)] rounded-none sm:rounded-[30px] border-x border-[#E8DCE5] bg-canvas shadow-warm sm:border flex flex-col overflow-hidden">
        {/* Banner */}
        <header className="bg-gradient-to-br from-[#1F131B] via-[#50163B] to-[#6B214F] text-white px-5 pt-8 pb-10 rounded-b-[2rem] relative overflow-hidden">
          <div className="absolute -right-8 -top-8 h-32 w-32 rounded-full bg-white/10" />
          <div className="absolute -bottom-16 -left-8 h-36 w-36 rounded-full bg-amber-300/10 blur-2xl" />
          <div className="flex items-center gap-3 relative">
            <div className="h-14 w-14 rounded-2xl bg-amber-100 text-red-700 flex items-center justify-center shadow-lg ring-4 ring-white/30">
              <Flame size={30} strokeWidth={2.4} />
            </div>
            <div>
              <h1 className="text-xl font-extrabold leading-tight">{restaurantName}</h1>
              <p className="text-xs text-orange-100 mt-0.5">Authentic North Indian &amp; Tandoor • <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5"><span className={`h-1.5 w-1.5 rounded-full inline-block ${restaurantOpen ? "bg-emerald-300" : "bg-rose-300"}`} />{restaurantOpen ? "Open Now" : "Closed"}</span></p>
            </div>
          </div>
          <div className="mt-5 inline-flex items-center gap-2 bg-white text-red-700 font-extrabold text-sm px-4 py-1.5 rounded-full shadow-md relative">
            <UtensilsCrossed size={16} /> Table #{tableNumber}
          </div>
        </header>

        {restaurantStatusError && <p role="alert" className="mx-4 mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">{restaurantStatusError}</p>}
        {!restaurantOpen && <p role="alert" className="mx-4 mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-extrabold text-red-800">Restaurant is currently closed. New orders are paused; please ask staff for assistance.</p>}

        <div className="flex-1 px-4 -mt-6 pb-6 relative">
          {view === "start" && (
            <div className="pop">
              <motion.section animate={shake ? { x: [0, -8, 8, -6, 6, 0] } : { x: 0 }} transition={{ duration: 0.38 }} className="bg-white rounded-3xl shadow-card border border-[#EAE4DA] p-5">
                <div className="flex items-center gap-2 text-orange-600 mb-1"><ShieldCheck size={18} /><span className="text-[11px] font-bold uppercase tracking-wider">Table verification</span></div>
                <h2 className="text-lg font-extrabold text-stone-900">Start Your Table Session</h2>
                <p className="text-sm text-stone-500 mt-1">Enter the 4-digit PIN printed on your table stand to send orders directly to the kitchen.</p>

                <div className={`flex justify-between gap-3 mt-5 ${shake ? "shake" : ""}`}>
                  {digits.map((d, i) => (
                    <motion.div key={i} animate={d ? { scale: [1, 1.08, 1] } : { scale: 1 }} transition={{ duration: 0.2 }}>
                    <input ref={(el) => (refs.current[i] = el)} value={d} inputMode="numeric" autoComplete="one-time-code"
                      maxLength={4} aria-label={`PIN digit ${i + 1}`}
                      onChange={(e) => setDigit(i, e.target.value)} onKeyDown={(e) => onKey(i, e)} onFocus={(e) => e.target.select()}
                      className={`h-14 min-h-[56px] w-full min-w-0 text-center font-mono text-2xl font-bold rounded-2xl border-2 outline-none transition
                        ${error ? "border-red-400 bg-red-50 text-red-700" : valid ? "border-green-500 bg-green-50 text-green-700" : d ? "border-orange-400 bg-orange-50 text-stone-900" : "border-stone-200 bg-stone-50 text-stone-900"}
                        focus:border-orange-500 focus:ring-4 focus:ring-orange-200`} />
                    </motion.div>
                  ))}
                </div>

                <div className="min-h-[1.5rem] mt-2" aria-live="polite">
                  {error && <p className="flex items-start gap-1.5 text-xs font-medium text-red-600"><AlertCircle size={14} className="mt-0.5 shrink-0" />{error}</p>}
                  {valid && !error && <p className="flex items-center gap-1.5 text-xs font-medium text-green-600"><CheckCircle2 size={14} />PIN looks good!</p>}
                </div>

                {process.env.NEXT_PUBLIC_SHOW_DEMO_PIN === "true" && (
                  <button onClick={autofill} className="mt-1 inline-flex items-center gap-1.5 text-xs font-semibold text-orange-700 bg-orange-100 hover:bg-orange-200 rounded-full px-3 py-1.5 transition">
                    <Wand2 size={13} /> Auto-fill Demo PIN (4829)
                  </button>
                )}

                <label className="block mt-4">
                  <span className="text-xs font-semibold text-stone-600">Your Name <span className="font-normal text-stone-400">(optional, helps split the bill)</span></span>
                  <input value={name} onChange={(e) => setName(e.target.value)} maxLength={20} placeholder="e.g. Aman"
                    className="mt-1 w-full rounded-xl border-2 border-stone-200 bg-stone-50 px-3 py-2.5 text-sm text-stone-900 outline-none focus:border-orange-500 focus:ring-4 focus:ring-orange-200" />
                </label>
              </motion.section>

              <section className="mt-4">
                <p className="text-xs font-bold uppercase tracking-wider text-stone-500 mb-2 px-1">Menu preference</p>
                <div className="grid grid-cols-2 gap-1 bg-stone-100 p-1 rounded-2xl">
                  <button onClick={() => setVeg(false)} aria-pressed={!veg}
                    className={`relative py-2.5 rounded-xl text-sm font-bold transition ${!veg ? "text-ember" : "text-stone-500"}`}>{!veg && <motion.span layoutId="checkin-preference" className="absolute inset-0 rounded-xl bg-white shadow-sm" />}<span className="relative">Show All Menu</span></button>
                  <button onClick={() => setVeg(true)} aria-pressed={veg}
                    className={`relative py-2.5 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition ${veg ? "text-green-700" : "text-stone-500"}`}>
                    {veg && <motion.span layoutId="checkin-preference" className="absolute inset-0 rounded-xl bg-white shadow-sm" />}
                    <span className="relative flex items-center gap-2"><VegMark veg /> Pure Veg Only</span>
                  </button>
                </div>
              </section>

              <div className="mt-5 space-y-3">
                <button onClick={() => submit("menu")} disabled={!!loading}
                  className="w-full flex items-center justify-center gap-2 py-4 rounded-2xl bg-saffron-gradient text-white font-extrabold shadow-lg shadow-orange-900/15 active:scale-[.98] transition disabled:opacity-80">
                  {loading === "menu" ? <><Loader2 size={18} className="animate-spin" /> Verifying…</> : <><Lock size={18} /> Unlock &amp; Browse Menu <ArrowRight size={18} /></>}
                </button>
                <button onClick={() => submit("bill")} disabled={!!loading}
                  className="w-full flex items-center justify-center gap-2 py-3.5 rounded-2xl border-2 border-[#EAE4DA] text-ink font-bold bg-white hover:border-orange-300 hover:bg-orange-50 active:scale-[.98] transition">
                  {loading === "bill" ? <><Loader2 size={18} className="animate-spin" /> Finding bill…</> : <><Users size={18} /> Join Existing Table Bill</>}
                </button>
              </div>
            </div>
          )}

          {view === "bill" && (
            <div className="pop">
              <section className="bg-white rounded-3xl shadow-lg border border-orange-100 p-5">
                <div className="flex items-center gap-2 text-orange-600"><Receipt size={18} /><span className="text-[11px] font-bold uppercase tracking-wider">Running bill • Table #{tableNumber}</span></div>
                <h2 className="text-lg font-extrabold text-stone-900 mt-1">You’ve joined as {who}</h2>
                <ul className="mt-3 divide-y divide-stone-100">
                  {(billData?.rounds || []).flatMap((round) => round.order_items.map((item) => (
                    <li key={item.id} className="py-2.5 flex items-center justify-between text-sm">
                      <div><p className="font-semibold text-stone-900">{item.quantity} × {item.item_name}</p><p className="text-xs text-stone-400">Round {round.round_number}</p></div>
                      <span className="font-bold text-stone-900">₹{Number(item.unit_price) * item.quantity}</span>
                    </li>
                  )))}
                </ul>
                <div className="mt-2 space-y-1 border-t-2 border-dashed border-stone-200 pt-3 text-sm text-stone-700">
                  <p className="flex justify-between"><span>Subtotal</span><span>₹{billData?.bill.subtotal ?? 0}</span></p>
                  <p className="flex justify-between"><span>CGST</span><span>₹{billData?.bill.cgst ?? 0}</span></p>
                  <p className="flex justify-between"><span>SGST</span><span>₹{billData?.bill.sgst ?? 0}</span></p>
                  <p className="flex justify-between border-t pt-2 font-extrabold text-stone-900"><span>Grand total</span><span>₹{billData?.bill.grandTotal ?? 0}</span></p>
                </div>
              </section>
              <button onClick={() => setView("menu")} className="mt-4 w-full flex items-center justify-center gap-2 py-4 rounded-2xl bg-gradient-to-r from-orange-500 to-red-600 text-white font-extrabold shadow-lg shadow-orange-300">Add items to this bill <ArrowRight size={18} /></button>
              <button onClick={reset} className="mt-3 mx-auto flex items-center gap-1.5 text-sm font-semibold text-stone-500"><ArrowLeft size={15} /> Back to check-in</button>
            </div>
          )}
        </div>

        <footer className="border-t border-[#EAE4DA] bg-white/75 px-4 py-3 grid grid-cols-3 gap-2 text-center text-[11px] font-semibold text-stone-500">
          <div className="flex flex-col items-center gap-1"><Smartphone size={16} className="text-orange-500" />No App Required</div>
          <div className="flex flex-col items-center gap-1"><Zap size={16} className="text-orange-500" />Instant Kitchen Sync</div>
          <div className="flex flex-col items-center gap-1"><Wallet size={16} className="text-orange-500" />UPI &amp; Cash Accepted</div>
        </footer>
      </main>
    </div>
  );
}
function MenuScreen({ veg, setVeg, name, sessionId, tableNumber, restaurantName, restaurantSlug, onBack }) {
  const [menu, setMenu] = useState([]);
  const [menuError, setMenuError] = useState("");
  const [cat, setCat] = useState("All");
  const [q, setQ] = useState("");
  const [cart, setCart] = useState({});
  const [open, setOpen] = useState(false);
  const [pay, setPay] = useState("UPI");
  const [order, setOrder] = useState(null);
  const [busy, setBusy] = useState(false);
  const [gstRate, setGstRate] = useState(5);
  const [categories, setCategories] = useState([]);

  useEffect(() => {
    let active = true;
    fetch(`/api/menu/${encodeURIComponent(restaurantSlug)}`, { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Could not load the menu.");
        if (!active) return;
        const available = data.menuItems.filter((item) => item.is_available);
        setMenu(available);
        setGstRate(Number(data.restaurant.gst_rate) || 5);
        setCategories(["All", ...new Set(available.map((item) => item.category))]);
        setMenuError("");
      })
      .catch((error) => { if (active) setMenuError(error.message); });
    return () => { active = false; };
  }, []);

  const inc = (id, d) => setCart((c) => { const n = { ...c }; const v = (n[id] || 0) + d; if (v <= 0) delete n[id]; else n[id] = v; return n; });
  const list = menu.filter((i) => (!veg || i.is_veg) && (cat === "All" || i.category === cat) && i.name.toLowerCase().includes(q.toLowerCase()));
  const lines = menu.filter((i) => cart[i.id]);
  const count = lines.reduce((s, i) => s + cart[i.id], 0);
  const sub = lines.reduce((s, i) => s + cart[i.id] * Number(i.price_full), 0);
  const gst = Math.round(sub * gstRate) / 100;
  const place = async () => {
    setBusy(true);
    try {
      const response = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId,
          items: lines.map((item) => ({ menuItemId: item.id, portion: "full", quantity: cart[item.id] })),
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not place the order.");
      setOrder({
        id: result.round.id,
        items: lines.map((item) => ({ id: item.id, n: item.name, q: cart[item.id], p: Number(item.price_full) })),
        total: sub + gst,
        pay,
      });
      setCart({});
    } catch (error) {
      setMenuError(error.message);
    } finally {
      setBusy(false);
    }
  };
  const Qty = ({ id }) => cart[id] ? (
    <div className="flex items-center gap-2 bg-saffron text-white rounded-lg px-1 py-1">
      <button aria-label="Remove one" onClick={() => inc(id, -1)} className="p-1"><Minus size={14} /></button>
      <span className="text-sm font-extrabold w-4 text-center">{cart[id]}</span>
      <button aria-label="Add one" onClick={() => inc(id, 1)} className="p-1"><Plus size={14} /></button>
    </div>
  ) : <button onClick={() => inc(id, 1)} className="text-xs font-extrabold text-ember border border-orange-200 bg-white rounded-lg px-4 py-2 hover:bg-orange-50">ADD</button>;

  return (
    <div className="culinary-grid min-h-screen flex justify-center px-3 sm:px-5">
      <main className="w-full max-w-lg min-h-screen border-x border-[#EAE4DA] bg-canvas shadow-warm relative pb-28">
        <div className="sticky top-0 z-20 bg-[#FAF7F2]/95 backdrop-blur-xl border-b border-[#EAE4DA] px-4 pt-3 pb-2">
          <div className="flex items-center gap-2">
            <button onClick={onBack} aria-label="Back" className="p-2 -ml-2 rounded-full hover:bg-orange-100"><ArrowLeft size={20} /></button>
            <div className="flex-1"><p className="font-extrabold text-stone-900 leading-tight">{restaurantName}</p><p className="text-xs text-stone-500">Table #{tableNumber} • Hi, {name.trim() || "Guest"}</p></div>
            <button onClick={() => setVeg(!veg)} aria-pressed={veg} className={`flex items-center gap-1.5 text-xs font-bold rounded-full px-3 py-1.5 border-2 ${veg ? "border-green-600 bg-green-50 text-green-700" : "border-[#EAE4DA] bg-white text-stone-500"}`}><VegMark veg /> Veg</button>
          </div>
          <div className="relative mt-2">
            <Search size={16} className="absolute left-3 top-3 text-stone-400" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search dishes…" className="w-full rounded-xl border border-[#EAE4DA] bg-white pl-9 pr-3 py-2.5 text-sm outline-none focus:border-saffron focus:ring-2 focus:ring-orange-100" />
          </div>
          <div className="flex gap-2 overflow-x-auto mt-2 pb-1">
            {categories.map((category) => (
              <button key={category} onClick={() => setCat(category)} className={`shrink-0 text-xs font-bold rounded-full px-3 py-1.5 ${cat === category ? "bg-ink text-white" : "bg-white border border-[#EAE4DA] text-stone-600"}`}>{category}</button>
            ))}
          </div>
        </div>

        <div className="px-4 pt-3 space-y-2">
          {menuError && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700">{menuError}</p>}
          {list.length === 0 && <p className="text-center text-sm text-stone-500 py-10">{menu.length ? "No dishes match your search." : "Loading menu…"}</p>}
          {list.map((i) => (
            <div key={i.id} className="bg-white rounded-2xl border border-[#EAE4DA] p-3 flex items-start gap-3 shadow-card">
              <div className="pt-0.5"><VegMark veg={i.is_veg} /></div>
              <div className="flex-1 min-w-0">
                <p className="font-bold text-sm text-stone-900">{i.name} {i.is_bestseller && <span className="ml-1 text-[10px] font-bold text-orange-700 bg-orange-100 rounded px-1.5 py-0.5 align-middle">Bestseller</span>}</p>
                <p className="text-xs text-stone-500 mt-0.5">{i.description}</p>
                <p className="font-extrabold text-sm text-stone-900 mt-1">₹{Number(i.price_full)}</p>
              </div>
              <Qty id={i.id} />
            </div>
          ))}
        </div>

        {count > 0 && !open && (
          <div className="fixed bottom-0 inset-x-0 z-30 flex justify-center px-4 pb-4 pointer-events-none">
            <button onClick={() => setOpen(true)} className="pointer-events-auto w-full max-w-lg flex items-center justify-between bg-saffron-gradient text-white rounded-2xl px-4 py-3.5 shadow-xl font-extrabold pop">
              <span className="flex items-center gap-2"><ShoppingBag size={18} /> {count} item{count > 1 ? "s" : ""}</span>
              <span>View Cart • ₹{sub}</span>
            </button>
          </div>
        )}

        {(open || order) && (
          <div className="fixed inset-0 z-50 flex justify-center">
            <div className="absolute inset-0 bg-black/50" onClick={() => { setOpen(false); setOrder(null); }} />
            <div className="relative w-full max-w-md self-end max-h-[88vh] overflow-y-auto bg-white rounded-t-3xl p-5 pop">
              {order ? (
                <div className="text-center">
                  <div className="mx-auto h-16 w-16 rounded-full bg-green-100 text-green-600 flex items-center justify-center"><CheckCircle2 size={36} /></div>
                  <h2 className="text-xl font-extrabold mt-3">Order sent to kitchen!</h2>
                  <p className="text-sm text-stone-500 mt-1">Round {order.id.slice(0, 8)} • Table #{tableNumber}</p>
                  <p className="inline-flex items-center gap-1.5 mt-3 text-sm font-bold bg-orange-100 text-orange-800 rounded-full px-3 py-1"><Clock size={14} /> Ready in about 20 min</p>
                  <ul className="text-left text-sm mt-4 divide-y divide-stone-100">
                    {order.items.map((i) => <li key={i.id} className="py-2 flex justify-between"><span>{i.q} × {i.n}</span><span className="font-bold">₹{i.q * i.p}</span></li>)}
                  </ul>
                  <p className="flex justify-between font-extrabold mt-3 pt-3 border-t-2 border-dashed"><span>Estimated total ({order.pay})</span><span>₹{order.total}</span></p>
                  <button onClick={() => setOrder(null)} className="mt-5 w-full py-3.5 rounded-2xl bg-saffron text-white font-extrabold">Order more</button>
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between"><h2 className="text-lg font-extrabold flex items-center gap-2"><ShoppingBag size={20} className="text-saffron" /> Your Cart</h2><button aria-label="Close" onClick={() => setOpen(false)} className="p-1.5 rounded-full hover:bg-stone-100"><X size={20} /></button></div>
                  {lines.length === 0 ? (
                    <div className="text-center py-10"><p className="text-stone-500 text-sm">Your cart is empty.</p><button onClick={() => setOpen(false)} className="mt-3 font-bold text-ember">Browse menu</button></div>
                  ) : (
                    <>
                      <ul className="mt-3 divide-y divide-stone-100">
                        {lines.map((i) => (
                          <li key={i.id} className="py-3 flex items-center gap-3">
                            <VegMark veg={i.v} />
                            <div className="flex-1 min-w-0"><p className="text-sm font-bold truncate">{i.n}</p><p className="text-xs text-stone-500">₹{i.p} each</p></div>
                            <Qty id={i.id} />
                            <span className="w-14 text-right text-sm font-extrabold">₹{i.p * cart[i.id]}</span>
                            <button aria-label="Delete" onClick={() => inc(i.id, -cart[i.id])} className="text-stone-400 hover:text-red-600"><Trash2 size={16} /></button>
                          </li>
                        ))}
                      </ul>
                      <div className="mt-2 pt-3 border-t-2 border-dashed border-stone-200 text-sm space-y-1">
                        <p className="flex justify-between text-stone-600"><span>Subtotal</span><span>₹{sub}</span></p>
                        <p className="flex justify-between text-stone-600"><span>GST (5%)</span><span>₹{gst}</span></p>
                        <p className="flex justify-between font-extrabold text-base"><span>Total</span><span>₹{sub + gst}</span></p>
                      </div>
                      <div className="grid grid-cols-2 gap-2 mt-4">
                        {["UPI", "Cash"].map((m) => <button key={m} onClick={() => setPay(m)} aria-pressed={pay === m} className={`py-2.5 rounded-xl text-sm font-bold border-2 ${pay === m ? "border-red-600 bg-red-50 text-red-700" : "border-stone-200 text-stone-500"}`}>Pay by {m}</button>)}
                      </div>
                      <button onClick={place} className="mt-4 w-full flex items-center justify-center gap-2 py-4 rounded-2xl bg-saffron-gradient text-white font-extrabold shadow-lg">Place Order • ₹{sub + gst} <ArrowRight size={18} /></button>
                    </>
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default App;
