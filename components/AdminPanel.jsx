"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { Store, LayoutGrid, UtensilsCrossed, QrCode, BarChart3, Users, Timer, Pencil, Check, X, Search, RefreshCw, Printer, Download, Receipt, Banknote, Smartphone, CreditCard, TrendingUp, Armchair, IndianRupee, ChefHat, Plus, Trash2, Settings, LogOut, Menu, ExternalLink, ShieldAlert, ShoppingBag, Car } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { QRCodeSVG } from "qrcode.react";
import useLiveSync from "../hooks/useLiveSync";
import { downloadGstInvoicePdf } from "../lib/invoicePdf";
import Gstr1ExportCard from "./admin/Gstr1ExportCard";
import ReportsPanel from "./admin/ReportsPanel";
import AuditLogView from "./admin/AuditLogView";
import QuickOrderModal from "./admin/QuickOrderModal";
import ReceiptActionsBar from "./receipts/ReceiptActionsBar";
import DishThumbnail from "./DishThumbnail";
import { isValidHttpsImageUrl } from "../lib/media";
import { getOrderMeta } from "../lib/order-labels";

const R = (n) => "₹" + Number(n).toLocaleString("en-IN", { maximumFractionDigits: 0 });
const R2 = (n) => "₹" + Number(n).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const VegMark = ({ veg }) => <span className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-[3px] border-2 ${veg ? "border-[#16A34A]" : "border-red-600"}`}><span className={`h-2.5 w-2.5 ${veg ? "rounded-sm bg-[#16A34A]" : "bg-red-600 [clip-path:polygon(50%_0,0_100%,100%_100%)]"}`} /></span>;
const Toggle = ({ on, set, label }) => <button role="switch" aria-checked={on} aria-label={label} onClick={() => set(!on)} className={`relative h-6 w-11 shrink-0 rounded-full transition ${on ? "bg-[#16A34A]" : "bg-stone-300"}`}><span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? "left-[22px]" : "left-0.5"}`} /></button>;
const Modal = ({ title, onClose, children, wide }) => (
  <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 print:hidden">
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="absolute inset-0 bg-black/55 backdrop-blur-sm" onClick={onClose} />
    <motion.div initial={{ opacity: 0, y: 12, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} className={`relative w-full ${wide ? "max-w-lg" : "max-w-md"} max-h-[90vh] overflow-y-auto rounded-2xl border border-[#EAE4DA] bg-white p-5 shadow-2xl`}>
      <div className="mb-3 flex items-center justify-between"><h3 className="text-lg font-extrabold">{title}</h3><button aria-label="Close" onClick={onClose} className="rounded-full p-1.5 hover:bg-stone-100"><X size={20} /></button></div>
      {children}
    </motion.div>
  </div>
);
const Card = ({ children, cls = "" }) => <div className={`rounded-2xl border border-[#EAE4DA] bg-white shadow-card ${cls}`}>{children}</div>;
const inp = "w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#EA580C] focus:ring-2 focus:ring-orange-200";

const urlFor = (origin, slug, table) => `${origin}/r/${encodeURIComponent(slug)}/t/${encodeURIComponent(table)}`;
const pad = (n) => String(n).padStart(2, "0");
const escapeXml = (value) => String(value).replace(/[&<>"']/g, (character) => ({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&apos;",
}[character]));
const calc = (t) => {
  if (t.runningBill) {
    return {
      sub: t.runningBill.subtotal,
      disc: 0,
      gst: t.runningBill.gst,
      half: t.runningBill.cgst,
      sgst: t.runningBill.sgst,
      total: t.runningBill.grandTotal,
    };
  }
  const sub = t.rounds.flat().reduce((s, i) => s + i.q * i.p, 0), disc = Math.min(Number(t.discount) || 0, sub), tx = sub - disc, gst = tx * (Number(t.gstRate) || 5) / 100;
  const gstCents = Math.round(gst * 100), cgstCents = Math.round(gstCents / 2);
  return { sub, disc, gst, half: cgstCents / 100, sgst: (gstCents - cgstCents) / 100, total: Math.round(tx + gst) };
};
const NAV = [["tables", "Live Tables", LayoutGrid], ["menu", "Menu", UtensilsCrossed], ["qr", "QR Codes", QrCode], ["sales", "Sales & GST", BarChart3], ["reports", "Reports", BarChart3], ["audit", "Audit Log", ShieldAlert], ["settings", "Settings", Settings]];
const VOID_REASON_CHIPS = ["Guest changed mind", "Wrong entry", "Kitchen out of stock", "Quality issue"];
const MODIFIER_PRESETS = ["Jain", "Less Spicy", "Extra Butter", "No Onion-Garlic", "Extra Cheese"];
const MODE_ICON = { "Counter UPI": Smartphone, "Online UPI": Smartphone, Cash: Banknote, Card: CreditCard };
const MODE_COL = { "Counter UPI": "#EA580C", "Online UPI": "#F97316", Cash: "#16A34A", Card: "#78716C" };
const paymentDetails = (method) => {
  const labels = {
    cash: { mode: "Cash", bucket: "Cash" },
    counter_upi: { mode: "Counter UPI", bucket: "UPI" },
    upi_online: { mode: "Online UPI", bucket: "UPI" },
    upi: { mode: "Online UPI", bucket: "UPI" },
    card: { mode: "Card", bucket: "Card" },
  };
  return labels[method] || { mode: method, bucket: method };
};
const mapMenuItem = (item) => ({
  id: item.id,
  name: item.name,
  nameHi: item.name_hi || "",
  veg: item.is_veg,
  cat: item.category,
  catHi: item.category_hi || "",
  description: item.description || "",
  descriptionHi: item.description_hi || "",
  imageUrl: item.image_url || "",
  bestseller: item.is_bestseller,
  hasHalf: item.has_half_portion,
  half: item.price_half === null ? null : Number(item.price_half),
  full: Number(item.price_full),
  stock: item.is_available,
  dailyStockLimit: item.daily_stock_limit ?? null,
  dailyStockRemaining: item.daily_stock_remaining ?? null,
  modifiers: (item.item_modifiers || []).map((mod) => ({
    id: mod.id,
    label: mod.label,
    extra_price: Number(mod.extra_price || 0),
    is_active: mod.is_active !== false,
  })),
});
const blankDish = () => ({
  name: "",
  name_hi: "",
  category: "",
  category_hi: "",
  description: "",
  description_hi: "",
  image_url: "",
  is_veg: true,
  is_bestseller: false,
  has_half_portion: false,
  price_full: "",
  price_half: "",
  is_available: true,
  daily_stock_limit: "",
  daily_stock_remaining: "",
  modifiers: [],
});
const discountedBill = (bill, discount, gstRate) => {
  const subtotalCents = Math.round(Number(bill.sub) * 100);
  const parsedDiscount = Number(discount);
  const discountCents = Number.isFinite(parsedDiscount)
    ? Math.min(subtotalCents, Math.max(0, Math.round(parsedDiscount * 100)))
    : 0;
  const taxableCents = subtotalCents - discountCents;
  const gstCents = Math.round((taxableCents * Number(gstRate || 5)) / 100);
  const cgstCents = Math.round(gstCents / 2);
  return {
    ...bill,
    disc: discountCents / 100,
    half: cgstCents / 100,
    sgst: (gstCents - cgstCents) / 100,
    total: (taxableCents + gstCents) / 100,
  };
};

