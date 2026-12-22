"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, Eye, EyeOff, LockKeyhole, Mail, Store, UserRound, Utensils } from "lucide-react";
import { useState } from "react";
import AuthShowcase from "../../components/AuthShowcase";

export default function SignupPage() {
  const [form, setForm] = useState({ restaurantName: "", fullName: "", email: "", password: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not create your restaurant account.");
      window.location.assign("/admin");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  };

  const field = (label, icon, key, props = {}) => {
    const Icon = icon;
    return (
      <label className="block text-sm font-bold text-stone-700">{label}
        <span className="relative mt-1.5 block">
          <Icon size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400" />
          <input {...props} required value={form[key]} onChange={(event) => setForm({ ...form, [key]: event.target.value })} className="w-full rounded-xl border border-line bg-[#FFFEFC] py-3 pl-11 pr-3 text-sm outline-none transition focus:border-saffron focus:ring-4 focus:ring-orange-100" />
        </span>
      </label>
    );
  };

  return (
    <main className="culinary-grid flex min-h-screen items-center justify-center px-4 py-6 text-ink sm:px-6 lg:py-10">
      <div className="grid w-full max-w-6xl items-center gap-6 lg:grid-cols-2">
        <AuthShowcase
          eyebrow="A better way to serve"
          title="Bring your tables, team and kitchen together."
          copy="Set up your restaurant once. TableTap takes care of the busywork while your team takes care of guests."
          features={["QR menus and table PINs, ready to go", "Kitchen tickets update in real time", "Simple GST and payment tracking"]}
          metric="Your first five tables are on us."
        />
        <section className="mx-auto w-full max-w-lg rounded-[30px] border border-line bg-white p-6 shadow-warm sm:p-9">
          <Link href="/" className="inline-flex items-center gap-2 text-xs font-bold text-[#63545E] transition hover:text-[#6B214F]"><ArrowLeft size={15} /> Back to TableTap</Link>
          <div className="mt-6 flex h-12 w-12 items-center justify-center rounded-2xl bg-orange-50 text-saffron lg:hidden"><Utensils size={22} /></div>
          <p className="mt-6 text-xs font-extrabold uppercase tracking-[.15em] text-saffron">Start your free trial</p>
          <h2 className="mt-2 text-3xl font-extrabold tracking-[-.05em]">Let&apos;s set your table.</h2>
          <p className="mt-2 text-sm leading-6 text-stone-500">Create your owner login and we&apos;ll prepare five starter table PINs.</p>
          <form onSubmit={submit} className="mt-6 space-y-4">
            {field("Restaurant name", Store, "restaurantName", { minLength: 2, maxLength: 150, placeholder: "e.g. Spice Route Dhaba" })}
            {field("Your name", UserRound, "fullName", { minLength: 2, maxLength: 120, autoComplete: "name", placeholder: "Your full name" })}
            {field("Email", Mail, "email", { type: "email", maxLength: 254, autoComplete: "email", placeholder: "you@restaurant.com" })}
            <label className="block text-sm font-bold text-stone-700">Password <span className="font-normal text-stone-400">(at least 12 characters)</span>
              <span className="relative mt-1.5 block">
                <LockKeyhole size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400" />
                <input required type={showPassword ? "text" : "password"} minLength={12} maxLength={128} autoComplete="new-password" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} placeholder="Create a strong password" className="w-full rounded-xl border border-line bg-[#FFFEFC] py-3 pl-11 pr-12 text-sm outline-none transition focus:border-saffron focus:ring-4 focus:ring-orange-100" />
                <button type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? "Hide password" : "Show password"} className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-stone-400 hover:bg-stone-100 hover:text-stone-700">{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button>
              </span>
            </label>
            <AnimatePresence initial={false}>
              {error && <motion.p key={error} role="alert" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0, x: [0, -4, 4, 0] }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.22 }} className="rounded-xl border border-red-100 bg-red-50 px-3.5 py-3 text-sm font-semibold text-red-700">{error}</motion.p>}
            </AnimatePresence>
            <motion.button whileTap={{ scale: 0.98 }} disabled={busy} className="flex w-full items-center justify-center gap-2 rounded-xl bg-saffron py-3.5 font-extrabold text-white shadow-lg shadow-orange-900/10 transition hover:bg-ember disabled:opacity-60">
              {busy && <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />}
              {busy ? "Setting up…" : "Create Account & Restaurant"}
            </motion.button>
          </form>
          <p className="mt-5 text-center text-sm text-stone-600">Already set up? <Link href="/login" className="font-extrabold text-saffron hover:text-ember">Owner Login</Link></p>
        </section>
      </div>
    </main>
  );
}
