"use client";

import { useMemo, useState } from "react";
import { Car, Minus, Plus, Search, ShoppingBag, X } from "lucide-react";
import { motion } from "framer-motion";

const R2 = (n) =>
  `₹${Number(n || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export default function QuickOrderModal({
  restaurantSlug,
  menu,
  gstRate = 5,
  onClose,
  onCreated,
}) {
  const [orderType, setOrderType] = useState("takeaway");
  const [vehicleNo, setVehicleNo] = useState("");
  const [guestName, setGuestName] = useState("");
  const [guestPhone, setGuestPhone] = useState("");
  const [kitchenNotes, setKitchenNotes] = useState("");
  const [search, setSearch] = useState("");
  const [portionById, setPortionById] = useState({});
  const [cart, setCart] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const availableMenu = useMemo(
    () =>
      (menu || []).filter(
        (item) =>
          item.stock &&
          (!search.trim() ||
            item.name.toLowerCase().includes(search.trim().toLowerCase()) ||
            item.cat.toLowerCase().includes(search.trim().toLowerCase())),
      ),
    [menu, search],
  );

  const keyFor = (id, portion) => `${id}|${portion}`;

  const adjust = (item, portion, delta) => {
    const key = keyFor(item.id, portion);
    setCart((prev) => {
      const next = { ...prev };
      const qty = (next[key] || 0) + delta;
      if (qty <= 0) delete next[key];
      else next[key] = Math.min(99, qty);
      return next;
    });
  };

  const cartLines = useMemo(() => {
    const byId = new Map((menu || []).map((item) => [item.id, item]));
    return Object.entries(cart).flatMap(([key, quantity]) => {
      const [id, portion] = key.split("|");
      const item = byId.get(id);
      if (!item) return [];
      const unitPrice = portion === "half" ? Number(item.half) : Number(item.full);
      return [{ key, id, name: item.name, veg: item.veg, portion, quantity, unitPrice }];
    });
  }, [cart, menu]);

  const subtotal = cartLines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0);
  const gstEstimate = (subtotal * Number(gstRate || 5)) / 100;
  const totalEstimate = subtotal + gstEstimate;

  const submit = async () => {
    if (!cartLines.length) {
      setError("Add at least one dish to create the order.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const response = await fetch(
        `/api/admin/${encodeURIComponent(restaurantSlug)}/orders/quick`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            orderType,
            vehicleNo: orderType === "car_dine_in" ? vehicleNo.trim().toUpperCase() || undefined : undefined,
            guestName: guestName.trim() || undefined,
            guestPhone: guestPhone.trim() || undefined,
            kitchenNotes: kitchenNotes.trim() || undefined,
            items: cartLines.map((line) => ({
              menuItemId: line.id,
              portion: line.portion,
              quantity: line.quantity,
            })),
          }),
        },
      );
      const result = await response.json();
      if (!response.ok) {
        setError(result.error || "Could not create the quick order.");
        return;
      }
      onCreated?.(result);
    } catch (requestError) {
      setError(requestError.message || "Could not reach the order service.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex justify-end print:hidden">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={() => !busy && onClose?.()}
        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
      />
      <motion.aside
        initial={{ x: "100%" }}
        animate={{ x: 0 }}
        exit={{ x: "100%" }}
        transition={{ type: "spring", stiffness: 380, damping: 36 }}
        className="relative flex h-full w-full max-w-lg flex-col bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[#E8DCE5] bg-[#FAF6F9] px-5 py-4">
          <div>
            <h3 className="text-lg font-black text-[#1F131B]">New Parcel / Car Order</h3>
            <p className="text-xs text-[#63545E]">
              Auto-assigns daily IST token and fires straight to KDS
            </p>
          </div>
          <button
            type="button"
            aria-label="Close"
            disabled={busy}
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-[#E8DCE5] bg-white text-[#1F131B] hover:bg-[#FDF2F8]"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          <div className="grid grid-cols-2 gap-2 rounded-2xl border border-[#E8DCE5] bg-[#FAF6F9] p-1">
            <button
              type="button"
              onClick={() => setOrderType("takeaway")}
              aria-pressed={orderType === "takeaway"}
              className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-3 text-sm font-extrabold transition ${
                orderType === "takeaway"
                  ? "bg-[#4D7C0F] text-white shadow-sm"
                  : "text-[#63545E] hover:text-[#1F131B]"
              }`}
            >
              <ShoppingBag size={16} />
              Takeaway / Parcel
            </button>
            <button
              type="button"
              onClick={() => setOrderType("car_dine_in")}
              aria-pressed={orderType === "car_dine_in"}
              className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-3 text-sm font-extrabold transition ${
                orderType === "car_dine_in"
                  ? "bg-[#6B214F] text-white shadow-sm"
                  : "text-[#63545E] hover:text-[#1F131B]"
              }`}
            >
              <Car size={16} />
              Car Dine-In
            </button>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2">
            {orderType === "car_dine_in" && (
              <label className="block text-xs font-bold text-[#63545E] sm:col-span-2">
                Vehicle No. (optional — auto-uppercased)
                <input
                  type="text"
                  maxLength={20}
                  value={vehicleNo}
                  onChange={(event) => setVehicleNo(event.target.value.toUpperCase())}
                  placeholder="e.g. MP09AB1234"
                  className="mt-1 min-h-[42px] w-full rounded-xl border border-[#E8DCE5] bg-white px-3 font-mono text-sm font-bold uppercase text-[#1F131B] outline-none focus:border-[#6B214F]"
                />
              </label>
            )}
            <label className="block text-xs font-bold text-[#63545E]">
              Guest name (optional)
              <input
                type="text"
                maxLength={100}
                value={guestName}
                onChange={(event) => setGuestName(event.target.value)}
                placeholder="e.g. Rahul"
                className="mt-1 min-h-[40px] w-full rounded-xl border border-[#E8DCE5] bg-white px-3 text-sm text-[#1F131B] outline-none focus:border-[#6B214F]"
              />
            </label>
            <label className="block text-xs font-bold text-[#63545E]">
              Phone (optional)
              <input
                type="tel"
                maxLength={20}
                value={guestPhone}
                onChange={(event) => setGuestPhone(event.target.value)}
                placeholder="98765 43210"
                className="mt-1 min-h-[40px] w-full rounded-xl border border-[#E8DCE5] bg-white px-3 text-sm text-[#1F131B] outline-none focus:border-[#6B214F]"
              />
            </label>
          </div>

          <div className="relative">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#63545E]" />
            <input
              type="text"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search dishes or categories…"
              className="min-h-[42px] w-full rounded-xl border border-[#E8DCE5] bg-white pl-9 pr-3 text-sm outline-none focus:border-[#6B214F]"
            />
          </div>

          <div className="space-y-2">
            {availableMenu.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[#E8DCE5] py-8 text-center text-sm text-[#63545E]">
                No available dishes match your search.
              </p>
            ) : (
              availableMenu.map((item) => {
                const selectedPortion = item.hasHalf ? portionById[item.id] || "full" : "full";
                const price = selectedPortion === "half" ? Number(item.half) : Number(item.full);
                const qty = cart[keyFor(item.id, selectedPortion)] || 0;
                return (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center gap-2 rounded-xl border border-[#E8DCE5] bg-[#FFFCFE] p-2.5"
                  >
                    <span
                      className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[3px] border-2 ${
                        item.veg ? "border-[#16A34A]" : "border-red-600"
                      }`}
                    >
                      <span
                        className={`h-2 w-2 ${
                          item.veg
                            ? "rounded-sm bg-[#16A34A]"
                            : "bg-red-600 [clip-path:polygon(50%_0,0_100%,100%_100%)]"
                        }`}
                      />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-[#1F131B]">{item.name}</p>
                      <p className="font-mono text-xs text-[#63545E] tabular-nums">
                        {item.cat} · {R2(price)}
                      </p>
                    </div>
                    {item.hasHalf && (
                      <div className="inline-flex rounded-lg border border-[#E8DCE5] bg-[#FAF6F9] p-0.5 text-[11px] font-bold">
                        {["half", "full"].map((p) => (
                          <button
                            key={p}
                            type="button"
                            onClick={() =>
                              setPortionById((prev) => ({ ...prev, [item.id]: p }))
                            }
                            className={`rounded-md px-2 py-1 capitalize ${
                              selectedPortion === p
                                ? "bg-white text-[#6B214F] shadow-sm"
                                : "text-[#63545E]"
                            }`}
                          >
                            {p}
                          </button>
                        ))}
                      </div>
                    )}
                    {qty === 0 ? (
                      <button
                        type="button"
                        onClick={() => adjust(item, selectedPortion, 1)}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-[#6B214F] px-3 text-xs font-extrabold text-white hover:bg-[#50163B]"
                      >
                        <Plus size={14} /> Add
                      </button>
                    ) : (
                      <div className="inline-flex items-center gap-1 rounded-lg bg-[#6B214F] px-1 py-1 text-white">
                        <button
                          type="button"
                          aria-label={`Remove one ${item.name}`}
                          onClick={() => adjust(item, selectedPortion, -1)}
                          className="p-1"
                        >
                          <Minus size={14} />
                        </button>
                        <span className="w-5 text-center font-mono text-xs font-bold tabular-nums">
                          {qty}
                        </span>
                        <button
                          type="button"
                          aria-label={`Add one ${item.name}`}
                          onClick={() => adjust(item, selectedPortion, 1)}
                          className="p-1"
                        >
                          <Plus size={14} />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          <label className="block text-xs font-bold text-[#63545E]">
            Kitchen note (optional)
            <input
              type="text"
              maxLength={500}
              value={kitchenNotes}
              onChange={(event) => setKitchenNotes(event.target.value)}
              placeholder="e.g. Pack chutney separately, extra tissues"
              className="mt-1 min-h-[40px] w-full rounded-xl border border-[#E8DCE5] bg-white px-3 text-sm text-[#1F131B] outline-none focus:border-[#6B214F]"
            />
          </label>
        </div>

        <div className="space-y-2.5 border-t border-[#E8DCE5] bg-[#FAF6F9] p-4">
          {error && (
            <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
              {error}
            </p>
          )}
          <div className="flex items-center justify-between text-sm">
            <span className="font-semibold text-[#63545E]">
              {cartLines.reduce((sum, line) => sum + line.quantity, 0)} item(s) · incl. ~{gstRate}% GST
            </span>
            <span className="font-mono text-lg font-black text-[#1F131B] tabular-nums">
              {R2(totalEstimate)}
            </span>
          </div>
          <button
            type="button"
            disabled={busy || cartLines.length === 0}
            onClick={submit}
            className={`flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-extrabold text-white transition disabled:cursor-not-allowed disabled:opacity-50 ${
              orderType === "car_dine_in"
                ? "bg-[#6B214F] hover:bg-[#50163B]"
                : "bg-[#4D7C0F] hover:bg-[#3F650B]"
            }`}
          >
            {orderType === "car_dine_in" ? <Car size={17} /> : <ShoppingBag size={17} />}
            {busy
              ? "Sending to Kitchen…"
              : `Send ${orderType === "car_dine_in" ? "Car Dine-In" : "Parcel"} Order to KDS`}
          </button>
        </div>
      </motion.aside>
    </div>
  );
}
