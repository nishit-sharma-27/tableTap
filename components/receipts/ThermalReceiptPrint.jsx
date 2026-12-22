"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { extractReceiptData, formatInr } from "../../lib/whatsapp";

export function triggerThermalPrint(paperWidth = "80mm", onDone) {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  const width = paperWidth === "58mm" ? "58mm" : "80mm";
  let cleaned = false;
  let fallbackTimer = null;

  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    delete document.body.dataset.printMode;
    delete document.body.dataset.thermalWidth;
    window.removeEventListener("afterprint", cleanup);
    if (fallbackTimer) window.clearTimeout(fallbackTimer);
    if (typeof onDone === "function") onDone();
  };

  document.body.dataset.printMode = "thermal";
  document.body.dataset.thermalWidth = width;
  window.addEventListener("afterprint", cleanup, { once: true });
  fallbackTimer = window.setTimeout(cleanup, 60000);

  window.requestAnimationFrame(() => {
    window.requestAnimationFrame(() => {
      window.print();
    });
  });
}

export default function ThermalReceiptPrint({
  restaurant,
  table,
  session,
  rounds,
  invoice,
  bill,
  paperWidth = "80mm",
  active = false,
}) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted || !active) return null;

  const data = extractReceiptData({ invoice, restaurant, table, session, rounds, bill });
  const isNarrow = paperWidth === "58mm";

  const receipt = (
    <div
      className="thermal-print-root"
      data-paper-width={isNarrow ? "58mm" : "80mm"}
      aria-hidden="true"
    >
      <div className="text-center">
        <p className={`${isNarrow ? "text-[11px]" : "text-[13px]"} font-bold uppercase tracking-tight leading-tight`}>
          {data.restaurantName}
        </p>
        {data.restaurantAddress && (
          <p className="mt-0.5 break-words leading-snug">{data.restaurantAddress}</p>
        )}
        {data.restaurantPhone && <p className="mt-0.5">Ph: {data.restaurantPhone}</p>}
        {data.restaurantGstin && <p className="mt-0.5 font-semibold">GSTIN: {data.restaurantGstin}</p>}
      </div>

      <hr className="my-1.5 border-0 border-t border-dashed border-black" />

      <p className="text-center font-bold tracking-wide">
        {data.isPaid ? "TAX INVOICE" : "BILL PREVIEW"}
      </p>

      <div className="mt-1 space-y-0.5 tabular-nums">
        <div className="flex justify-between gap-2">
          <span>Inv:</span>
          <span className="truncate font-semibold">{data.invoiceNumber}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span>Date:</span>
          <span className="text-right">{data.dateIst}</span>
        </div>
        {data.orderType === "dine_in" ? (
          <div className="flex justify-between gap-2">
            <span>Table:</span>
            <span className="font-semibold">{data.tableLabel}</span>
          </div>
        ) : (
          <div className="flex justify-between gap-2">
            <span>Order:</span>
            <span className="text-right font-semibold">{data.receiptOrderLabel}</span>
          </div>
        )}
        {data.guestName && (
          <div className="flex justify-between gap-2">
            <span>Guest:</span>
            <span className="truncate">{data.guestName}</span>
          </div>
        )}
      </div>

      <hr className="my-1.5 border-0 border-t border-dashed border-black" />

      <div className="flex justify-between gap-1 font-bold">
        <span>Item</span>
        <span>Amt</span>
      </div>
      <div className="my-1 border-t border-black" />

      <div className="space-y-1.5 tabular-nums">
        {data.items.length ? (
          data.items.map((item) => (
            <div key={item.id}>
              <div className="flex items-start justify-between gap-1.5">
                <span className="min-w-0 flex-1 break-words font-semibold">
                  {item.name}
                  {item.portion ? ` (${item.portion})` : ""}
                </span>
                <span className="shrink-0 text-right font-semibold">
                  {formatInr(item.lineTotal)}
                </span>
              </div>
              <p className="text-[0.88em]">
                {item.quantity} × {formatInr(item.unitPrice)}
              </p>
              {item.modifiers?.length > 0 && (
                <p className="break-words text-[0.82em]">
                  + {item.modifiers.map((m) => (m.extra_price > 0 ? `${m.label} (+₹${Number(m.extra_price).toFixed(0)})` : m.label)).join(", ")}
                </p>
              )}
            </div>
          ))
        ) : (
          <p className="text-center">No items</p>
        )}
      </div>

      <hr className="my-1.5 border-0 border-t border-dashed border-black" />

      <div className="space-y-0.5 tabular-nums">
        <div className="flex justify-between gap-2">
          <span>Subtotal</span>
          <span>{formatInr(data.subtotal)}</span>
        </div>
        {data.discount > 0 && (
          <div className="flex justify-between gap-2">
            <span>Discount</span>
            <span>-{formatInr(data.discount)}</span>
          </div>
        )}
        <div className="flex justify-between gap-2">
          <span>Taxable Value</span>
          <span>{formatInr(data.taxableValue)}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span>CGST ({data.cgstRate}%)</span>
          <span>{formatInr(data.cgst)}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span>SGST ({data.sgstRate}%)</span>
          <span>{formatInr(data.sgst)}</span>
        </div>
      </div>

      <div className="my-1.5 border-t border-black" />

      <div className={`flex justify-between gap-2 font-bold tabular-nums ${isNarrow ? "text-[11px]" : "text-[13px]"}`}>
        <span>GRAND TOTAL</span>
        <span>{formatInr(data.grandTotal)}</span>
      </div>

      <div className="mt-2 flex justify-center">
        <span className="inline-block border border-black px-2 py-0.5 text-[0.9em] font-bold uppercase tracking-wide">
          {data.paymentMode}
        </span>
      </div>

      <hr className="my-2 border-0 border-t border-dashed border-black" />

      <p className="text-center font-semibold">Thank you — Visit again!</p>
      {!data.isPaid && (
        <p className="mt-1 text-center text-[0.85em]">
          Not a tax invoice — unpaid preview
        </p>
      )}
    </div>
  );

  return createPortal(receipt, document.body);
}
