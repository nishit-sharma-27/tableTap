import { formatTableCode, getOrderMeta } from "./order-labels";

const TIME_ZONE = "Asia/Kolkata";

const PAYMENT_LABELS = {
  cash: "Cash",
  counter_upi: "Counter UPI",
  upi_online: "Online UPI",
  upi: "Online UPI",
  card: "Card",
};

function toNumber(value) {
  if (value && typeof value.toNumber === "function") return value.toNumber();
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function roundMoney(value) {
  return Number(toNumber(value).toFixed(2));
}

export function formatInr(value) {
  return `₹${toNumber(value).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function paymentModeLabel(method) {
  if (!method) return "Pending";
  return PAYMENT_LABELS[method] || String(method);
}

export function formatIstDateTime(value) {
  const date = value instanceof Date ? value : new Date(value || Date.now());
  if (!Number.isFinite(date.getTime())) return "—";
  const parts = new Intl.DateTimeFormat("en-IN", {
    timeZone: TIME_ZONE,
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).formatToParts(date);
  const byType = Object.fromEntries(parts.map(({ type, value: part }) => [type, part]));
  const dayPeriod = (byType.dayPeriod || "").toUpperCase();
  return `${byType.day} ${byType.month} ${byType.year}, ${byType.hour}:${byType.minute} ${dayPeriod} IST`.trim();
}

export function formatTableNumber(tableNumber) {
  if (tableNumber === undefined || tableNumber === null || tableNumber === "") return "—";
  const text = String(tableNumber);
  return /^\d+$/.test(text) ? `#${text.padStart(2, "0")}` : `#${text}`;
}

export function extractReceiptItems({ invoice, rounds }) {
  const sourceRounds =
    rounds && rounds.length
      ? rounds
      : invoice?.table_sessions?.order_rounds || invoice?.order_rounds || [];

  const fromRounds = sourceRounds.flatMap((round) => {
    const items = round?.order_items || round?.items || [];
    return items.map((item) => {
      const quantity = toNumber(item.quantity ?? item.q ?? 0);
      const unitPrice = toNumber(item.unit_price ?? item.p ?? 0);
      const rawPortion = item.portion ? String(item.portion).trim() : "";
      const portion = rawPortion
        ? rawPortion.charAt(0).toUpperCase() + rawPortion.slice(1).toLowerCase()
        : "";
      const rawMods = item.selected_modifiers || item.modifiers || [];
      const modifiers = Array.isArray(rawMods)
        ? rawMods
            .filter((entry) => entry && entry.label)
            .map((entry) => ({
              label: String(entry.label).trim(),
              extra_price: roundMoney(entry.extra_price),
            }))
        : [];
      return {
        id: item.id || `${round?.round_number ?? ""}-${item.item_name || item.name}-${portion}-${modifiers.map((m) => m.label).join(",")}`,
        name: item.item_name || item.name || "Item",
        portion,
        modifiers,
        quantity,
        unitPrice,
        lineTotal: roundMoney(quantity * unitPrice),
      };
    });
  });

  if (fromRounds.length) return fromRounds;

  if (Array.isArray(invoice?.items)) {
    return invoice.items.map((item, index) => {
      const quantity = toNumber(item.quantity ?? item.q ?? 0);
      const unitPrice = toNumber(item.unit_price ?? item.p ?? 0);
      const rawPortion = item.portion ? String(item.portion).trim() : "";
      const portion = rawPortion
        ? rawPortion.charAt(0).toUpperCase() + rawPortion.slice(1).toLowerCase()
        : "";
      const rawMods = item.selected_modifiers || item.modifiers || [];
      const modifiers = Array.isArray(rawMods)
        ? rawMods
            .filter((entry) => entry && entry.label)
            .map((entry) => ({
              label: String(entry.label).trim(),
              extra_price: roundMoney(entry.extra_price),
            }))
        : [];
      return {
        id: item.id || `item-${index}`,
        name: item.item_name || item.name || "Item",
        portion,
        modifiers,
        quantity,
        unitPrice,
        lineTotal: roundMoney(quantity * unitPrice),
      };
    });
  }

  return [];
}

export function extractReceiptData({ invoice, restaurant, table, session, rounds, bill }) {
  const items = extractReceiptItems({ invoice, rounds });
  const subtotal = roundMoney(bill?.subtotal ?? invoice?.subtotal ?? 0);
  const discount = roundMoney(bill?.discount ?? invoice?.discount_amount ?? 0);
  const taxableValue = roundMoney(Math.max(0, subtotal - discount));
  const cgst = roundMoney(bill?.cgst ?? invoice?.cgst_amount ?? 0);
  const sgst = roundMoney(bill?.sgst ?? invoice?.sgst_amount ?? 0);
  const totalGst = roundMoney(cgst + sgst);
  const grandTotal = roundMoney(bill?.grandTotal ?? invoice?.grand_total ?? taxableValue + totalGst);

  const configuredRate = toNumber(bill?.gstRate ?? restaurant?.gst_rate ?? 0);
  const effectiveRate = taxableValue > 0 ? roundMoney((totalGst / taxableValue) * 100) : configuredRate;
  const gstRate = effectiveRate > 0 ? effectiveRate : configuredRate || 5;
  const cgstRate = roundMoney(taxableValue > 0 ? (cgst / taxableValue) * 100 : gstRate / 2);
  const sgstRate = roundMoney(taxableValue > 0 ? (sgst / taxableValue) * 100 : gstRate / 2);

  const tableNumber =
    table?.table_number ??
    table?.number ??
    invoice?.table_number ??
    invoice?.table_sessions?.tables_table_sessions_table_idTotables?.table_number ??
    "";
  const orderType =
    table?.order_type ??
    session?.order_type ??
    session?.orderType ??
    invoice?.order_type ??
    invoice?.table_sessions?.order_type ??
    "dine_in";
  const tokenNo =
    table?.token_no ??
    session?.token_no ??
    session?.tokenNo ??
    invoice?.token_no ??
    invoice?.table_sessions?.token_no ??
    "";
  const vehicleNo =
    table?.vehicle_no ??
    session?.vehicle_no ??
    session?.vehicleNo ??
    invoice?.vehicle_no ??
    invoice?.table_sessions?.vehicle_no ??
    "";
  const orderMeta = getOrderMeta({ orderType, tokenNo, vehicleNo, tableNumber });

  const invoiceDate = invoice?.paid_at || invoice?.created_at || session?.closed_at || new Date();
  const isPaid = Boolean(invoice?.invoice_number);

  return {
    isPaid,
    invoiceNumber: invoice?.invoice_number || "BILL PREVIEW",
    dateIst: formatIstDateTime(invoiceDate),
    orderType: orderMeta.orderType,
    tokenNo: orderMeta.tokenNo,
    vehicleNo: orderMeta.vehicleNo,
    tableLabel: orderMeta.tableCode,
    receiptOrderLabel: orderMeta.receiptLabel,
    paymentMode: isPaid ? paymentModeLabel(invoice?.payment_method) : "Unpaid Preview",
    restaurantName: restaurant?.name || "Restaurant",
    restaurantAddress: restaurant?.address || "",
    restaurantPhone: restaurant?.phone || "",
    restaurantGstin: restaurant?.gstin || "",
    guestName: session?.guest_name || session?.guestName || "",
    items,
    subtotal,
    discount,
    taxableValue,
    cgst,
    sgst,
    totalGst,
    cgstRate,
    sgstRate,
    gstRate,
    grandTotal,
  };
}

export function sanitizeWhatsAppPhone(phone) {
  const digits = String(phone || "").replace(/\D/g, "");
  if (digits.length === 10) return `91${digits}`;
  if (digits.length >= 11 && digits.length <= 15) return digits;
  return "";
}

export function buildWhatsAppBillUrl({ invoice, restaurant, phone, table, session, rounds, bill }) {
  const data = extractReceiptData({ invoice, restaurant, table, session, rounds, bill });
  const lines = [
    `*${data.restaurantName}*`,
    data.restaurantGstin ? `GSTIN: ${data.restaurantGstin}` : null,
    data.isPaid ? `Tax Invoice: ${data.invoiceNumber}` : "Bill Preview (Unpaid)",
    `Date: ${data.dateIst}`,
    data.orderType === "dine_in" ? `Table: ${data.tableLabel}` : data.receiptOrderLabel,
    "",
    "*Items*",
    ...(data.items.length
      ? data.items.map((item) => {
          const portion = item.portion ? ` (${item.portion})` : "";
          const modsText = item.modifiers?.length
            ? ` [${item.modifiers.map((m) => (m.extra_price > 0 ? `${m.label} +₹${m.extra_price}` : m.label)).join(", ")}]`
            : "";
          return `• ${item.quantity} × ${item.name}${portion}${modsText} — ${formatInr(item.lineTotal)}`;
        })
      : ["• No items recorded"]),
    "",
    `Subtotal: ${formatInr(data.subtotal)}`,
    data.discount > 0 ? `Discount: -${formatInr(data.discount)}` : null,
    data.discount > 0 ? `Taxable Value: ${formatInr(data.taxableValue)}` : null,
    `CGST (${data.cgstRate}%): ${formatInr(data.cgst)}`,
    `SGST (${data.sgstRate}%): ${formatInr(data.sgst)}`,
    `*Grand Total: ${formatInr(data.grandTotal)}*`,
    `Payment: ${data.paymentMode}`,
    "",
    "Thank you — Visit again!",
  ].filter((line) => line !== null);

  const encodedText = encodeURIComponent(lines.join("\n"));
  const sanitizedPhone = sanitizeWhatsAppPhone(phone);
  return sanitizedPhone
    ? `https://wa.me/${sanitizedPhone}?text=${encodedText}`
    : `https://wa.me/?text=${encodedText}`;
}
