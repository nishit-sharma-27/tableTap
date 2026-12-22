"use client";

import Link from "next/link";
import { ArrowDownRight, ArrowRight, Check, ChefHat, CirclePlay, Clock3, IndianRupee, QrCode, Receipt, Sparkles, Utensils } from "lucide-react";
import { motion } from "framer-motion";

const rise = {
  hidden: { opacity: 0, y: 22 },
  show: { opacity: 1, y: 0, transition: { duration: 0.55, ease: [0.22, 1, 0.36, 1] } },
};

const features = [
  { icon: QrCode, title: "A menu guests love", copy: "Branded, mobile-first menus with live availability, portions and a quick veg-only filter.", tint: "bg-orange-100 text-orange-700" },
  { icon: ChefHat, title: "Kitchen in the loop", copy: "Every new round lands on a live kitchen display. No paper slips and no missed add-ons.", tint: "bg-amber-100 text-amber-800" },
  { icon: Receipt, title: "Bills, without the wait", copy: "GST-ready totals, clear payment status and downloadable receipts in a few taps.", tint: "bg-emerald-100 text-emerald-700" },
];

export default function Home() {
  return (
    <main id="top" className="min-h-screen overflow-hidden bg-canvas text-ink">
      <header className="sticky top-0 z-40 border-b border-[#E8DCE5]/80 bg-[#FAF6F9]/85 backdrop-blur-md">
        <nav className="mx-auto flex h-[72px] max-w-7xl items-center justify-between px-5 sm:px-8">
          <Link href="/" className="group flex items-center gap-2.5" aria-label="TableTap home">
            <span className="flex h-10 w-10 items-center justify-center rounded-[14px] bg-saffron text-white shadow-lg shadow-orange-900/15 transition group-hover:-rotate-3"><Utensils size={19} /></span>
            <span className="text-[21px] font-extrabold tracking-[-0.06em]">Table<span className="text-saffron">Tap</span></span>
          </Link>
          <div className="hidden items-center gap-8 text-sm font-semibold text-stone-600 md:flex">
            <a href="#features" className="transition hover:text-saffron">Why TableTap</a>
            <a href="#how-it-works" className="transition hover:text-saffron">How it works</a>
            <a href="#footer" className="transition hover:text-saffron">For restaurants</a>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2.5">
            <Link href="/login?next=/kds" className="hidden items-center gap-1.5 rounded-xl border border-[#E8DCE5] bg-white/80 px-3 py-2 text-sm font-bold text-[#63545E] transition hover:border-[#6B214F]/40 hover:text-[#6B214F] md:inline-flex">
              <ChefHat size={15} />
              Staff / Kitchen Login
            </Link>
            <Link href="/login" className="rounded-xl px-3 py-2.5 text-sm font-bold text-[#63545E] transition hover:bg-white">Owner Login</Link>
            <Link href="/signup" className="rounded-xl bg-[#6B214F] px-4 py-2.5 text-sm font-extrabold text-white shadow-md shadow-[#50163B]/15 transition hover:-translate-y-0.5 hover:bg-[#50163B] sm:px-5">Start Free Trial</Link>
          </div>
        </nav>
      </header>

      <section className="relative mx-auto grid max-w-7xl items-center gap-12 px-5 pb-20 pt-16 sm:px-8 sm:pt-24 lg:grid-cols-[1.03fr_.97fr] lg:gap-6 lg:pb-28 lg:pt-20">
        <div className="pointer-events-none absolute -left-36 top-16 h-80 w-80 rounded-full bg-[#7E285D]/20 blur-[100px]" />
        <div className="pointer-events-none absolute right-0 top-0 h-96 w-96 rounded-full bg-[#4D7C0F]/15 blur-[120px]" />
        <motion.div initial="hidden" animate="show" variants={{ show: { transition: { staggerChildren: 0.1 } } }} className="relative z-10">
          <motion.p variants={rise} className="mb-6 inline-flex items-center gap-2 rounded-full border border-[#E8DCE5] bg-white/80 px-3.5 py-2 text-xs font-extrabold uppercase tracking-[.13em] text-[#50163B] shadow-sm">
            <Sparkles size={14} /> Built for India&apos;s restaurants
          </motion.p>
          <motion.h1 variants={rise} className="max-w-3xl text-[2.75rem] font-extrabold leading-[1.08] tracking-[-.065em] sm:text-6xl lg:text-[4.25rem]">
            Turn every table into a <span className="bg-gradient-to-r from-[#6B214F] via-[#7E285D] to-[#50163B] bg-clip-text text-transparent">zero-wait</span> ordering desk.
          </motion.h1>
          <motion.p variants={rise} className="mt-6 max-w-xl text-base leading-7 text-stone-600 sm:text-lg sm:leading-8">
            Give every guest a better way to order. Keep your kitchen moving, your tables in sync, and every GST bill close at hand.
          </motion.p>
          <motion.div variants={rise} className="mt-8 flex flex-wrap gap-3">
            <Link href="/signup" className="group inline-flex items-center gap-2 rounded-2xl bg-saffron px-5 py-4 font-extrabold text-white shadow-xl shadow-orange-900/15 transition hover:-translate-y-1 hover:bg-ember">
              Start Free Trial <ArrowRight size={18} className="transition group-hover:translate-x-1" />
            </Link>
            <Link href="/r/royal-highway-dhaba/t/07" className="inline-flex items-center gap-2 rounded-2xl border border-[#EAE4DA] bg-white/90 px-5 py-4 font-extrabold text-ink shadow-card transition hover:-translate-y-1 hover:border-orange-200">
              <CirclePlay size={18} className="text-saffron" /> Try Live Demo
            </Link>
          </motion.div>
          <motion.div variants={rise} className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-semibold text-stone-500">
            {["No app download", "Built for busy service", "Made for Indian dining"].map((item) => <span key={item} className="inline-flex items-center gap-1.5"><Check size={14} className="text-emerald-600" />{item}</span>)}
          </motion.div>
        </motion.div>

        <div className="relative mx-auto h-[450px] w-full max-w-[610px] sm:h-[520px]">
          <motion.div
            animate={{ y: [0, -9, 0], rotate: [0, 0.4, 0] }}
            transition={{ duration: 5.5, repeat: Infinity, ease: "easeInOut" }}
            className="absolute left-[3%] top-[8%] z-20 w-[48%] max-w-[260px] rounded-[30px] border-[7px] border-[#211B16] bg-[#211B16] p-1.5 shadow-2xl shadow-stone-900/25 sm:left-[7%] sm:top-[4%]"
          >
            <div className="overflow-hidden rounded-[21px] bg-white">
              <div className="bg-saffron px-4 pb-5 pt-4 text-white">
                <p className="text-[9px] font-bold uppercase tracking-[.15em] text-orange-100">Royal Highway</p>
                <p className="mt-1 text-[17px] font-extrabold">Good food, no wait.</p>
                <span className="mt-3 inline-flex rounded-full bg-white/20 px-2.5 py-1 text-[9px] font-bold">TABLE 07 · MENU</span>
              </div>
              <div className="space-y-2.5 p-3">
                <p className="text-[10px] font-extrabold text-stone-400">FAVOURITES</p>
                {["🔥  Tandoori Chicken", "🥘  Dal Makhani", "🫓  Butter Naan"].map((dish, index) => <div key={dish} className="flex items-center justify-between rounded-xl border border-stone-100 p-2.5"><span className="text-[10px] font-bold text-stone-700">{dish}</span><span className={`rounded-lg px-2 py-1 text-[9px] font-extrabold ${index === 0 ? "bg-orange-100 text-ember" : "bg-stone-100 text-stone-600"}`}>+ ADD</span></div>)}
                <div className="rounded-xl bg-ink px-3 py-2.5 text-[10px] font-extrabold text-white">View cart <span className="float-right">₹485 →</span></div>
              </div>
            </div>
          </motion.div>

          <motion.div
            animate={{ y: [0, 8, 0], rotate: [0, -0.5, 0] }}
            transition={{ duration: 6, repeat: Infinity, ease: "easeInOut", delay: 0.4 }}
            className="absolute right-[1%] top-[20%] z-10 w-[55%] max-w-[300px] rounded-[26px] border border-stone-700 bg-[#171412] p-4 text-white shadow-2xl shadow-stone-900/25 sm:right-[1%]"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div><p className="text-[9px] font-bold uppercase tracking-[.16em] text-orange-300">Kitchen live</p><p className="mt-1 text-sm font-extrabold">Table #07 · Round 2</p></div>
              <span className="flex items-center gap-1.5 rounded-full bg-amber-400/15 px-2 py-1 text-[9px] font-extrabold text-amber-300"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-300" />COOKING</span>
            </div>
            <div className="space-y-2 py-3 text-[11px]"><p className="flex gap-2"><span className="font-mono font-bold text-orange-300">2×</span>Butter Chicken</p><p className="flex gap-2"><span className="font-mono font-bold text-orange-300">1×</span>Garlic Naan</p></div>
            <div className="flex items-center justify-between rounded-xl bg-white/5 px-3 py-2"><span className="text-[10px] font-semibold text-stone-400">PREP TIMER</span><span className="font-mono text-sm font-bold text-emerald-300">08:42</span></div>
          </motion.div>

          <motion.div
            animate={{ y: [0, -6, 0] }}
            transition={{ duration: 4.8, repeat: Infinity, ease: "easeInOut", delay: 0.8 }}
            className="absolute bottom-[4%] right-[8%] z-30 w-[57%] max-w-[320px] rounded-3xl border border-[#EAE4DA] bg-white p-4 shadow-2xl shadow-stone-900/15 sm:bottom-[0%] sm:right-[12%] sm:p-5"
          >
            <div className="flex items-center justify-between">
              <div><p className="text-[10px] font-bold uppercase tracking-[.14em] text-stone-400">Today at a glance</p><p className="mt-1 text-sm font-extrabold">Service is flowing</p></div>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-100 text-saffron"><IndianRupee size={18} /></span>
            </div>
            <p className="mt-4 text-3xl font-extrabold tracking-tight">₹24,680</p>
            <div className="mt-3 flex items-end gap-1.5">
              {[30, 48, 37, 68, 51, 82, 61, 93, 73, 100, 79, 91].map((height, index) => <span key={index} className={`h-1.5 flex-1 rounded-full ${index > 8 ? "bg-saffron" : "bg-orange-100"}`} style={{ height: `${height * 0.34}px` }} />)}
            </div>
            <div className="mt-3 flex items-center justify-between text-[10px] font-bold text-stone-500"><span className="inline-flex items-center gap-1"><Clock3 size={12} /> LIVE TABLES</span><span>12 active</span></div>
          </motion.div>
          <div className="absolute left-[3%] top-[0%] -z-10 h-48 w-48 rounded-full bg-orange-200/60 blur-[60px]" />
          <div className="absolute bottom-[0%] right-[2%] -z-10 h-52 w-52 rounded-full bg-amber-200/60 blur-[70px]" />
        </div>
      </section>

      <section id="features" className="border-y border-[#EAE4DA]/70 bg-white/55 px-5 py-20 sm:px-8 sm:py-24">
        <div className="mx-auto max-w-7xl">
          <motion.div initial="hidden" whileInView="show" viewport={{ once: true, amount: 0.2 }} variants={{ show: { transition: { staggerChildren: 0.12 } } }}>
            <motion.div variants={rise} className="max-w-xl">
              <p className="text-xs font-extrabold uppercase tracking-[.16em] text-saffron">Made for the rhythm of service</p>
              <h2 className="mt-3 text-3xl font-extrabold tracking-[-.05em] sm:text-4xl">Warm hospitality. <span className="text-stone-400">Smarter service.</span></h2>
              <p className="mt-4 leading-7 text-stone-600">From the first scan to the final bill, keep guests and your team in sync without adding another complicated system.</p>
            </motion.div>
            <div className="mt-10 grid gap-4 md:grid-cols-3">
              {features.map(({ icon: Icon, title, copy, tint }) => (
                <motion.article key={title} variants={rise} whileHover={{ y: -6 }} className="rounded-3xl border border-[#EAE4DA] bg-white p-6 shadow-card transition-shadow hover:shadow-warm sm:p-7">
                  <span className={`flex h-12 w-12 items-center justify-center rounded-2xl ${tint}`}><Icon size={22} /></span>
                  <h3 className="mt-5 text-lg font-extrabold">{title}</h3>
                  <p className="mt-2 text-sm leading-6 text-stone-600">{copy}</p>
                </motion.article>
              ))}
            </div>
          </motion.div>
        </div>
      </section>

      <section id="how-it-works" className="mx-auto max-w-7xl px-5 py-20 sm:px-8 sm:py-24">
        <div className="text-center">
          <p className="text-xs font-extrabold uppercase tracking-[.16em] text-saffron">Simple from the first scan</p>
          <h2 className="mt-3 text-3xl font-extrabold tracking-[-.05em] sm:text-4xl">Three steps. One smooth service.</h2>
        </div>
        <div className="relative mt-12 grid gap-5 md:grid-cols-3">
          <div className="absolute left-[17%] right-[17%] top-8 hidden border-t border-dashed border-orange-300 md:block" />
          {[["01", "Scan the table QR", "Guests land straight on your live menu.", QrCode], ["02", "Kitchen gets the order", "New rounds arrive on your live kitchen screen.", ChefHat], ["03", "Settle with a clear bill", "Track payments and GST-ready receipts.", Receipt]].map(([number, title, copy, Icon]) => (
            <div key={number} className="relative rounded-3xl border border-[#EAE4DA] bg-white p-6 text-center shadow-card">
              <span className="relative mx-auto flex h-16 w-16 items-center justify-center rounded-[22px] border-4 border-canvas bg-saffron text-white shadow-lg shadow-orange-900/15"><Icon size={24} /></span>
              <p className="mt-4 font-mono text-xs font-bold tracking-widest text-saffron">{number}</p>
              <h3 className="mt-2 font-extrabold">{title}</h3>
              <p className="mt-2 text-sm leading-6 text-stone-600">{copy}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="px-5 pb-16 sm:px-8 sm:pb-20">
        <div className="relative mx-auto flex max-w-7xl flex-col items-start justify-between gap-8 overflow-hidden rounded-[32px] bg-[#181512] px-6 py-10 text-white sm:px-10 sm:py-12 lg:flex-row lg:items-center">
          <div className="pointer-events-none absolute -right-10 -top-24 h-72 w-72 rounded-full bg-orange-600/25 blur-[80px]" />
          <div className="relative"><p className="text-xs font-extrabold uppercase tracking-[.16em] text-orange-300">Your next great service starts here</p><h2 className="mt-3 max-w-2xl text-3xl font-extrabold tracking-[-.05em] sm:text-4xl">Give every table a little more attention.</h2></div>
          <Link href="/signup" className="relative inline-flex shrink-0 items-center gap-2 rounded-2xl bg-saffron px-5 py-4 font-extrabold text-white transition hover:bg-orange-500">Start your free trial <ArrowRight size={18} /></Link>
        </div>
      </section>

      <footer id="footer" className="border-t border-[#E8DCE5] px-5 py-7 sm:px-8">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 text-sm text-[#63545E] sm:flex-row sm:items-center sm:justify-between">
          <Link href="/" className="font-extrabold tracking-[-.04em] text-ink">Table<span className="text-saffron">Tap</span></Link>
          <p>Thoughtful tools for the places that feed us.</p>
          <div className="flex flex-wrap items-center gap-4">
            <Link href="/login?next=/kds" className="inline-flex items-center gap-1.5 font-bold text-[#6B214F] transition hover:text-[#50163B]">
              <ChefHat size={14} /> Staff / Kitchen Login
            </Link>
            <a href="#top" className="inline-flex items-center gap-1 font-bold text-[#63545E] hover:text-[#6B214F]">Back to top <ArrowDownRight size={14} /></a>
          </div>
        </div>
      </footer>
    </main>
  );
}
