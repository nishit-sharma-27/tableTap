export function decimalToNumber(value) {
  if (value && typeof value.toNumber === "function") {
    return value.toNumber();
  }
  return Number(value || 0);
}

export function toPlainNumbers(value) {
  if (value instanceof Date || value === null || value === undefined) {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map(toPlainNumbers);
  }
  if (typeof value === "object") {
    if (typeof value.toNumber === "function") {
      return value.toNumber();
    }
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [key, toPlainNumbers(entry)]),
    );
  }
  return value;
}

export function calculateBill(rounds, restaurant) {
  const subtotalCents = rounds.reduce(
    (total, round) =>
      total +
      round.order_items.reduce(
        (roundTotal, item) =>
          roundTotal +
          Math.round(decimalToNumber(item.unit_price) * 100) * item.quantity,
        0,
      ),
    0,
  );
  const gstRate = decimalToNumber(restaurant.gst_rate ?? 5);
  const gstCents = Math.round((subtotalCents * gstRate) / 100);
  const cgstCents = Math.round(gstCents / 2);
  const sgstCents = gstCents - cgstCents;
  const money = (cents) => Number((cents / 100).toFixed(2));

  return {
    subtotal: money(subtotalCents),
    cgst: money(cgstCents),
    sgst: money(sgstCents),
    gst: money(gstCents),
    grandTotal: money(subtotalCents + gstCents),
    gstRate,
  };
}
