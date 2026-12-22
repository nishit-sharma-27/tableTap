"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ChefHat, Eye, EyeOff, LockKeyhole, Mail, Utensils } from "lucide-react";
import { Suspense, useEffect, useState } from "react";
import AuthShowcase from "../../components/AuthShowcase";
import { getSafeNextPath } from "../../lib/auth-redirect";

function LoginFormContent() {
  const searchParams = useSearchParams();
  const nextParam = searchParams.get("next") || "";
  const errorParam = searchParams.get("error") || "";
  const nextPathname = nextParam.trim().split(/[?#]/)[0];
  const isKdsIntent = nextPathname === "/kds" || nextPathname.startsWith("/kds/");
  const isWaiterIntent = nextPathname === "/waiter" || nextPathname.startsWith("/waiter/");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    if (errorParam === "forbidden") {
      setError("This account does not have permission to open that screen.");
    }
  }, [errorParam]);

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not sign in.");
      const target = getSafeNextPath(nextParam, result.user.role);
      window.location.assign(target);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="mx-auto w-full max-w-lg rounded-[30px] border border-line bg-white p-6 shadow-warm sm:p-9">
      <Link href="/" className="inline-flex items-center gap-2 text-xs font-bold text-[#63545E] transition hover:text-[#6B214F]"><ArrowLeft size={15} /> Back to TableTap</Link>
      <div className="mt-7 flex h-12 w-12 items-center justify-center rounded-2xl bg-orange-50 text-saffron lg:hidden"><Utensils size={22} /></div>
      <p className="mt-7 text-xs font-extrabold uppercase tracking-[.15em] text-saffron">Owner &amp; team access</p>
      <h2 className="mt-2 text-3xl font-extrabold tracking-[-.05em]">Welcome back</h2>
      <p className="mt-2 text-sm leading-6 text-stone-500">Sign in to pick up right where your service left off.</p>
      {isKdsIntent && (
        <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-[#E8DCE5] bg-[#FDF2F8] px-3.5 py-1.5 text-xs font-extrabold text-[#6B214F]">
          <ChefHat size={15} />
          Signing in for Kitchen Display
        </div>
      )}
      {isWaiterIntent && (
        <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-[#D4E4B8] bg-[#F2F7E8] px-3.5 py-1.5 text-xs font-extrabold text-[#4D7C0F]">
          <Utensils size={15} />
          Signing in for Waiter Ordering
        </div>
      )}
      <form onSubmit={submit} className="mt-7 space-y-5">
        <label className="block text-sm font-bold text-stone-700">Email
          <span className="relative mt-1.5 block">
            <Mail size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400" />
            <input required type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@restaurant.com" className="w-full rounded-xl border border-line bg-white py-3.5 pl-11 pr-3 text-sm outline-none transition focus:border-[#6B214F] focus:ring-4 focus:ring-[#FDF2F8]" />
          </span>
        </label>
        <label className="block text-sm font-bold text-stone-700">Password
          <span className="relative mt-1.5 block">
            <LockKeyhole size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400" />
            <input required type={showPassword ? "text" : "password"} autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Enter your password" className="w-full rounded-xl border border-line bg-[#FFFEFC] py-3.5 pl-11 pr-12 text-sm outline-none transition focus:border-saffron focus:ring-4 focus:ring-orange-100" />
            <button type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? "Hide password" : "Show password"} className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-stone-400 hover:bg-stone-100 hover:text-stone-700">{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button>
          </span>
        </label>
        <AnimatePresence initial={false}>
          {error && <motion.p key={error} role="alert" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0, x: [0, -4, 4, 0] }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.22 }} className="rounded-xl border border-red-100 bg-red-50 px-3.5 py-3 text-sm font-semibold text-red-700">{error}</motion.p>}
        </AnimatePresence>
        <motion.button whileTap={{ scale: 0.98 }} disabled={busy} className="flex w-full items-center justify-center gap-2 rounded-xl bg-saffron py-3.5 font-extrabold text-white shadow-lg shadow-orange-900/10 transition hover:bg-ember disabled:opacity-60">
          {busy && <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />}
          {busy ? "Signing in…" : "Sign In"}
        </motion.button>
      </form>
      <p className="mt-6 text-center text-sm text-stone-600">New to TableTap? <Link href="/signup" className="font-extrabold text-saffron hover:text-ember">Start a free trial</Link></p>
      <p className="mt-8 border-t border-stone-100 pt-5 text-center text-xs text-stone-400">Secure access for restaurant owners and kitchen teams.</p>
    </section>
  );
}

function LoginFormFallback() {
  return (
    <section className="mx-auto w-full max-w-lg rounded-[30px] border border-line bg-white p-6 shadow-warm sm:p-9" aria-busy="true">
      <div className="skeleton h-4 w-28 rounded-full" />
      <div className="skeleton mt-8 h-8 w-44 rounded-full" />
      <div className="skeleton mt-3 h-4 w-64 rounded-full" />
      <div className="mt-8 space-y-4">
        <div className="skeleton h-12 w-full rounded-xl" />
        <div className="skeleton h-12 w-full rounded-xl" />
        <div className="skeleton h-12 w-full rounded-xl" />
      </div>
    </section>
  );
}

export default function LoginPage() {
  return (
    <main className="culinary-grid flex min-h-screen items-center justify-center px-4 py-6 text-ink sm:px-6 lg:py-10">
      <div className="grid w-full max-w-6xl items-center gap-6 lg:grid-cols-2">
        <AuthShowcase
          eyebrow="Welcome back"
          title="Great service starts behind the scenes."
          copy="One calm workspace to keep tables, tickets and bills moving together."
          features={["Live orders from every table", "Kitchen status at a glance", "Clear GST-ready billing"]}
          metric="Your restaurant, running in rhythm."
        />
        <Suspense fallback={<LoginFormFallback />}>
          <LoginFormContent />
        </Suspense>
      </div>
    </main>
  );
}