function App() {
  const [view, setView] = useState("tables");
  const [open, setOpen] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const [tables, setTables] = useState([]);
  const [quickOrders, setQuickOrders] = useState([]);
  const [orderFilter, setOrderFilter] = useState("all");
  const [quickModalOpen, setQuickModalOpen] = useState(false);
  const [menu, setMenu] = useState([]);
  const [inv, setInv] = useState([]);
  const [metrics, setMetrics] = useState({ todayRevenue: 0, activeTables: 0, totalOrders: 0, pendingBills: 0 });
  const [restaurantName, setRestaurantName] = useState("Restaurant Admin");
  const [restaurantSlug, setRestaurantSlug] = useState("");
  const [gstin, setGstin] = useState("");
  const [restaurant, setRestaurant] = useState({});
  const [origin, setOrigin] = useState("");
  const [now, setNow] = useState(Date.now());
  const [sel, setSel] = useState(null);
  const [discountInput, setDiscountInput] = useState("0");
  const [discountReason, setDiscountReason] = useState("");
  const [voidTarget, setVoidTarget] = useState(null);
  const [voidReason, setVoidReason] = useState("");
  const [voidRestock, setVoidRestock] = useState(false);
  const [voidBusy, setVoidBusy] = useState(false);
  const [walkInOpen, setWalkInOpen] = useState(false);
  const [walkInItem, setWalkInItem] = useState({ name: "", unitPrice: "", quantity: "1", isVeg: true });
  const [receipt, setReceipt] = useState(false);
  const [receiptData, setReceiptData] = useState(null);
  const [toast, setToast] = useState("");
  const [cat, setCat] = useState("All");
  const [q, setQ] = useState("");
  const [dishForm, setDishForm] = useState(null);
  const [dishEditing, setDishEditing] = useState(null);
  const [newModLabel, setNewModLabel] = useState("");
  const [newModPrice, setNewModPrice] = useState("");
  const [dailyInv, setDailyInv] = useState([]);
  const [busy, setBusy] = useState(false);
  const [pf, setPf] = useState("All");
  const [error, setError] = useState("");
  const [staffForm, setStaffForm] = useState({ fullName: "", email: "", password: "", role: "kitchen" });
  const qrRefs = useRef(new Map());

  useEffect(() => { setOrigin(window.location.origin); }, []);
  useEffect(() => {
    let active = true;
    fetch("/api/auth/me", { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Could not load the signed-in account.");
        if (active) {
          setRestaurant(data.restaurant || {});
          setRestaurantName(data.restaurant?.name || "Restaurant Admin");
          setRestaurantSlug(data.restaurant?.slug || "");
        }
      })
      .catch((authError) => {
        if (!active) return;
        if (authError.message === "Authentication required.") window.location.assign("/login");
        else setError(authError.message);
      });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    setDiscountInput("0");
    setDiscountReason("");
    setVoidTarget(null);
    setVoidReason("");
    setWalkInOpen(false);
    setWalkInItem({ name: "", unitPrice: "", quantity: "1", isVeg: true });
  }, [sel]);
  useEffect(() => { const i = setInterval(() => setNow(Date.now()), 10000); return () => clearInterval(i); }, []);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(""), 3500); return () => clearTimeout(t); }, [toast]);

  const receiveData = useCallback((data) => {
    setRestaurant(data.restaurant || {});
    setRestaurantName(data.restaurant?.name || "Restaurant Admin");
    setGstin(data.restaurant?.gstin || "");
    setRestaurantSlug(data.restaurant?.slug || "");
    setOpen(Boolean(data.restaurant?.is_open));
    setTables((data.tables || []).map((table) => ({
      id: table.id,
      n: table.table_number,
      pin: table.current_pin,
      status: table.status.toLowerCase().includes("bill") ? "bill" : table.status,
      guests: table.session?.guestName ? 1 : 0,
      since: table.session?.startedAt ? new Date(table.session.startedAt).getTime() : 0,
      sessionId: table.session?.id,
      runningBill: table.runningBill,
      rounds: table.rounds.map((round) => round.order_items.map((item) => ({
        id: item.id,
        menuItemId: item.menu_item_id || null,
        roundId: round.id,
        n: item.item_name,
        veg: item.is_veg,
        q: item.quantity,
        p: Number(item.unit_price),
        portion: item.portion,
        modifiers: Array.isArray(item.selected_modifiers) ? item.selected_modifiers : [],
      }))),
      apiRounds: table.rounds,
      orderType: "dine_in",
      tokenNo: null,
      vehicleNo: null,
      discount: 0,
      gstRate: Number(data.restaurant?.gst_rate) || 5,
    })));
    setQuickOrders((data.quickOrders || []).map((order) => ({
      id: order.sessionId,
      n: order.token_no || order.order_type,
      pin: "0000",
      status: order.status === "bill_requested" ? "bill" : "occupied",
      guests: order.guestName ? 1 : 0,
      guestName: order.guestName || "",
      since: order.startedAt ? new Date(order.startedAt).getTime() : 0,
      sessionId: order.sessionId,
      runningBill: order.runningBill,
      rounds: (order.rounds || []).map((round) =>
        (round.order_items || []).map((item) => ({
          id: item.id,
          menuItemId: item.menu_item_id || null,
          roundId: round.id,
          n: item.item_name,
          veg: item.is_veg,
          q: item.quantity,
          p: Number(item.unit_price),
          portion: item.portion,
          modifiers: Array.isArray(item.selected_modifiers) ? item.selected_modifiers : [],
        })),
      ),
      apiRounds: order.rounds || [],
      orderType: order.order_type,
      tokenNo: order.token_no,
      vehicleNo: order.vehicle_no,
      discount: 0,
      gstRate: Number(data.restaurant?.gst_rate) || 5,
    })));
    setMenu((data.menuItems || []).map(mapMenuItem));
    setInv((data.invoices || []).map((invoice) => ({
      no: invoice.invoice_number,
      table: invoice.table_number,
      orderType: invoice.order_type || "dine_in",
      tokenNo: invoice.token_no || null,
      vehicleNo: invoice.vehicle_no || null,
      ...paymentDetails(invoice.payment_method),
      invoice,
      total: Number(invoice.grand_total),
      time: new Date(invoice.paid_at || invoice.created_at).getTime(),
    })));
    setDailyInv((data.dailyInvoices || []).map((invoice) => ({
      ...paymentDetails(invoice.payment_method),
      total: Number(invoice.grand_total),
      gst: Number(invoice.cgst_amount) + Number(invoice.sgst_amount),
    })));
    setMetrics(data.kpis || { todayRevenue: 0, activeTables: 0, totalOrders: 0, pendingBills: 0 });
    setError("");
  }, []);

  const refreshTables = useLiveSync(
    restaurantSlug ? `/api/admin/${encodeURIComponent(restaurantSlug)}/tables` : null,
    receiveData,
    (syncError) => setError(syncError.message),
    { intervalMs: 8000 },
  );

  const cur =
    tables.find((t) => t.id === sel || t.n === sel) ||
    quickOrders.find((o) => o.id === sel || o.sessionId === sel);
  const revenue = Number(metrics.todayRevenue || 0);
  const occ = Number(metrics.activeTables || 0);
  const pending = Number(metrics.pendingBills || 0);

  const settle = async (table, paymentMethod, modeLabel, discountAmount) => {
    if (!table.sessionId) return setError("This table has no active session to settle.");
    if (!Number.isFinite(discountAmount) || discountAmount < 0 || discountAmount > calc(table).sub) {
      return setError("Enter a discount between ₹0 and the bill subtotal.");
    }
    try {
      const response = await fetch("/api/invoices/settle", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: table.sessionId,
          paymentMethod,
          discountAmount,
          discountReason: discountAmount > 0 ? discountReason.trim() || undefined : undefined,
        }),
      });
      const result = await response.json();
      if (!response.ok) return setError(result.error || "Could not settle this bill.");
      setReceiptData({
        restaurant,
        table: {
          table_number: table.n,
          order_type: table.orderType || "dine_in",
          token_no: table.tokenNo || null,
          vehicle_no: table.vehicleNo || null,
        },
        session: {
          id: table.sessionId,
          status: "paid",
          started_at: table.since ? new Date(table.since) : null,
          order_type: table.orderType || "dine_in",
          token_no: table.tokenNo || null,
          vehicle_no: table.vehicleNo || null,
        },
        rounds: table.apiRounds || [],
        invoice: result.invoice,
        bill: {
          subtotal: result.invoice.subtotal,
          discount: result.invoice.discount_amount,
          cgst: result.invoice.cgst_amount,
          sgst: result.invoice.sgst_amount,
          grandTotal: result.invoice.grand_total,
        },
      });
      setSel(null);
      setReceipt(true);
      const settledMeta = getOrderMeta({
        orderType: table.orderType,
        tokenNo: table.tokenNo,
        vehicleNo: table.vehicleNo,
        tableNumber: table.n,
      });
      setToast(`${settledMeta.receiptLabel} paid via ${modeLabel} • ${R(result.invoice.grand_total)} • Invoice ${result.invoice.invoice_number}`);
      refreshTables();
    } catch (requestError) {
      setError(requestError.message || "Could not reach the invoice service.");
    }
  };
  const submitVoidItem = async () => {
    if (!voidTarget || !restaurantSlug) return;
    const trimmed = voidReason.trim();
    if (trimmed.length < 3) {
      return setError("Please enter a void reason (at least 3 characters).");
    }
    setVoidBusy(true);
    try {
      const response = await fetch(
        `/api/admin/${encodeURIComponent(restaurantSlug)}/orders/items/${encodeURIComponent(voidTarget.item.id)}/void`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            reason: trimmed,
            restock: Boolean(voidRestock && voidTarget.isTracked),
          }),
        },
      );
      const result = await response.json();
      if (!response.ok) {
        setError(result.error || "Could not void this item.");
        return;
      }
      setTables((current) =>
        current.map((table) => {
          if (table.id !== voidTarget.tableId) return table;
          const nextRounds = table.rounds
            .map((round) => round.filter((entry) => entry.id !== voidTarget.item.id))
            .filter((round) => round.length > 0);
          const nextApiRounds = (table.apiRounds || [])
            .map((round) => ({
              ...round,
              order_items: (round.order_items || []).filter(
                (entry) => entry.id !== voidTarget.item.id,
              ),
            }))
            .filter((round) => round.order_items.length > 0);
          return {
            ...table,
            rounds: nextRounds,
            apiRounds: nextApiRounds,
            runningBill: null,
          };
        }),
      );
      setQuickOrders((current) =>
        current.map((order) => {
          if (order.id !== voidTarget.tableId) return order;
          const nextRounds = order.rounds
            .map((round) => round.filter((entry) => entry.id !== voidTarget.item.id))
            .filter((round) => round.length > 0);
          const nextApiRounds = (order.apiRounds || [])
            .map((round) => ({
              ...round,
              order_items: (round.order_items || []).filter(
                (entry) => entry.id !== voidTarget.item.id,
              ),
            }))
            .filter((round) => round.order_items.length > 0);
          return {
            ...order,
            rounds: nextRounds,
            apiRounds: nextApiRounds,
            runningBill: null,
          };
        }),
      );
      setVoidTarget(null);
      setVoidReason("");
      setVoidRestock(false);
      setError("");
      setToast(
        `Voided ${voidTarget.item.q}× ${voidTarget.item.n}${result.restocked ? ` • Restocked +${voidTarget.item.q}` : ""} • Logged in Audit Log`,
      );
      refreshTables();
    } catch (requestError) {
      setError(requestError.message || "Could not reach the void service.");
    } finally {
      setVoidBusy(false);
    }
  };

  const rotate = async (table) => {
    try {
      const response = await fetch(`/api/admin/tables/${encodeURIComponent(table.id)}/pin`, { method: "PATCH" });
      const result = await response.json();
      if (!response.ok) return setError(result.error || "Could not rotate this PIN.");
      setTables((current) => current.map((item) => item.id === table.id ? { ...item, pin: result.table.current_pin } : item));
      setToast(`New PIN generated for Table #${pad(table.n)}`);
    } catch (requestError) {
      setError(requestError.message || "Could not reach the PIN service.");
    }
  };

  const setRestaurantOpen = async (value) => {
    try {
      const response = await fetch(`/api/admin/${encodeURIComponent(restaurantSlug)}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_open: value }),
      });
      const result = await response.json();
      if (!response.ok) return setError(result.error || "Could not update store status.");
      setOpen(result.restaurant.is_open);
      setToast(result.restaurant.is_open ? "Restaurant is open for orders." : "Restaurant is closed to new orders.");
    } catch (requestError) {
      setError(requestError.message || "Could not reach the store status service.");
    }
  };

  const createTable = async () => {
    try {
      const response = await fetch(`/api/admin/${encodeURIComponent(restaurantSlug)}/tables/create`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const result = await response.json();
      if (!response.ok) return setError(result.error || "Could not add a table.");
      setToast(`Table #${pad(result.table.table_number)} added with PIN ${result.table.current_pin}.`);
    } catch (requestError) {
      setError(requestError.message || "Could not reach the table service.");
    }
  };

  const deleteTable = async (table) => {
    if (!window.confirm(`Delete free Table #${pad(table.n)}? Tables with session/order history cannot be deleted.`)) return;
    try {
      const response = await fetch(`/api/admin/tables/${encodeURIComponent(table.id)}`, { method: "DELETE" });
      const result = await response.json();
      if (!response.ok) return setError(result.error || "Could not delete the table.");
      setTables((current) => current.filter((item) => item.id !== table.id));
      setToast(`Table #${pad(table.n)} deleted.`);
    } catch (requestError) {
      setError(requestError.message || "Could not reach the table service.");
    }
  };

  const rotateAllPins = async () => {
    if (!window.confirm("Rotate every table PIN, including occupied tables? Diners already in an active session can continue, but new guests will need the updated PIN. Continue?")) return;
    try {
      const response = await fetch(`/api/admin/${encodeURIComponent(restaurantSlug)}/tables/rotate-all-pins`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ skipOccupied: false }),
      });
      const result = await response.json();
      if (!response.ok) return setError(result.error || "Could not rotate table PINs.");
      const pins = new Map(result.tables.map((table) => [table.id, table.current_pin]));
      setTables((current) => current.map((table) => pins.has(table.id) ? { ...table, pin: pins.get(table.id) } : table));
      setToast(`Rotated PINs for ${result.rotatedCount} tables.`);
    } catch (requestError) {
      setError(requestError.message || "Could not reach the PIN service.");
    }
  };

  const createStaff = async (event) => {
    event.preventDefault();
    if (!restaurantSlug) return setError("Restaurant details are still loading.");
    setBusy(true);
    try {
      const response = await fetch(`/api/admin/${encodeURIComponent(restaurantSlug)}/staff`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(staffForm),
      });
      const result = await response.json();
      if (!response.ok) return setError(result.error || "Could not create the staff account.");
      setStaffForm({ fullName: "", email: "", password: "", role: "kitchen" });
      setError("");
      setToast(`Staff account created for ${result.user.full_name}. They can sign in at /login.`);
    } catch (requestError) {
      setError(requestError.message || "Could not reach the staff service.");
    } finally {
      setBusy(false);
    }
  };

  const logout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      window.location.assign("/login");
    }
  };

  const updateMenuItem = async (itemId, values) => {
    try {
      const response = await fetch(`/api/admin/menu/${encodeURIComponent(itemId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error || "Could not update the menu item.");
        return false;
      }
      return true;
    } catch (requestError) {
      setError(requestError.message || "Could not reach the menu service.");
      return false;
    }
  };

  const openDishForm = (item) => {
    setDishEditing(item?.id || null);
    setDishForm(item ? {
      name: item.name,
      name_hi: item.nameHi || "",
      category: item.cat,
      category_hi: item.catHi || "",
      description: item.description,
      description_hi: item.descriptionHi || "",
      image_url: item.imageUrl || "",
      is_veg: item.veg,
      is_bestseller: item.bestseller,
      has_half_portion: item.hasHalf,
      price_full: String(item.full),
      price_half: item.half === null ? "" : String(item.half),
      is_available: item.stock,
      daily_stock_limit: item.dailyStockLimit === null ? "" : String(item.dailyStockLimit),
      daily_stock_remaining: item.dailyStockRemaining === null ? "" : String(item.dailyStockRemaining),
      modifiers: (item.modifiers || []).map((mod) => ({ ...mod })),
    } : blankDish());
    setNewModLabel("");
    setNewModPrice("");
  };

  const resetDailyStock = async () => {
    if (!restaurantSlug) return;
    if (!window.confirm("Reset all tracked menu items back to their daily plate limits and mark them Available?")) return;
    try {
      const response = await fetch(
        `/api/admin/${encodeURIComponent(restaurantSlug)}/menu/reset-stock`,
        { method: "POST" },
      );
      const result = await response.json();
      if (!response.ok) return setError(result.error || "Could not reset daily stock.");
      setToast(`Reset today's stock for ${result.resetCount} tracked item(s).`);
      refreshTables();
    } catch (requestError) {
      setError(requestError.message || "Could not reach the stock service.");
    }
  };

  const saveDish = async () => {
    if (!dishForm || !dishForm.name.trim() || !dishForm.category.trim()) {
      return setError("Enter a dish name and category.");
    }
    if (!(Number(dishForm.price_full) > 0) || (dishForm.has_half_portion && !(Number(dishForm.price_half) > 0))) {
      return setError("Enter a valid full price and, when enabled, a valid half price.");
    }
    const parsedLimit = dishForm.daily_stock_limit === "" ? null : Number(dishForm.daily_stock_limit);
    const parsedRemaining = dishForm.daily_stock_remaining === "" ? null : Number(dishForm.daily_stock_remaining);
    if (parsedLimit !== null && (!Number.isInteger(parsedLimit) || parsedLimit < 1)) {
      return setError("Daily plate limit must be a positive whole number (or leave blank for unlimited).");
    }
    if (parsedLimit !== null && parsedRemaining !== null && (!Number.isInteger(parsedRemaining) || parsedRemaining < 0 || parsedRemaining > parsedLimit)) {
      return setError(`Remaining stock must be between 0 and ${parsedLimit}.`);
    }
    const trimmedImageUrl = String(dishForm.image_url || "").trim();
    if (trimmedImageUrl && !isValidHttpsImageUrl(trimmedImageUrl)) {
      return setError("Dish photo URL must be a valid https:// URL (500 characters or fewer).");
    }
    const body = {
      ...dishForm,
      name: dishForm.name.trim(),
      name_hi: String(dishForm.name_hi || "").trim() || null,
      category: dishForm.category.trim(),
      category_hi: String(dishForm.category_hi || "").trim() || null,
      description: dishForm.description.trim() || null,
      description_hi: String(dishForm.description_hi || "").trim() || null,
      image_url: trimmedImageUrl || null,
      price_full: Number(dishForm.price_full),
      price_half: dishForm.has_half_portion ? Number(dishForm.price_half) : null,
      daily_stock_limit: parsedLimit,
      daily_stock_remaining: parsedLimit === null ? null : (parsedRemaining ?? parsedLimit),
      modifiers: (dishForm.modifiers || [])
        .map((mod) => ({
          ...(mod.id ? { id: mod.id } : {}),
          label: String(mod.label || "").trim(),
          extra_price: Math.max(0, Number(mod.extra_price || 0)),
          is_active: mod.is_active !== false,
        }))
        .filter((mod) => mod.label.length > 0),
    };
    try {
      const response = await fetch(
        dishEditing
          ? `/api/admin/menu/${encodeURIComponent(dishEditing)}`
          : `/api/admin/${encodeURIComponent(restaurantSlug)}/menu`,
        {
          method: dishEditing ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
      );
      const result = await response.json();
      if (!response.ok) return setError(result.error || "Could not save this dish.");
      const updated = mapMenuItem(result.menuItem);
      setMenu((items) => dishEditing
        ? items.map((item) => item.id === dishEditing ? updated : item)
        : [...items, updated]);
      setDishForm(null);
      setDishEditing(null);
      setError("");
      setToast(dishEditing ? `${updated.name} updated.` : `${updated.name} added to the menu.`);
    } catch (requestError) {
      setError(requestError.message || "Could not reach the menu service.");
    }
  };

  const deleteMenuItem = async (item) => {
    if (!window.confirm(`Delete "${item.name}" from the menu? Existing order snapshots will be retained.`)) return;
    try {
      const response = await fetch(`/api/admin/menu/${encodeURIComponent(item.id)}`, { method: "DELETE" });
      const result = await response.json();
      if (!response.ok) return setError(result.error || "Could not delete this dish.");
      setMenu((items) => items.filter((entry) => entry.id !== item.id));
      setToast(`${item.name} deleted.`);
    } catch (requestError) {
      setError(requestError.message || "Could not reach the menu service.");
    }
  };

  const addWalkInItem = async (table) => {
    const quantity = Number(walkInItem.quantity);
    const unitPrice = Number(walkInItem.unitPrice);
    if (!walkInItem.name.trim() || !(unitPrice > 0) || !Number.isInteger(quantity) || quantity < 1 || quantity > 99) {
      return setError("Enter a walk-in item name, positive price, and quantity from 1 to 99.");
    }
    setBusy(true);
    try {
      const response = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: table.sessionId,
          items: [{
            walkInName: walkInItem.name.trim(),
            unitPrice,
            isVeg: walkInItem.isVeg,
            portion: "full",
            quantity,
          }],
        }),
      });
      const result = await response.json();
      if (!response.ok) return setError(result.error || "Could not add the walk-in item.");
      const newRound = result.round;
      const uiItems = newRound.order_items.map((item) => ({
        n: item.item_name,
        veg: item.is_veg,
        q: item.quantity,
        p: Number(item.unit_price),
        portion: item.portion,
      }));
      setTables((current) => current.map((item) => item.id === table.id ? {
        ...item,
        rounds: [...item.rounds, uiItems],
        apiRounds: [...(item.apiRounds || []), newRound],
        runningBill: null,
      } : item));
      setWalkInItem({ name: "", unitPrice: "", quantity: "1", isVeg: true });
      setWalkInOpen(false);
      setError("");
      setToast(`Walk-in item added as Round ${newRound.round_number}.`);
    } catch (requestError) {
      setError(requestError.message || "Could not reach the order service.");
    } finally {
      setBusy(false);
    }
  };

  const downloadQr = (table) => {
    const svg = qrRefs.current.get(table.id)?.querySelector("svg");
    if (!svg) return setError("The QR code is not ready yet. Try again in a moment.");
    const qrMarkup = `<svg x="90" y="132" width="240" height="240" viewBox="${escapeXml(svg.getAttribute("viewBox") || "0 0 176 176")}" shape-rendering="crispEdges">${svg.innerHTML}</svg>`;
    const cardSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="590" viewBox="0 0 420 590"><rect x="2" y="2" width="416" height="586" rx="18" fill="#fff" stroke="#1C1917" stroke-width="4"/><text x="210" y="56" text-anchor="middle" font-family="Arial,sans-serif" font-size="21" font-weight="700" fill="#EA580C">${escapeXml(restaurantName)}</text><text x="210" y="110" text-anchor="middle" font-family="Arial,sans-serif" font-size="40" font-weight="800" fill="#1C1917">TABLE #${escapeXml(pad(table.n))}</text>${qrMarkup}<rect x="72" y="395" width="276" height="52" rx="10" fill="#1C1917"/><text x="210" y="430" text-anchor="middle" font-family="monospace" font-size="25" font-weight="700" letter-spacing="3" fill="#fff">PIN: ${escapeXml(table.pin)}</text><text x="210" y="490" text-anchor="middle" font-family="Arial,sans-serif" font-size="22" font-weight="700" fill="#1C1917">Scan to Order &amp; Pay</text><text x="210" y="520" text-anchor="middle" font-family="Arial,sans-serif" font-size="14" fill="#57534e">Enter the PIN printed above</text></svg>`;
    const blob = new Blob([cardSvg], { type: "image/svg+xml;charset=utf-8" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `table-${pad(table.n)}-tent-card.svg`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };

  const downloadPdf = (payload) => {
    try {
      downloadGstInvoicePdf(payload);
    } catch (pdfError) {
      setError(pdfError.message || "Could not generate the GST receipt PDF.");
    }
  };

  const downloadTableBill = (table, bill) => downloadPdf({
    restaurant,
    table: {
      table_number: table.n,
      order_type: table.orderType || "dine_in",
      token_no: table.tokenNo || null,
      vehicle_no: table.vehicleNo || null,
    },
    session: {
      id: table.sessionId,
      guestName: table.guestName || (table.guests ? "Guest" : ""),
      order_type: table.orderType || "dine_in",
      token_no: table.tokenNo || null,
      vehicle_no: table.vehicleNo || null,
    },
    rounds: table.apiRounds || [],
    invoice: null,
    bill: { subtotal: bill.sub, discount: bill.disc, cgst: bill.half, sgst: bill.sgst, grandTotal: bill.total },
  });

  const downloadInvoice = (entry) => {
    const invoice = entry.invoice;
    const session = invoice.table_sessions;
    downloadPdf({
      restaurant,
      table: {
        table_number: entry.table,
        order_type: entry.orderType || session?.order_type || "dine_in",
        token_no: entry.tokenNo || session?.token_no || null,
        vehicle_no: entry.vehicleNo || session?.vehicle_no || null,
      },
      session,
      rounds: session?.order_rounds || [],
      invoice,
      bill: {
        subtotal: invoice.subtotal,
        discount: invoice.discount_amount,
        cgst: invoice.cgst_amount,
        sgst: invoice.sgst_amount,
        grandTotal: invoice.grand_total,
      },
    });
  };

  const openInvoiceReceipt = (entry) => {
    const invoice = entry.invoice;
    const session = invoice.table_sessions;
    setReceiptData({
      restaurant,
      table: {
        table_number: entry.table,
        order_type: entry.orderType || session?.order_type || "dine_in",
        token_no: entry.tokenNo || session?.token_no || null,
        vehicle_no: entry.vehicleNo || session?.vehicle_no || null,
      },
      session,
      rounds: session?.order_rounds || [],
      invoice,
      bill: {
        subtotal: invoice.subtotal,
        discount: invoice.discount_amount,
        cgst: invoice.cgst_amount,
        sgst: invoice.sgst_amount,
        grandTotal: invoice.grand_total,
      },
    });
    setReceipt(true);
  };

  const menuList = menu.filter((d) => {
    const query = q.trim().toLowerCase();
    return (cat === "All" || d.cat === cat) && (
      !query ||
      d.name.toLowerCase().includes(query) ||
      (d.nameHi || "").toLowerCase().includes(query) ||
      (d.cat || "").toLowerCase().includes(query) ||
      (d.catHi || "").toLowerCase().includes(query)
    );
  });
  const categories = ["All", ...new Set(menu.map((item) => item.cat))];
  const kpis = [
    ["Today’s Revenue", R(revenue), "+14% vs yesterday", TrendingUp, "text-[#16A34A]"],
    ["Active Tables", `${occ} / ${tables.length}`, "Occupied", Armchair, "text-[#D97706]"],
    ["Total Orders Today", String(metrics.totalOrders || 0), "Across all tables", ChefHat, "text-[#EA580C]"],
    ["Pending Cash/UPI Bills", R(pending), `${tables.filter((t) => t.status === "bill").length} bill requests`, IndianRupee, "text-red-600"],
  ];

  return (
    <div className={`min-h-screen bg-canvas text-ink md:flex ${view === "qr" ? "qr-print-view" : ""}`}>
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-[#34232F] bg-[#1F131B] p-4 text-white lg:flex print:hidden">
        <div className="mb-8 flex items-center gap-2"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#6B214F] text-white shadow-[0_0_24px_rgba(107,33,79,.55)]"><QrCode size={22} /></span><div><p className="font-extrabold leading-none tracking-tight">TableTap</p><p className="text-xs text-[#B8A5B2]">Owner workspace</p></div></div>
        <nav className="space-y-1">{NAV.map(([k, l, Ic]) => <button key={k} onClick={() => setView(k)} className={`relative flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left font-bold ${view === k ? "text-white" : "text-stone-300 hover:bg-white/[.06] hover:text-white"}`}>
          {view === k && <motion.span layoutId="admin-nav" className="absolute inset-0 rounded-xl bg-[#6B214F]" />}
          <Ic size={20} className="relative" /><span className="relative">{l}</span>
        </button>)}</nav>
        <a
          href="/kds"
          target="_blank"
          rel="noopener noreferrer"
          className="mt-3 flex min-h-[44px] items-center gap-2.5 rounded-xl border border-white/15 bg-white/[.06] px-3 py-2.5 text-sm font-bold text-stone-200 transition hover:bg-[#6B214F]/60 hover:text-white"
        >
          <ChefHat size={18} className="shrink-0" />
          <span className="flex-1">Open Kitchen Display</span>
          <ExternalLink size={14} className="shrink-0 opacity-75" />
        </a>
        <a
          href="/waiter"
          target="_blank"
          rel="noopener noreferrer"
          className="mt-2 flex min-h-[44px] items-center gap-2.5 rounded-xl border border-white/15 bg-white/[.04] px-3 py-2.5 text-sm font-bold text-stone-300 transition hover:bg-[#4D7C0F]/60 hover:text-white"
        >
          <UtensilsCrossed size={17} className="shrink-0" />
          <span className="flex-1">Waiter / Staff App</span>
          <ExternalLink size={14} className="shrink-0 opacity-75" />
        </a>
        <div className="mt-auto rounded-2xl border border-white/10 bg-white/[.04] p-3"><p className="truncate text-xs font-bold text-stone-200">{restaurantName}</p><p className="mt-1 flex items-center gap-1.5 text-[10px] text-stone-400"><span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />Live database sync</p></div>
        <button onClick={logout} className="mt-3 flex items-center gap-2 rounded-xl border border-white/10 px-3 py-2.5 text-sm font-bold text-stone-300 hover:bg-white/[.06] hover:text-white"><LogOut size={17} />Logout</button>
      </aside>

      <header className="sticky top-0 z-40 flex items-center gap-3 border-b border-[#E8DCE5] bg-[#FAF6F9]/95 px-4 py-3 backdrop-blur-md lg:hidden print:hidden">
        <button aria-label="Open navigation" onClick={() => setMobileNav(true)} className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#E8DCE5] bg-white"><Menu size={20} /></button>
        <div className="min-w-0 flex-1"><p className="truncate font-extrabold">{restaurantName}</p><p className="text-xs text-[#63545E]">TableTap Admin</p></div>
        <button onClick={logout} className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#E8DCE5] bg-white" aria-label="Logout"><LogOut size={18} /></button>
      </header>
      <AnimatePresence>
        {mobileNav && (
          <>
            <motion.button aria-label="Close navigation" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setMobileNav(false)} className="fixed inset-0 z-[70] bg-[#1F131B]/55 backdrop-blur-sm lg:hidden" />
            <motion.aside initial={{ x: "-100%" }} animate={{ x: 0 }} exit={{ x: "-100%" }} transition={{ type: "spring", stiffness: 420, damping: 38 }} className="fixed inset-y-0 left-0 z-[71] w-[82%] max-w-xs bg-[#1F131B] p-4 text-white lg:hidden print:hidden">
              <div className="mb-6 flex items-center justify-between"><div className="flex items-center gap-2"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#6B214F]"><QrCode size={21} /></span><b>TableTap</b></div><button onClick={() => setMobileNav(false)} className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/10"><X size={20} /></button></div>
              <nav className="space-y-1">{NAV.map(([k, l, Ic]) => <button key={k} onClick={() => { setView(k); setMobileNav(false); }} className={`relative flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left font-bold ${view === k ? "text-white" : "text-stone-300"}`}>
                {view === k && <motion.span layoutId="admin-mobile-nav" className="absolute inset-0 rounded-xl bg-[#6B214F]" />}<Ic size={20} className="relative" /><span className="relative">{l}</span>
              </button>)}</nav>
              <a
                href="/kds"
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setMobileNav(false)}
                className="mt-4 flex min-h-[44px] items-center gap-2.5 rounded-xl border border-white/15 bg-white/[.06] px-3 py-2.5 text-sm font-bold text-stone-200 transition hover:bg-[#6B214F]/60 hover:text-white"
              >
                <ChefHat size={18} className="shrink-0" />
                <span className="flex-1">Open Kitchen Display</span>
                <ExternalLink size={14} className="shrink-0 opacity-75" />
              </a>
              <a
                href="/waiter"
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setMobileNav(false)}
                className="mt-2 flex min-h-[44px] items-center gap-2.5 rounded-xl border border-white/15 bg-white/[.04] px-3 py-2.5 text-sm font-bold text-stone-300 transition hover:bg-[#4D7C0F]/60 hover:text-white"
              >
                <UtensilsCrossed size={17} className="shrink-0" />
                <span className="flex-1">Waiter / Staff App</span>
                <ExternalLink size={14} className="shrink-0 opacity-75" />
              </a>
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      <div className="min-w-0 flex-1 pb-24 md:pb-8">
        <header className="space-y-4 p-4 md:p-6 print:hidden">
          <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-3 rounded-2xl border border-[#EAE4DA] bg-white px-4 py-2.5 shadow-card"><Store size={22} className="text-saffron" /><div><p className="font-extrabold leading-tight">{restaurantName}</p><p className="text-xs text-stone-500">GSTIN: {gstin || "Not configured"}</p></div></div>
            <button onClick={logout} className="ml-auto flex items-center gap-2 rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm font-bold hover:bg-stone-50"><LogOut size={17} />Logout</button>
            <button onClick={refreshTables} className="flex items-center gap-2 rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm font-bold hover:bg-stone-50"><RefreshCw size={17} />Refresh</button>
            <div className="ml-auto flex items-center gap-3 rounded-2xl border border-[#E7E5E4] bg-white px-4 py-2.5">
              <span className="relative flex h-3 w-3"><span className={`absolute h-full w-full rounded-full ${open ? "animate-ping bg-emerald-400" : ""}`} /><span className={`relative h-3 w-3 rounded-full ${open ? "bg-[#16A34A]" : "bg-stone-400"}`} /></span>
              <span className="text-sm font-bold">{open ? "Store Open • Accepting QR Orders" : "Store Closed • QR Orders Paused"}</span>
              <Toggle on={open} set={setRestaurantOpen} label="Restaurant open for orders" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {kpis.map(([l, v, s, Ic, c]) => <Card key={l} cls="p-4"><div className="flex items-center justify-between"><p className="text-xs font-bold uppercase tracking-wide text-stone-500">{l}</p><Ic size={18} className={c} /></div><p className="mt-1 text-2xl font-black md:text-3xl">{v}</p><p className={`text-xs font-semibold ${c}`}>{s}</p></Card>)}
          </div>
        </header>

        <main className="px-4 md:px-6">
          {error && <p role="alert" className="mb-4 rounded-xl bg-red-50 px-4 py-3 font-semibold text-red-700 print:hidden">{error}</p>}
          {view === "tables" && (() => {
            const parcelCount = quickOrders.filter((o) => o.orderType === "takeaway").length;
            const carCount = quickOrders.filter((o) => o.orderType === "car_dine_in").length;
            const shownQuick = quickOrders.filter((o) => orderFilter === "all" || o.orderType === orderFilter);
            const showDineIn = orderFilter === "all" || orderFilter === "dine_in";
            const showQuick = (orderFilter === "all" || orderFilter === "takeaway" || orderFilter === "car_dine_in") && shownQuick.length > 0;
            return (
            <section className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="mr-auto text-xl font-black">Live Table Status</h2>
                <button
                  type="button"
                  onClick={() => setQuickModalOpen(true)}
                  className="flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#6B214F] px-3.5 py-2 text-sm font-extrabold text-white shadow-sm transition hover:bg-[#50163B]"
                >
                  <ShoppingBag size={16} /> New Parcel / Car Order
                </button>
                <button onClick={rotateAllPins} className="flex min-h-[42px] items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm font-bold"><RefreshCw size={16} />Rotate All PINs</button>
                <button onClick={createTable} className="flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#EA580C] px-3 py-2 text-sm font-extrabold text-white"><Plus size={17} />Add Table</button>
              </div>
              <div className="flex flex-wrap gap-2">
                {[
                  ["all", `All (${tables.length + quickOrders.length})`],
                  ["dine_in", `Dine-In (${tables.length})`],
                  ["takeaway", `Parcel (${parcelCount})`],
                  ["car_dine_in", `Car Dine-In (${carCount})`],
                ].map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setOrderFilter(key)}
                    aria-pressed={orderFilter === key}
                    className={`min-h-[38px] rounded-full border px-3.5 text-xs font-extrabold transition ${
                      orderFilter === key
                        ? "border-[#6B214F] bg-[#6B214F] text-white"
                        : "border-[#E8DCE5] bg-white text-[#63545E] hover:border-[#6B214F]"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {showQuick && (
                <div className="space-y-2">
                  <p className="text-xs font-extrabold uppercase tracking-wide text-[#63545E]">
                    Active Parcel &amp; Car Dine-In Orders
                  </p>
                  <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-4">
                    {shownQuick.map((order) => {
                      const c = calc(order);
                      const mins = Math.floor((now - order.since) / 60000);
                      const isCar = order.orderType === "car_dine_in";
                      return (
                        <motion.div
                          key={order.id}
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          whileHover={{ y: -2 }}
                          onClick={() => setSel(order.id)}
                          className={`cursor-pointer rounded-2xl border-2 bg-white p-4 shadow-card transition-shadow hover:shadow-warm ${
                            isCar ? "border-[#6B214F]" : "border-[#4D7C0F]"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold text-white ${
                                isCar ? "bg-[#6B214F]" : "bg-[#4D7C0F]"
                              }`}
                            >
                              {isCar ? <Car size={12} /> : <ShoppingBag size={12} />}
                              {isCar ? `CAR • ${order.tokenNo}` : `PARCEL • ${order.tokenNo}`}
                            </span>
                          </div>
                          {isCar && order.vehicleNo && (
                            <p className="mt-1.5 font-mono text-sm font-black tracking-wide text-[#6B214F]">
                              {order.vehicleNo}
                            </p>
                          )}
                          <p className="mt-2 font-mono text-2xl font-bold text-ink tabular-nums">
                            {R(c.total)}
                          </p>
                          <p className="mt-0.5 text-xs text-[#63545E]">
                            {order.guestName ? `${order.guestName} • ` : ""}{mins} min • {order.rounds.length} Round{order.rounds.length !== 1 ? "s" : ""}
                          </p>
                        </motion.div>
                      );
                    })}
                  </div>
                </div>
              )}

              {(orderFilter === "takeaway" || orderFilter === "car_dine_in") && shownQuick.length === 0 && (
                <div className="rounded-2xl border border-dashed border-[#E8DCE5] bg-white px-5 py-10 text-center">
                  <p className="font-bold text-[#1F131B]">No active {orderFilter === "car_dine_in" ? "Car Dine-In" : "Parcel"} orders</p>
                  <button
                    type="button"
                    onClick={() => setQuickModalOpen(true)}
                    className="mt-3 inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#6B214F] px-4 text-sm font-extrabold text-white hover:bg-[#50163B]"
                  >
                    <Plus size={16} /> Create Order
                  </button>
                </div>
              )}

              {showDineIn && (
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-4">
                {tables.map((t) => {
                  const c = calc(t), mins = Math.floor((now - t.since) / 60000), rounds = t.rounds.filter((r) => r.length).length;
                  const sty = t.status === "free" ? "border-[#16A34A]" : t.status === "occupied" ? "border-[#D97706]" : "border-rose-600 bg-rose-50";
                  const badge = t.status === "free" ? ["Free", "bg-emerald-100 text-emerald-800"] : t.status === "occupied" ? ["Occupied • Dining", "bg-amber-100 text-amber-800"] : ["Bill Requested", "bg-rose-600 text-white"];
                  return (
                    <motion.div key={t.n} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} whileHover={{ y: -2 }} onClick={() => t.status !== "free" && setSel(t.n)} className={`rounded-2xl border-2 p-4 shadow-card transition-shadow hover:shadow-warm ${t.status === "free" ? "bg-white" : "cursor-pointer bg-white"} ${sty}`}>
                      <div className="flex items-start justify-between gap-1"><p className="text-xl font-black">Table #{pad(t.n)}</p></div>
                      <span className={`mt-1 inline-block rounded-full px-2.5 py-0.5 text-xs font-bold ${badge[1]}`}>{badge[0]}</span>
                      {t.status === "free" ? (
                        <div className="mt-3"><p className="text-sm text-stone-500">Table PIN</p><p className="font-mono text-2xl font-black tracking-[0.2em] text-[#16A34A]">{t.pin}</p>
                          <button onClick={(event) => { event.stopPropagation(); deleteTable(t); }} className="mt-3 flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-bold text-red-700 hover:bg-red-50"><Trash2 size={14} />Delete Table</button>
                        </div>
                      ) : t.status === "bill" ? (
                        <div className="mt-3"><p className="text-sm text-rose-700">Total payable</p><p className="font-mono text-2xl font-bold text-rose-700 tabular-nums">{R(c.total)}</p><p className="text-xs text-stone-600">{t.guests} guests • {mins} min • {rounds} Round{rounds !== 1 ? "s" : ""}</p></div>
                      ) : (
                        <div className="mt-3 space-y-0.5 text-sm text-stone-600"><p className="font-mono text-2xl font-bold text-ink tabular-nums">{R(c.sub)}</p><p className="flex items-center gap-1"><Users size={14} />{t.guests} guests</p><p className="flex items-center gap-1"><Timer size={14} />{mins} min</p><p>{rounds} Round{rounds !== 1 ? "s" : ""}</p></div>
                      )}
                    </motion.div>
                  );
                })}
              </div>
              )}
            </section>
            );
          })()}

          {view === "menu" && (
            <section>
              <div className="mb-3 flex flex-wrap items-center gap-3">
                <h2 className="mr-auto text-xl font-black">Live Menu</h2>
                <div className="relative w-full sm:w-64"><Search size={16} className="absolute left-3 top-3 text-stone-400" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search dishes…" className={inp + " pl-9"} /></div>
                <button type="button" onClick={resetDailyStock} className="flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#D4E4B8] bg-[#F2F7E8] px-3.5 py-2 text-sm font-extrabold text-[#4D7C0F] hover:bg-[#E7F0D6]"><RefreshCw size={15} />Reset Today&apos;s Stock</button>
                <button onClick={() => openDishForm()} className="flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#EA580C] px-3 py-2.5 text-sm font-extrabold text-white"><Plus size={17} />Add New Dish</button>
              </div>
              <div className="mb-3 flex gap-2 overflow-x-auto pb-1">{categories.map((c) => <button key={c} onClick={() => setCat(c)} className={`shrink-0 rounded-full border px-4 py-1.5 text-sm font-bold ${cat === c ? "border-[#EA580C] bg-[#EA580C] text-white" : "border-[#E7E5E4] bg-white text-stone-600"}`}>{c}</button>)}</div>
              <div className="space-y-2">
                {menuList.length === 0 && <p className="py-10 text-center text-stone-500">No dishes found.</p>}
                {menuList.map((d) => (
                  <Card key={d.id} cls={`flex flex-wrap items-center gap-3 p-3 ${d.stock ? "" : "bg-stone-50"}`}>
                    <div className={`flex min-w-[200px] flex-1 items-center gap-3 ${d.stock ? "" : "opacity-50"}`}>
                      <DishThumbnail src={d.imageUrl} alt={d.name} className="h-11 w-11" iconSize={16} />
                      <VegMark veg={d.veg} />
                      <div className="min-w-0"><p className="truncate font-extrabold">{d.name}</p><div className="flex flex-wrap items-center gap-1.5"><span className="rounded-md bg-stone-100 px-2 py-0.5 text-xs font-semibold text-stone-600">{d.cat}</span>{(d.nameHi || d.catHi || d.descriptionHi) && <span title={d.nameHi || "Hindi translation saved"} className="rounded-md border border-[#D4E4B8] bg-[#F2F7E8] px-1.5 py-0.5 text-[11px] font-extrabold text-[#4D7C0F]">हिं</span>}{(d.modifiers?.length || 0) > 0 && <span className="rounded-md border border-[#E8DCE5] bg-[#FDF2F8] px-2 py-0.5 text-[11px] font-bold text-[#6B214F]">{d.modifiers.length} option{d.modifiers.length !== 1 ? "s" : ""}</span>}</div></div>
                    </div>
                    <div className={`text-sm ${d.stock ? "" : "opacity-50"}`}><p>{d.half !== null && <span className="mr-3 text-stone-500">Half <b className="text-[#1C1917]">{R(d.half)}</b></span>}<span className="text-stone-500">{d.half !== null ? "Full" : "Price"} <b className="text-[#1C1917]">{R(d.full)}</b></span></p></div>
                    {d.dailyStockLimit !== null && (() => {
                      const rem = Math.max(0, Number(d.dailyStockRemaining ?? 0));
                      const badgeCls = rem === 0
                        ? "border-rose-200 bg-rose-50 text-rose-700"
                        : rem <= 5
                          ? "border-amber-300 bg-amber-50 text-amber-800"
                          : "border-[#D4E4B8] bg-[#F2F7E8] text-[#4D7C0F]";
                      return (
                        <span className={`rounded-full border px-2.5 py-1 font-mono text-xs font-extrabold tabular-nums ${badgeCls}`}>
                          {rem === 0 ? `0 / ${d.dailyStockLimit} • Auto-86` : `${rem} / ${d.dailyStockLimit} left`}
                        </span>
                      );
                    })()}
                    {!d.stock && d.dailyStockLimit === null && <span className="rounded-full bg-stone-200 px-2.5 py-1 text-xs font-bold text-stone-600">Hidden from QR Menu</span>}
                    <div className="ml-auto flex items-center gap-3">
                      <span className={`text-xs font-bold ${d.stock ? "text-[#16A34A]" : "text-stone-500"}`}>{d.stock ? "In Stock" : "Sold Out"}</span>
                      <Toggle on={d.stock} set={async (value) => {
                        if (await updateMenuItem(d.id, { is_available: value })) {
                          setMenu((items) => items.map((item) => item.id === d.id ? { ...item, stock: value } : item));
                        }
                      }} label={`${d.name} in stock`} />
                      <button aria-label={`Edit ${d.name}`} onClick={() => openDishForm(d)} className="flex items-center gap-1 rounded-lg p-2 text-xs font-bold text-stone-600 hover:bg-stone-100"><Pencil size={16} />Edit Dish</button>
                      <button aria-label={`Delete ${d.name}`} onClick={() => deleteMenuItem(d)} className="flex items-center gap-1 rounded-lg p-2 text-xs font-bold text-red-600 hover:bg-red-50"><Trash2 size={16} />Delete Dish</button>
                    </div>
                  </Card>
                ))}
              </div>
            </section>
          )}

          {view === "qr" && (
            <section>
              <div className="mb-4 flex flex-wrap items-center gap-3 print:hidden">
                <h2 className="mr-auto text-xl font-black">Table QR Tent Cards</h2>
                <button onClick={() => window.print()} className="flex items-center gap-1.5 rounded-xl bg-[#EA580C] px-4 py-2.5 text-sm font-extrabold text-white"><Printer size={18} /> Print All QR Tent Cards</button>
              </div>
              <div className="qr-print-cards grid gap-4 sm:grid-cols-2 xl:grid-cols-3 print:grid-cols-2">
                {tables.map((t) => (
                  <div key={t.n} className="qr-print-card break-inside-avoid rounded-2xl border-2 border-[#1C1917] bg-white p-5 text-center">
                    <p className="flex items-center justify-center gap-1.5 text-sm font-extrabold uppercase tracking-wider text-[#EA580C]"><ChefHat size={16} />{restaurantName}</p>
                    <p className="mt-1 text-4xl font-black">TABLE #{pad(t.n)}</p>
                    <div ref={(element) => { if (element) qrRefs.current.set(t.id, element); else qrRefs.current.delete(t.id); }} className="mx-auto my-3 w-44">
                      {origin && <QRCodeSVG value={urlFor(origin, restaurantSlug, t.n)} size={176} level="H" includeMargin title={`Table ${pad(t.n)} check-in QR code`} />}
                    </div>
                    <p className="inline-block rounded-lg bg-[#1C1917] px-4 py-1.5 font-mono text-lg font-black tracking-widest text-white">Session PIN: {t.pin}</p>
                    <p className="mt-2 text-base font-extrabold">Scan to Order &amp; Pay</p>
                    <p className="text-xs text-stone-500">1. Scan • 2. Enter the PIN • 3. Order &amp; pay by UPI or cash</p>
                    <div className="mt-3 flex gap-2 print:hidden">
                      <button onClick={() => downloadQr(t)} className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#E7E5E4] py-2 text-sm font-bold hover:bg-stone-50"><Download size={15} /> Download SVG</button>
                      <button onClick={() => rotate(t)} className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#E7E5E4] py-2 text-sm font-bold hover:bg-stone-50"><RefreshCw size={15} /> Regenerate PIN</button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {view === "sales" && (() => {
            const by = (m) => dailyInv.filter((i) => i.mode === m).reduce((s, i) => s + i.total, 0);
            const tot = revenue || 1, gstT = dailyInv.reduce((s, i) => s + i.gst, 0);
            const list = inv.filter((i) => pf === "All" || i.bucket === pf);
            return (
              <section className="space-y-4">
                <Gstr1ExportCard restaurantSlug={restaurantSlug} />
                <h2 className="text-xl font-black">Daily Sales &amp; GST Summary</h2>
                <Card cls="p-5">
                  <p className="mb-3 text-sm font-bold uppercase tracking-wide text-stone-500">Payment mode breakdown</p>
                  <div className="flex h-5 overflow-hidden rounded-full bg-stone-100">{["Counter UPI", "Online UPI", "Cash", "Card"].map((m) => <div key={m} style={{ width: `${(by(m) / tot) * 100}%`, background: MODE_COL[m] }} />)}</div>
                  <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">{["Counter UPI", "Online UPI", "Cash", "Card"].map((m) => { const Ic = MODE_ICON[m]; return <div key={m}><p className="flex items-center gap-1.5 text-sm font-bold"><span className="h-3 w-3 rounded-full" style={{ background: MODE_COL[m] }} /><Ic size={14} />{m}</p><p className="text-xl font-black">{R(by(m))}</p><p className="text-xs text-stone-500">{Math.round((by(m) / tot) * 100)}%</p></div>; })}</div>
                  <p className="mt-4 border-t border-[#E7E5E4] pt-3 text-sm text-stone-600">Total sales <b className="text-[#1C1917]">{R(revenue)}</b> • GST collected (5%) <b className="text-[#1C1917]">{R2(gstT)}</b> • CGST {R2(gstT / 2)} + SGST {R2(gstT / 2)}</p>
                </Card>
                <div className="flex flex-wrap gap-2">{["All", "UPI", "Cash", "Card"].map((m) => <button key={m} onClick={() => setPf(m)} className={`rounded-full border px-4 py-1.5 text-sm font-bold ${pf === m ? "border-[#EA580C] bg-[#EA580C] text-white" : "border-[#E7E5E4] bg-white text-stone-600"}`}>{m}</button>)}</div>
                <Card cls="overflow-x-auto">
                  <table className="w-full min-w-[860px] text-left text-sm">
                    <thead className="border-b border-[#E7E5E4] text-xs uppercase text-stone-500"><tr><th className="p-3">Invoice</th><th>Table</th><th>Paid at</th><th>Mode</th><th className="text-right">GST</th><th className="p-3 text-right">Total</th><th className="p-3">Receipt</th></tr></thead>
                    <tbody>{list.map((i) => {
                      const invMeta = getOrderMeta({
                        orderType: i.orderType,
                        tokenNo: i.tokenNo,
                        vehicleNo: i.vehicleNo,
                        tableNumber: i.table,
                      });
                      return <tr key={i.no} className="border-b border-stone-100 last:border-0"><td className="p-3 font-mono font-bold">{i.no}</td><td className="whitespace-nowrap">{invMeta.orderType === "dine_in" ? `#${pad(i.table)}` : invMeta.csvLabel}</td><td>{new Date(i.time).toLocaleString("en-IN", { dateStyle: "short", timeStyle: "short" })}</td><td><span className="rounded-full px-2.5 py-0.5 text-xs font-bold text-white" style={{ background: MODE_COL[i.mode] }}>{i.mode}</span></td><td className="text-right">{R2(Number(i.invoice.cgst_amount) + Number(i.invoice.sgst_amount))}</td><td className="p-3 text-right font-extrabold">{R(i.total)}</td><td className="p-3"><div className="flex items-center gap-1.5"><button onClick={() => openInvoiceReceipt(i)} className="min-h-[40px] whitespace-nowrap rounded-lg border border-[#E8DCE5] bg-[#FDF2F8] px-2.5 py-1.5 text-xs font-bold text-[#6B214F] hover:bg-[#F9E3EE]">Print / Share</button><button onClick={() => downloadInvoice(i)} className="min-h-[40px] whitespace-nowrap rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs font-bold hover:bg-stone-50">Download PDF</button></div></td></tr>;
                    })}</tbody>
                  </table>
                  {list.length === 0 && <p className="p-6 text-center text-stone-500">No invoices for this filter.</p>}
                </Card>
              </section>
            );
          })()}
          {view === "reports" && <ReportsPanel restaurantSlug={restaurantSlug} />}
          {view === "audit" && <AuditLogView restaurantSlug={restaurantSlug} />}
          {view === "settings" && (
            <section className="max-w-2xl space-y-4">
              <div>
                <h2 className="text-xl font-black">Restaurant Settings</h2>
                <p className="mt-1 text-sm text-stone-500">Manage staff access for {restaurantName}. Staff can sign in to the Kitchen Display System.</p>
              </div>
              <Card cls="p-5">
                <h3 className="mb-1 text-lg font-extrabold">Create Staff Account</h3>
                <p className="mb-4 text-sm text-stone-500">Kitchen staff sign in to <b>/kds</b>; Waiters sign in to <b>/waiter</b> to punch orders without a PIN.</p>
                <form onSubmit={createStaff} className="space-y-3">
                  <label className="block text-sm font-bold">Full name
                    <input required minLength={2} maxLength={120} value={staffForm.fullName} onChange={(event) => setStaffForm({ ...staffForm, fullName: event.target.value })} className={inp + " mt-1"} />
                  </label>
                  <label className="block text-sm font-bold">Email
                    <input required type="email" maxLength={254} value={staffForm.email} onChange={(event) => setStaffForm({ ...staffForm, email: event.target.value })} className={inp + " mt-1"} />
                  </label>
                  <label className="block text-sm font-bold">Temporary password (12+ characters)
                    <input required type="password" minLength={12} maxLength={128} autoComplete="new-password" value={staffForm.password} onChange={(event) => setStaffForm({ ...staffForm, password: event.target.value })} className={inp + " mt-1"} />
                  </label>
                  <label className="block text-sm font-bold">Role
                    <select value={staffForm.role} onChange={(event) => setStaffForm({ ...staffForm, role: event.target.value })} className={inp + " mt-1"}>
                      <option value="kitchen">Kitchen Staff</option>
                      <option value="waiter">Waiter</option>
                    </select>
                  </label>
                  <button disabled={busy} type="submit" className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#EA580C] py-3 font-extrabold text-white disabled:opacity-60"><Plus size={18} />{busy ? "Creating account…" : "Create Staff Account"}</button>
                </form>
              </Card>
            </section>
          )}
        </main>
      </div>

      {dishForm && (
        <Modal title={dishEditing ? "Edit Dish" : "Add New Dish"} onClose={() => { setDishForm(null); setDishEditing(null); }} wide>
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm font-bold">Dish name
                <input value={dishForm.name} onChange={(event) => setDishForm({ ...dishForm, name: event.target.value })} maxLength={150} className={inp + " mt-1"} />
              </label>
              <label className="text-sm font-bold">Category
                <input value={dishForm.category} onChange={(event) => setDishForm({ ...dishForm, category: event.target.value })} maxLength={80} className={inp + " mt-1"} />
              </label>
            </div>
            <label className="block text-sm font-bold">Description
              <textarea value={dishForm.description} onChange={(event) => setDishForm({ ...dishForm, description: event.target.value })} maxLength={2000} rows={3} className={inp + " mt-1"} />
            </label>
            <div className="space-y-3 rounded-xl border border-[#D4E4B8] bg-[#F2F7E8]/60 p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-extrabold uppercase tracking-wider text-[#4D7C0F]">
                  Hindi / Regional Script (Optional · देवनागरी)
                </p>
                <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-extrabold text-[#4D7C0F]">हिं</span>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-sm font-bold text-[#1F131B]">Hindi / Regional Name (नाम)
                  <input value={dishForm.name_hi} onChange={(event) => setDishForm({ ...dishForm, name_hi: event.target.value })} maxLength={160} placeholder="जैसे: पनीर बटर मसाला" className={inp + " mt-1"} />
                </label>
                <label className="text-sm font-bold text-[#1F131B]">Hindi Category (श्रेणी)
                  <input value={dishForm.category_hi} onChange={(event) => setDishForm({ ...dishForm, category_hi: event.target.value })} maxLength={100} placeholder="जैसे: मुख्य व्यंजन" className={inp + " mt-1"} />
                </label>
              </div>
              <label className="block text-sm font-bold text-[#1F131B]">Hindi Description (विवरण)
                <textarea value={dishForm.description_hi} onChange={(event) => setDishForm({ ...dishForm, description_hi: event.target.value })} maxLength={2000} rows={2} placeholder="वैकल्पिक — खाली छोड़ने पर अंग्रेज़ी विवरण दिखेगा" className={inp + " mt-1"} />
              </label>
            </div>
            <div className="flex items-start gap-3 rounded-xl border border-[#E8DCE5] bg-[#FAF6F9] p-3">
              <DishThumbnail src={dishForm.image_url} alt={dishForm.name || "Preview"} className="h-20 w-20" iconSize={24} />
              <div className="min-w-0 flex-1">
                <label className="block text-sm font-bold text-[#1F131B]">Dish Photo URL (HTTPS / Cloudinary / S3)
                  <input
                    type="url"
                    maxLength={500}
                    value={dishForm.image_url}
                    onChange={(event) => setDishForm({ ...dishForm, image_url: event.target.value })}
                    placeholder="https://res.cloudinary.com/..."
                    className={inp + " mt-1"}
                  />
                </label>
                <p className="mt-1 text-[11px] leading-snug text-[#63545E]">
                  Optional. Square WebP or Cloudinary URLs work best (auto-compressed to 400×400 for 4G).
                </p>
                {dishForm.image_url.trim() !== "" && !isValidHttpsImageUrl(dishForm.image_url) && (
                  <p className="mt-1 text-[11px] font-bold text-rose-700">
                    Enter a valid https:// URL (http://, data:, and javascript: are blocked).
                  </p>
                )}
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm font-bold">Full price (₹)
                <input type="number" min="0.01" step="0.01" value={dishForm.price_full} onChange={(event) => setDishForm({ ...dishForm, price_full: event.target.value })} className={inp + " mt-1"} />
              </label>
              <label className="flex items-center gap-2 self-end rounded-xl border border-stone-200 p-3 text-sm font-bold">
                <input type="checkbox" checked={dishForm.has_half_portion} onChange={(event) => setDishForm({ ...dishForm, has_half_portion: event.target.checked, price_half: event.target.checked ? dishForm.price_half : "" })} />
                Offer half portions
              </label>
              {dishForm.has_half_portion && <label className="text-sm font-bold">Half price (₹)
                <input type="number" min="0.01" step="0.01" value={dishForm.price_half} onChange={(event) => setDishForm({ ...dishForm, price_half: event.target.value })} className={inp + " mt-1"} />
              </label>}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm font-bold">Daily Plate Limit (blank = unlimited)
                <input type="number" min="1" step="1" value={dishForm.daily_stock_limit} onChange={(event) => {
                  const val = event.target.value;
                  setDishForm({
                    ...dishForm,
                    daily_stock_limit: val,
                    daily_stock_remaining: val === "" ? "" : (dishForm.daily_stock_remaining === "" ? val : dishForm.daily_stock_remaining),
                  });
                }} placeholder="e.g. 40" className={inp + " mt-1"} />
              </label>
              {dishForm.daily_stock_limit !== "" && (
                <label className="text-sm font-bold">Remaining Today
                  <input type="number" min="0" max={dishForm.daily_stock_limit} step="1" value={dishForm.daily_stock_remaining} onChange={(event) => setDishForm({ ...dishForm, daily_stock_remaining: event.target.value })} placeholder="e.g. 40" className={inp + " mt-1"} />
                </label>
              )}
            </div>
            <div className="space-y-2.5 rounded-xl border border-[#E8DCE5] bg-[#FAF6F9] p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-extrabold text-[#1F131B]">Customizations / Modifiers</p>
                <span className="text-[11px] font-semibold text-[#63545E]">Optional prep &amp; add-ons</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {MODIFIER_PRESETS.map((preset) => {
                  const exists = (dishForm.modifiers || []).some(
                    (m) => m.label.toLowerCase() === preset.toLowerCase(),
                  );
                  return (
                    <button
                      key={preset}
                      type="button"
                      disabled={exists}
                      onClick={() =>
                        setDishForm({
                          ...dishForm,
                          modifiers: [
                            ...(dishForm.modifiers || []),
                            { label: preset, extra_price: 0, is_active: true },
                          ],
                        })
                      }
                      className="min-h-[32px] rounded-full border border-[#E8DCE5] bg-white px-2.5 text-xs font-bold text-[#6B214F] transition hover:border-[#6B214F] disabled:opacity-40"
                    >
                      + {preset}
                    </button>
                  );
                })}
              </div>
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  maxLength={60}
                  value={newModLabel}
                  onChange={(event) => setNewModLabel(event.target.value)}
                  placeholder="Label (e.g. Extra Ghee)"
                  className={inp + " min-w-[140px] flex-1"}
                />
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={newModPrice}
                  onChange={(event) => setNewModPrice(event.target.value)}
                  placeholder="Extra ₹ (0 = free)"
                  className={inp + " w-32"}
                />
                <button
                  type="button"
                  onClick={() => {
                    const label = newModLabel.trim();
                    if (!label) return;
                    const price = Math.max(0, Number(newModPrice || 0));
                    setDishForm({
                      ...dishForm,
                      modifiers: [
                        ...(dishForm.modifiers || []),
                        { label, extra_price: Number.isFinite(price) ? price : 0, is_active: true },
                      ],
                    });
                    setNewModLabel("");
                    setNewModPrice("");
                  }}
                  className="min-h-[40px] rounded-xl bg-[#6B214F] px-3.5 text-xs font-extrabold text-white hover:bg-[#50163B]"
                >
                  Add
                </button>
              </div>
              {(dishForm.modifiers || []).length > 0 && (
                <div className="space-y-1.5">
                  {dishForm.modifiers.map((mod, idx) => (
                    <div
                      key={mod.id || `${mod.label}-${idx}`}
                      className="flex items-center justify-between gap-2 rounded-lg border border-[#E8DCE5] bg-white px-3 py-2 text-xs"
                    >
                      <span className="font-bold text-[#1F131B]">{mod.label}</span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-[#4D7C0F] tabular-nums">
                          {Number(mod.extra_price || 0) > 0 ? `+₹${Number(mod.extra_price).toFixed(0)}` : "Free"}
                        </span>
                        <button
                          type="button"
                          aria-label={`Remove ${mod.label}`}
                          onClick={() =>
                            setDishForm({
                              ...dishForm,
                              modifiers: dishForm.modifiers.filter((_, i) => i !== idx),
                            })
                          }
                          className="rounded p-1 text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="flex flex-wrap gap-4 rounded-xl bg-stone-50 p-3 text-sm font-semibold">
              <label className="flex items-center gap-2"><input type="checkbox" checked={dishForm.is_veg} onChange={(event) => setDishForm({ ...dishForm, is_veg: event.target.checked })} />Vegetarian</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={dishForm.is_bestseller} onChange={(event) => setDishForm({ ...dishForm, is_bestseller: event.target.checked })} />Bestseller</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={dishForm.is_available} onChange={(event) => setDishForm({ ...dishForm, is_available: event.target.checked })} />Available to order</label>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button onClick={() => { setDishForm(null); setDishEditing(null); }} className="rounded-xl border border-stone-300 py-3 font-bold">Cancel</button>
              <button onClick={saveDish} className="flex items-center justify-center gap-2 rounded-xl bg-[#16A34A] py-3 font-bold text-white"><Check size={17} />Save Dish</button>
            </div>
          </div>
        </Modal>
      )}

      <nav className="fixed inset-x-0 bottom-0 z-40 flex overflow-x-auto border-t border-[#E8DCE5] bg-white md:hidden print:hidden">
        {NAV.map(([k, l, Ic]) => <button key={k} onClick={() => setView(k)} className={`flex min-w-[68px] flex-1 shrink-0 flex-col items-center gap-0.5 py-2.5 text-[11px] font-bold ${view === k ? "text-[#6B214F]" : "text-[#63545E]"}`}><Ic size={20} /><span className="truncate">{l}</span></button>)}
      </nav>

      {cur && (() => {
        const c = discountedBill(calc(cur), discountInput, restaurant.gst_rate);
        return (
          <div className="fixed inset-0 z-50 flex justify-end print:hidden">
            <div className="absolute inset-0 bg-black/40" onClick={() => setSel(null)} />
            <aside className="relative flex h-full w-full max-w-md flex-col bg-white shadow-2xl">
              <div className="flex items-center justify-between border-b border-[#E7E5E4] p-4">
                <div>
                  <p className="text-xl font-black">
                    {cur.orderType === "takeaway"
                      ? `Parcel • ${cur.tokenNo}`
                      : cur.orderType === "car_dine_in"
                        ? `Car • ${cur.tokenNo}`
                        : `Table #${pad(cur.n)} Bill`}
                  </p>
                  <p className="text-sm text-stone-500">
                    {cur.orderType === "car_dine_in" && cur.vehicleNo ? `${cur.vehicleNo} • ` : ""}
                    {cur.guestName ? `${cur.guestName} • ` : `${cur.guests} guests • `}
                    {cur.status === "bill" ? "Bill requested" : cur.orderType === "dine_in" ? "Dining" : "Active"}
                  </p>
                </div>
                <button aria-label="Close" onClick={() => setSel(null)} className="rounded-full p-2 hover:bg-stone-100"><X size={22} /></button>
              </div>
              <div className="flex-1 space-y-4 overflow-y-auto p-4">
                {cur.rounds.flat().length === 0 && <p className="rounded-xl bg-stone-50 p-4 text-center text-sm text-stone-500">No items in this session.</p>}
                {cur.rounds.map((r, ri) => r.length > 0 && (
                  <div key={ri}><p className="mb-1 text-xs font-bold uppercase tracking-wide text-[#EA580C]">Round {ri + 1}</p>
                    {r.map((i, k) => (
                      <div key={i.id || k} className="flex items-center gap-2 py-1.5 text-sm">
                        <VegMark veg={i.veg} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate">{i.q} × {i.n}{i.portion ? ` (${i.portion})` : ""}</span>
                          {i.modifiers?.length > 0 && (
                            <span className="block text-[11px] font-semibold text-[#6B214F]">
                              {i.modifiers.map((m) => (Number(m.extra_price) > 0 ? `${m.label} (+₹${Number(m.extra_price).toFixed(0)})` : m.label)).join(", ")}
                            </span>
                          )}
                        </span>
                        <b className="font-mono tabular-nums">{R(i.q * i.p)}</b>
                        {i.id && (
                          <button
                            type="button"
                            aria-label={`Void ${i.n}`}
                            onClick={() => {
                              const linked = menu.find((entry) => entry.id === i.menuItemId);
                              const isTracked = Boolean(linked && linked.dailyStockLimit !== null);
                              setVoidTarget({ tableId: cur.id, tableNumber: cur.n, item: i, isTracked });
                              setVoidReason("");
                              setVoidRestock(isTracked);
                            }}
                            className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-bold text-rose-700 transition hover:bg-rose-100"
                          >
                            <Trash2 size={12} />
                            Void
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                ))}
                <div className="border-t border-stone-200 pt-3">
                  <button onClick={() => setWalkInOpen((value) => !value)} className="flex items-center gap-1.5 rounded-lg border border-stone-300 px-3 py-2 text-sm font-bold"><Plus size={16} />Add Walk-In Item</button>
                  {walkInOpen && (
                    <div className="mt-3 space-y-2 rounded-xl bg-stone-50 p-3">
                      <input value={walkInItem.name} onChange={(event) => setWalkInItem({ ...walkInItem, name: event.target.value })} maxLength={150} placeholder="Item name" className={inp} />
                      <div className="grid grid-cols-2 gap-2">
                        <label className="text-xs font-bold">Unit price (₹)<input type="number" min="0.01" step="0.01" value={walkInItem.unitPrice} onChange={(event) => setWalkInItem({ ...walkInItem, unitPrice: event.target.value })} className={inp + " mt-1"} /></label>
                        <label className="text-xs font-bold">Quantity<input type="number" min="1" max="99" step="1" value={walkInItem.quantity} onChange={(event) => setWalkInItem({ ...walkInItem, quantity: event.target.value })} className={inp + " mt-1"} /></label>
                      </div>
                      <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={walkInItem.isVeg} onChange={(event) => setWalkInItem({ ...walkInItem, isVeg: event.target.checked })} />Vegetarian</label>
                      <button disabled={busy || !cur.sessionId} onClick={() => addWalkInItem(cur)} className="w-full rounded-lg bg-[#EA580C] py-2.5 text-sm font-bold text-white disabled:opacity-50">{busy ? "Adding…" : "Add to Order"}</button>
                    </div>
                  )}
                </div>
                <div className="space-y-1 border-t-2 border-dashed border-stone-200 pt-3 text-sm">
                  <p className="flex justify-between"><span>Subtotal</span><b>{R2(c.sub)}</b></p>
                  {c.disc > 0 && <p className="flex justify-between text-[#16A34A]"><span>Discount</span><b>− {R2(c.disc)}</b></p>}
                  <p className="flex justify-between text-stone-600"><span>CGST (2.5%)</span><span>{R2(c.half)}</span></p>
                  <p className="flex justify-between text-stone-600"><span>SGST (2.5%)</span><span>{R2(c.sgst)}</span></p>
                  <p className="flex justify-between pt-1 text-xl font-black"><span>Grand Total</span><span>{R(c.total)}</span></p>
                </div>
              </div>
              <div className="space-y-2 border-t border-[#E7E5E4] p-4">
                <label className="block text-sm font-bold">Manual discount (₹)
                  <input type="number" min="0" max={calc(cur).sub} step="0.01" value={discountInput} onChange={(event) => setDiscountInput(event.target.value)} className={inp + " mt-1"} />
                </label>
                {Number(discountInput) > 0 && (
                  <label className="block text-xs font-bold text-[#63545E]">Discount reason (logged in Audit Log)
                    <input
                      type="text"
                      maxLength={300}
                      value={discountReason}
                      onChange={(event) => setDiscountReason(event.target.value)}
                      placeholder="e.g. Loyalty discount, service apology"
                      className={inp + " mt-1"}
                    />
                  </label>
                )}
                <div className="grid grid-cols-2 gap-2">
                  <button disabled={!calc(cur).sub} onClick={() => settle(cur, "cash", "Cash", Number(discountInput))} className="flex items-center justify-center gap-1.5 rounded-xl bg-[#16A34A] py-3 text-sm font-extrabold text-white disabled:opacity-40"><Banknote size={18} /> Mark Paid — Cash</button>
                  <button disabled={!calc(cur).sub} onClick={() => settle(cur, "counter_upi", "Counter UPI", Number(discountInput))} className="flex items-center justify-center gap-1.5 rounded-xl bg-[#EA580C] py-3 text-sm font-extrabold text-white disabled:opacity-40"><Smartphone size={18} /> Mark Paid — Counter UPI</button>
                </div>
                  <button onClick={() => downloadTableBill(cur, c)} className="flex w-full items-center justify-center gap-1.5 rounded-xl border-2 border-[#1C1917] py-3 text-sm font-extrabold"><Download size={18} /> Download GST Receipt (PDF)</button>
                  <button onClick={() => {
                    setReceiptData({
                      restaurant,
                      table: {
                        table_number: cur.n,
                        order_type: cur.orderType || "dine_in",
                        token_no: cur.tokenNo || null,
                        vehicle_no: cur.vehicleNo || null,
                      },
                      session: {
                        id: cur.sessionId,
                        guestName: cur.guestName || (cur.guests ? "Guest" : ""),
                        order_type: cur.orderType || "dine_in",
                        token_no: cur.tokenNo || null,
                        vehicle_no: cur.vehicleNo || null,
                      },
                      rounds: cur.apiRounds || [],
                      invoice: null,
                      bill: { subtotal: c.sub, discount: c.disc, cgst: c.half, sgst: c.sgst, grandTotal: c.total },
                    });
                    setReceipt(true);
                  }} className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-stone-300 py-2.5 text-sm font-bold"><Receipt size={18} /> Preview Bill</button>
              </div>
            </aside>
          </div>
        );
      })()}

      {receipt && receiptData && (() => {
        const bill = receiptData.bill;
        const items = (receiptData.rounds || []).flatMap((round) => round.order_items || round.items || []);
        return (
        <Modal title={receiptData.invoice ? "GST Receipt Preview" : "Unpaid GST Bill Preview"} onClose={() => setReceipt(false)}>
          <div className="rounded-xl border border-dashed border-stone-400 p-4 font-mono text-xs">
            <p className="text-center text-base font-black">{restaurantName.toUpperCase()}</p><p className="text-center">GSTIN: {gstin || "Not configured"}</p><p className="text-center">{receiptData.invoice ? "TAX INVOICE" : "UNPAID BILL PREVIEW"} • {new Date(receiptData.invoice?.paid_at || Date.now()).toLocaleString("en-IN")}</p>
            {restaurant.address && <p className="mt-1 text-center">{restaurant.address}</p>}
            {restaurant.phone && <p className="text-center">Phone: {restaurant.phone}</p>}
            {receiptData.invoice && <p className="mt-2">Invoice: {receiptData.invoice.invoice_number} • Payment: {paymentDetails(receiptData.invoice.payment_method).mode}</p>}
            <p className="mt-2">
              {(() => {
                const rcptMeta = getOrderMeta({
                  orderType: receiptData.table?.order_type || receiptData.session?.order_type || receiptData.invoice?.order_type,
                  tokenNo: receiptData.table?.token_no || receiptData.session?.token_no || receiptData.invoice?.token_no,
                  vehicleNo: receiptData.table?.vehicle_no || receiptData.session?.vehicle_no || receiptData.invoice?.vehicle_no,
                  tableNumber: receiptData.table?.table_number,
                });
                return rcptMeta.orderType === "dine_in"
                  ? `Table #${pad(receiptData.table.table_number)}`
                  : rcptMeta.receiptLabel;
              })()} • Guests: {receiptData.session?.guestName || receiptData.session?.guest_name || "—"}
            </p><hr className="my-2 border-stone-400" />
            {items.map((item, k) => {
              const quantity = Number(item.quantity ?? item.q ?? 0);
              const unitPrice = Number(item.unit_price ?? item.p ?? 0);
              return <p key={item.id || k} className="flex justify-between"><span>{quantity} x {item.item_name || item.name}{item.portion ? ` (${item.portion})` : ""}</span><span>{R2(quantity * unitPrice)}</span></p>;
            })}
            <hr className="my-2 border-stone-400" />
            <p className="flex justify-between"><span>Subtotal</span><span>{R2(bill.subtotal)}</span></p>
            {Number(bill.discount) > 0 && <p className="flex justify-between"><span>Discount</span><span>-{R2(bill.discount)}</span></p>}
            <p className="flex justify-between"><span>CGST 2.5%</span><span>{R2(bill.cgst)}</span></p><p className="flex justify-between"><span>SGST 2.5%</span><span>{R2(bill.sgst)}</span></p>
            <p className="mt-1 flex justify-between text-sm font-black"><span>GRAND TOTAL</span><span>{R(bill.grandTotal)}</span></p>
            <p className="mt-3 text-center">{receiptData.invoice ? "Thank you! Visit again." : "This is an unpaid bill preview, not a tax invoice."}</p>
          </div>
          <div className="mt-3">
            <ReceiptActionsBar
              invoice={receiptData.invoice}
              restaurant={receiptData.restaurant || restaurant}
              table={receiptData.table}
              session={receiptData.session}
              rounds={receiptData.rounds}
              bill={receiptData.bill}
              onDownloadPdf={() => downloadPdf(receiptData)}
            />
          </div>
          <button onClick={() => setReceipt(false)} className="mt-3 min-h-[44px] w-full rounded-xl bg-[#1F131B] py-3 font-bold text-white hover:bg-[#6B214F]">Close</button>
        </Modal>);
      })()}

      {voidTarget && (
        <Modal
          title={`Void / Cancel Item · Table #${pad(voidTarget?.tableNumber ?? "")}`}
          onClose={() => { if (!voidBusy) { setVoidTarget(null); setVoidReason(""); setVoidRestock(false); } }}
        >
          <div className="space-y-4">
            <div className="rounded-xl border border-[#E8DCE5] bg-[#FAF6F9] p-3">
              <p className="font-extrabold text-[#1F131B]">
                {voidTarget?.item?.q} × {voidTarget?.item?.n}
                {voidTarget?.item?.portion ? ` (${voidTarget.item.portion})` : ""}
              </p>
              <p className="mt-0.5 font-mono text-xs font-bold text-[#6B214F] tabular-nums">
                Removes {R2(Number(voidTarget?.item?.q ?? 0) * Number(voidTarget?.item?.p ?? 0))} from the running subtotal
              </p>
            </div>
            <div>
              <p className="mb-2 text-xs font-bold uppercase tracking-wide text-[#63545E]">Quick reasons</p>
              <div className="flex flex-wrap gap-2">
                {VOID_REASON_CHIPS.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => {
                      setVoidReason(chip);
                      if (chip === "Kitchen out of stock") setVoidRestock(false);
                      else if (voidTarget?.isTracked) setVoidRestock(true);
                    }}
                    className={`min-h-[36px] rounded-full border px-3 py-1 text-xs font-bold transition ${
                      voidReason === chip
                        ? "border-[#6B214F] bg-[#6B214F] text-white"
                        : "border-[#E8DCE5] bg-white text-[#63545E] hover:border-[#6B214F]"
                    }`}
                  >
                    {chip}
                  </button>
                ))}
              </div>
            </div>
            <label className="block text-sm font-bold text-[#1F131B]">
              Reason (required, min 3 characters)
              <textarea
                rows={3}
                maxLength={500}
                value={voidReason}
                onChange={(event) => setVoidReason(event.target.value)}
                placeholder="Explain why this item is being voided…"
                className="mt-1.5 w-full rounded-xl border border-[#E8DCE5] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#6B214F] focus:ring-2 focus:ring-[#FDF2F8]"
              />
            </label>
            {voidTarget?.isTracked && (
              <label className="flex items-center gap-2.5 rounded-xl border border-[#D4E4B8] bg-[#F2F7E8] px-3 py-2.5 text-sm font-bold text-[#4D7C0F]">
                <input
                  type="checkbox"
                  checked={voidRestock}
                  onChange={(event) => setVoidRestock(event.target.checked)}
                />
                Restock daily count (+{voidTarget?.item?.q})
              </label>
            )}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={voidBusy}
                onClick={() => { setVoidTarget(null); setVoidReason(""); setVoidRestock(false); }}
                className="min-h-[44px] rounded-xl border border-[#E8DCE5] bg-white font-bold text-[#1F131B]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={voidBusy || voidReason.trim().length < 3}
                onClick={submitVoidItem}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-rose-600 font-extrabold text-white transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Trash2 size={16} />
                {voidBusy ? "Voiding…" : "Confirm Void"}
              </button>
            </div>
          </div>
        </Modal>
      )}

      <AnimatePresence>
        {quickModalOpen && (
          <QuickOrderModal
            restaurantSlug={restaurantSlug}
            menu={menu}
            gstRate={Number(restaurant.gst_rate) || 5}
            onClose={() => setQuickModalOpen(false)}
            onCreated={(result) => {
              const token = result.session?.token_no || "";
              const label = result.session?.order_type === "car_dine_in" ? `Car ${token}` : `Parcel ${token}`;
              setQuickModalOpen(false);
              setToast(`${label} sent to Kitchen Display!`);
              refreshTables();
            }}
          />
        )}
      </AnimatePresence>

      {toast && <div className="fixed inset-x-0 bottom-20 z-[70] flex justify-center px-4 md:bottom-6 print:hidden"><div className="max-w-md rounded-2xl bg-[#1C1917] px-5 py-3 text-sm font-semibold text-white shadow-2xl">{toast}</div></div>}
    </div>
  );
}

export default App;
