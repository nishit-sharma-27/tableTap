export const SYSTEM_COUNTER_TABLE_NUMBER = "COUNTER";

export function formatTableCode(tableNumber) {
  if (tableNumber === undefined || tableNumber === null || tableNumber === "") return "—";
  const text = String(tableNumber);
  if (text === SYSTEM_COUNTER_TABLE_NUMBER) return "COUNTER";
  return /^\d+$/.test(text) ? `#${text.padStart(2, "0")}` : `#${text}`;
}

export function getOrderMeta({ orderType, tokenNo, vehicleNo, tableNumber } = {}) {
  const type = orderType || "dine_in";
  const token = tokenNo ? String(tokenNo).trim() : "";
  const vehicle = vehicleNo ? String(vehicleNo).trim().toUpperCase() : "";

  if (type === "takeaway") {
    const label = token ? `Parcel Token: ${token}` : "Parcel / Takeaway";
    return {
      orderType: "takeaway",
      tokenNo: token,
      vehicleNo: "",
      shortLabel: token ? `PARCEL • ${token}` : "PARCEL",
      receiptLabel: label,
      csvLabel: token ? `Parcel ${token}` : "Parcel",
      tableCode: token || "PARCEL",
    };
  }

  if (type === "car_dine_in") {
    const label = token
      ? `Car Dine-In: ${token}${vehicle ? ` (${vehicle})` : ""}`
      : `Car Dine-In${vehicle ? ` (${vehicle})` : ""}`;
    return {
      orderType: "car_dine_in",
      tokenNo: token,
      vehicleNo: vehicle,
      shortLabel: [
        "CAR",
        token || null,
        vehicle || null,
      ].filter(Boolean).join(" • "),
      receiptLabel: label,
      csvLabel: token ? `Car ${token}${vehicle ? ` (${vehicle})` : ""}` : "Car Dine-In",
      tableCode: token || "CAR",
    };
  }

  const code = formatTableCode(tableNumber);
  return {
    orderType: "dine_in",
    tokenNo: "",
    vehicleNo: "",
    shortLabel: `TABLE ${code}`,
    receiptLabel: `Table ${code}`,
    csvLabel: code,
    tableCode: code,
  };
}
