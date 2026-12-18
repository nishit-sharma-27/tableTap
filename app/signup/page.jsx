"use client";

import Link from "next/link";
import { useState } from "react";

export default function SignupPage() {
  const [form, setForm] = useState({ restaurantName: "", fullName: "", email: "", password: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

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

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#FAFAF9] px-4 py-10 text-[#1C1917]">
      <section className="w-full max-w-lg rounded-3xl border border-stone-200 bg-white p-6 shadow-xl sm:p-8">
        <Link href="/" className="text-xl font-black">Table<span className="text-[#EA580C]">Tap</span></Link>
        <p className="mt-6 text-xs font-extrabold uppercase tracking-wider text-[#EA580C]">Start your free trial</p>
        <h1 className="mt-1 text-3xl font-black">Set up your restaurant</h1>
        <p className="mt-2 text-sm text-stone-500">We’ll create your owner login and five starter table PINs.</p>
        <form onSubmit={submit} className="mt-6 space-y-4">
          <label className="block text-sm font-bold">Restaurant name
            <input required minLength={2} maxLength={150} value={form.restaurantName} onChange={(event) => setForm({ ...form, restaurantName: event.target.value })} className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-3 outline-none focus:border-[#EA580C] focus:ring-2 focus:ring-orange-100" />
          </label>
          <label className="block text-sm font-bold">Your name
            <input required minLength={2} maxLength={120} autoComplete="name" value={form.fullName} onChange={(event) => setForm({ ...form, fullName: event.target.value })} className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-3 outline-none focus:border-[#EA580C] focus:ring-2 focus:ring-orange-100" />
          </label>
          <label className="block text-sm font-bold">Email
            <input required type="email" maxLength={254} autoComplete="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-3 outline-none focus:border-[#EA580C] focus:ring-2 focus:ring-orange-100" />
          </label>
          <label className="block text-sm font-bold">Password (at least 12 characters)
            <input required type="password" minLength={12} maxLength={128} autoComplete="new-password" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-3 outline-none focus:border-[#EA580C] focus:ring-2 focus:ring-orange-100" />
          </label>
          {error && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2.5 text-sm font-semibold text-red-700">{error}</p>}
          <button disabled={busy} className="w-full rounded-xl bg-[#EA580C] py-3.5 font-extrabold text-white disabled:opacity-60">{busy ? "Setting up…" : "Create Account & Restaurant"}</button>
        </form>
        <p className="mt-5 text-center text-sm text-stone-600">Already set up? <Link href="/login" className="font-extrabold text-[#EA580C]">Owner Login</Link></p>
      </section>
    </main>
  );
}
