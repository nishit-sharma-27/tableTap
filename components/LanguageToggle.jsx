"use client";

import { motion } from "framer-motion";

export default function LanguageToggle({
  lang = "en",
  onChange,
  tone = "light",
  layoutId = "lang-toggle-pill",
  className = "",
}) {
  const isDark = tone === "dark";
  const isPlum = tone === "plum";

  const containerCls = isDark
    ? "bg-stone-800 border-stone-700"
    : isPlum
      ? "bg-white/15 border-white/25"
      : "bg-plum-soft border-line";

  const activePillCls = isDark
    ? "bg-plum text-white shadow-sm"
    : isPlum
      ? "bg-white text-plum shadow-sm"
      : "bg-plum text-white shadow-sm";

  const activeTextCls = isDark
    ? "text-white"
    : isPlum
      ? "text-plum"
      : "text-white";

  const inactiveTextCls = isDark
    ? "text-stone-300 hover:text-white"
    : isPlum
      ? "text-white/85 hover:text-white"
      : "text-muted hover:text-ink";

  return (
    <div
      role="group"
      aria-label="Language toggle"
      className={`inline-flex items-center rounded-full border p-0.5 text-xs font-semibold select-none shrink-0 ${containerCls} ${className}`}
    >
      {[
        { code: "en", label: "EN" },
        { code: "hi", label: "हिं" },
      ].map((opt) => {
        const active = lang === opt.code;
        return (
          <button
            key={opt.code}
            type="button"
            onClick={() => onChange?.(opt.code)}
            aria-pressed={active}
            className={`relative min-h-[28px] min-w-[36px] rounded-full px-2.5 py-1 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-plum/50 ${
              active ? activeTextCls : inactiveTextCls
            }`}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                transition={{ type: "spring", stiffness: 520, damping: 38 }}
                className={`absolute inset-0 rounded-full ${activePillCls}`}
              />
            )}
            <span className="relative z-10 leading-none">{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}
