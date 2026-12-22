"use client";

import { motion } from "framer-motion";
import { Check, ChefHat, CircleDot, Clock3, IndianRupee, Sparkles } from "lucide-react";

export default function AuthShowcase({ eyebrow, title, copy, features, metric }) {
  return (
    <section className="relative hidden min-h-[620px] flex-col justify-between overflow-hidden rounded-[32px] bg-gradient-to-br from-[#1F131B] to-[#6B214F] p-10 text-white lg:flex xl:p-12">
      <div className="pointer-events-none absolute -right-32 -top-20 h-96 w-96 rounded-full bg-[#4D7C0F]/25 blur-[90px]" />
      <div className="pointer-events-none absolute -bottom-28 -left-20 h-80 w-80 rounded-full bg-[#7E285D]/30 blur-[90px]" />
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }} className="relative">
        <div className="flex items-center gap-2.5">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-saffron text-white"><ChefHat size={22} /></span>
          <span className="text-xl font-extrabold tracking-[-.05em]">Table<span className="text-orange-400">Tap</span></span>
        </div>
        <p className="mt-14 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-[.17em] text-orange-300"><Sparkles size={13} />{eyebrow}</p>
        <h1 className="mt-5 max-w-lg text-4xl font-extrabold leading-[1.13] tracking-[-.055em] xl:text-[3.25rem]">{title}</h1>
        <p className="mt-5 max-w-md text-sm leading-7 text-stone-300">{copy}</p>
        <ul className="mt-7 space-y-3">
          {features.map((feature) => <li key={feature} className="flex items-center gap-2.5 text-sm font-semibold text-stone-200"><span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-300"><Check size={12} strokeWidth={3} /></span>{feature}</li>)}
        </ul>
      </motion.div>
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.16 }} className="relative mt-10 flex items-end justify-between gap-4">
        <div className="rounded-2xl border border-white/10 bg-white/[.06] p-4 backdrop-blur-md">
          <p className="text-[10px] font-bold uppercase tracking-[.14em] text-stone-400">A calmer service starts here</p>
          <p className="mt-2 text-sm font-extrabold">{metric}</p>
          <div className="mt-3 flex items-center gap-1.5 text-xs font-semibold text-emerald-300"><CircleDot size={13} /> Live and in sync</div>
        </div>
        <div className="hidden rounded-2xl border border-white/10 bg-white/[.06] p-4 backdrop-blur-md xl:block">
          <div className="flex items-center gap-2 text-orange-200"><Clock3 size={15} /><span className="text-[10px] font-bold uppercase tracking-wider">Today&apos;s service</span></div>
          <p className="mt-2 flex items-center text-2xl font-extrabold"><IndianRupee size={19} />24,680</p>
          <p className="mt-1 text-[10px] font-semibold text-stone-400">Orders, bills, all together.</p>
        </div>
      </motion.div>
    </section>
  );
}
