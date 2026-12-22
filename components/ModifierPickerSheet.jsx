"use client";

import { useEffect, useState } from "react";
import { Check, Plus, X } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { getDishName, t } from "../lib/i18n";

const R = (n) => `₹${Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

export default function ModifierPickerSheet({
  dish,
  initialPortion = "full",
  lang = "en",
  onClose,
  onConfirm,
}) {
  const [portion, setPortion] = useState(
    dish?.hasHalf ? (initialPortion.toLowerCase() === "half" ? "half" : "full") : "full",
  );
  const [selectedIds, setSelectedIds] = useState([]);

  useEffect(() => {
    setPortion(
      dish?.hasHalf ? (initialPortion.toLowerCase() === "half" ? "half" : "full") : "full",
    );
    setSelectedIds([]);
  }, [dish?.id, dish?.hasHalf, initialPortion]);

  const toggle = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((entry) => entry !== id) : [...prev, id],
    );
  };

  if (!dish) return null;

  const modifiers = dish.modifiers || [];
  const basePrice = portion === "half" ? Number(dish.half) : Number(dish.full);
  const selectedModifiers = modifiers.filter((mod) => selectedIds.includes(mod.id));
  const extraTotal = selectedModifiers.reduce((sum, mod) => sum + Number(mod.extra_price || 0), 0);
  const finalUnitPrice = basePrice + extraTotal;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[70] flex items-end justify-center sm:items-center sm:p-4">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="absolute inset-0 bg-black/55 backdrop-blur-sm"
        />
        <motion.div
          initial={{ y: "100%", opacity: 0.9 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: "100%", opacity: 0 }}
          transition={{ type: "spring", damping: 32, stiffness: 320 }}
          className="relative w-full max-w-md overflow-hidden rounded-t-3xl border border-[#E8DCE5] bg-white shadow-2xl sm:rounded-3xl"
        >
          <div className="flex items-start justify-between gap-3 border-b border-[#E8DCE5] bg-[#FAF6F9] px-5 py-4">
            <div className="min-w-0">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#6B214F]">
                {t(lang, "customize")}
              </p>
              <h3 className="truncate text-lg font-black text-[#1F131B]">{getDishName(dish, lang)}</h3>
            </div>
            <button
              type="button"
              aria-label="Close"
              onClick={onClose}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#E8DCE5] bg-white text-[#1F131B]"
            >
              <X size={18} />
            </button>
          </div>

          <div className="max-h-[60vh] space-y-4 overflow-y-auto p-5">
            {dish.hasHalf && (
              <div>
                <p className="mb-2 text-xs font-extrabold uppercase tracking-wide text-[#63545E]">
                  Portion
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    ["half", `${t(lang, "half")} • ${R(dish.half)}`],
                    ["full", `${t(lang, "full")} • ${R(dish.full)}`],
                  ].map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setPortion(key)}
                      aria-pressed={portion === key}
                      className={`min-h-[44px] rounded-xl border-2 px-3 text-sm font-extrabold transition ${
                        portion === key
                          ? "border-[#6B214F] bg-[#FDF2F8] text-[#6B214F]"
                          : "border-[#E8DCE5] bg-white text-[#63545E]"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div>
              <p className="mb-2 text-xs font-extrabold uppercase tracking-wide text-[#63545E]">
                Preparation Options (optional)
              </p>
              <div className="space-y-2">
                {modifiers.map((mod) => {
                  const checked = selectedIds.includes(mod.id);
                  const extra = Number(mod.extra_price || 0);
                  return (
                    <button
                      key={mod.id}
                      type="button"
                      onClick={() => toggle(mod.id)}
                      aria-pressed={checked}
                      className={`flex min-h-[48px] w-full items-center gap-3 rounded-xl border-2 px-3.5 py-2.5 text-left transition ${
                        checked
                          ? "border-[#6B214F] bg-[#FDF2F8]"
                          : "border-[#E8DCE5] bg-white hover:border-[#6B214F]/40"
                      }`}
                    >
                      <span
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 ${
                          checked
                            ? "border-[#6B214F] bg-[#6B214F] text-white"
                            : "border-[#D8C9D3] bg-white"
                        }`}
                      >
                        {checked && <Check size={13} strokeWidth={3.5} />}
                      </span>
                      <span className="min-w-0 flex-1 font-bold text-[#1F131B]">
                        {mod.label}
                      </span>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 font-mono text-xs font-extrabold tabular-nums ${
                          extra > 0
                            ? "bg-[#F2F7E8] text-[#4D7C0F]"
                            : "bg-[#FAF6F9] text-[#63545E]"
                        }`}
                      >
                        {extra > 0 ? `+${R(extra)}` : "Free"}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="border-t border-[#E8DCE5] bg-[#FAF6F9] p-4">
            <button
              type="button"
              onClick={() =>
                onConfirm({
                  dish,
                  portion,
                  modifiers: selectedModifiers,
                  unitPrice: finalUnitPrice,
                })
              }
              className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-[#6B214F] px-4 text-sm font-extrabold text-white shadow-md transition hover:bg-[#50163B]"
            >
              <Plus size={17} />
              {t(lang, "add")} · <span className="font-mono tabular-nums">{R(finalUnitPrice)}</span>
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
