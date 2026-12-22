"use client";

import { useState } from "react";
import { Download, ExternalLink, MessageCircle, Printer } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import ThermalReceiptPrint, { triggerThermalPrint } from "./ThermalReceiptPrint";
import { buildWhatsAppBillUrl, sanitizeWhatsAppPhone } from "../../lib/whatsapp";

export default function ReceiptActionsBar({
  invoice,
  restaurant,
  table,
  session,
  rounds,
  bill,
  onDownloadPdf,
  defaultPaperWidth = "80mm",
}) {
  const [paperWidth, setPaperWidth] = useState(
    defaultPaperWidth === "58mm" ? "58mm" : "80mm",
  );
  const [isPrinting, setIsPrinting] = useState(false);
  const [whatsAppOpen, setWhatsAppOpen] = useState(false);
  const [phone, setPhone] = useState("");

  const handlePrintThermal = () => {
    setIsPrinting(true);
    triggerThermalPrint(paperWidth, () => {
      setIsPrinting(false);
    });
  };

  const sanitizedPhone = sanitizeWhatsAppPhone(phone);
  const trimmedDigits = phone.replace(/\D/g, "");
  const phoneHasInvalidLength = trimmedDigits.length > 0 && !sanitizedPhone;
  const whatsAppUrl = buildWhatsAppBillUrl({
    invoice,
    restaurant,
    table,
    session,
    rounds,
    bill,
    phone,
  });

  return (
    <div className="space-y-2.5 rounded-2xl border border-[#E8DCE5] bg-[#FAF6F9] p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-extrabold uppercase tracking-wide text-[#63545E]">
          Thermal Roll
        </span>
        <div
          role="group"
          aria-label="Thermal paper width"
          className="inline-flex rounded-full border border-[#E8DCE5] bg-white p-0.5"
        >
          {["58mm", "80mm"].map((width) => (
            <button
              key={width}
              type="button"
              onClick={() => setPaperWidth(width)}
              aria-pressed={paperWidth === width}
              className={`min-h-[40px] rounded-full px-3.5 text-xs font-extrabold transition ${
                paperWidth === width
                  ? "bg-[#6B214F] text-white shadow-sm"
                  : "text-[#63545E] hover:text-[#1F131B]"
              }`}
            >
              {width}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <button
          type="button"
          onClick={handlePrintThermal}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#1F131B] px-3.5 py-2.5 text-sm font-extrabold text-white transition hover:bg-[#6B214F]"
        >
          <Printer size={16} />
          Print Thermal ({paperWidth})
        </button>

        {typeof onDownloadPdf === "function" && (
          <button
            type="button"
            onClick={onDownloadPdf}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#E8DCE5] bg-white px-3.5 py-2.5 text-sm font-extrabold text-[#1F131B] transition hover:border-[#6B214F] hover:text-[#6B214F]"
          >
            <Download size={16} />
            Download GST PDF
          </button>
        )}
      </div>

      <button
        type="button"
        onClick={() => setWhatsAppOpen((open) => !open)}
        aria-expanded={whatsAppOpen}
        className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#4D7C0F]/30 bg-[#F2F7E8] px-3.5 py-2.5 text-sm font-extrabold text-[#4D7C0F] transition hover:bg-[#E7F0D6]"
      >
        <MessageCircle size={16} />
        Share on WhatsApp
      </button>

      <AnimatePresence initial={false}>
        {whatsAppOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="space-y-2 rounded-xl border border-[#E8DCE5] bg-white p-3">
              <label className="block text-xs font-bold text-[#63545E]">
                Mobile number (optional — 10 digits adds +91)
                <input
                  type="tel"
                  inputMode="tel"
                  autoComplete="off"
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  placeholder="98765 43210 or leave blank to pick contact"
                  className="mt-1.5 min-h-[42px] w-full rounded-xl border border-[#E8DCE5] bg-[#FAF6F9] px-3 text-sm text-[#1F131B] outline-none focus:border-[#6B214F] focus:bg-white"
                />
              </label>
              {phoneHasInvalidLength && (
                <p className="text-xs font-semibold text-amber-800">
                  Not a valid number — WhatsApp will open so you can pick a contact.
                </p>
              )}
              <a
                href={whatsAppUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#4D7C0F] px-3.5 py-2.5 text-sm font-extrabold text-white transition hover:bg-[#3F650B]"
              >
                <ExternalLink size={16} />
                Open WhatsApp
              </a>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <ThermalReceiptPrint
        restaurant={restaurant}
        table={table}
        session={session}
        rounds={rounds}
        invoice={invoice}
        bill={bill}
        paperWidth={paperWidth}
        active={isPrinting}
      />
    </div>
  );
}
