"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("error") === "forbidden") {
      setError("This account does not have permission to open that screen.");
    }
  }, []);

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
      window.location.assign(["kitchen", "waiter"].includes(result.user.role) ? "/kds" : "/admin");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#FAFAF9] px-4 py-10 text-[#1C1917]">
      <section className="w-full max-w-md rounded-3xl border border-stone-200 bg-white p-6 shadow-xl sm:p-8">
        <Link href="/" className="text-xl font-black">Table<span className="text-[#EA580C]">Tap</span></Link>
        <p className="mt-6 text-xs font-extrabold uppercase tracking-wider text-[#EA580C]">Welcome back</p>
        <h1 className="mt-1 text-3xl font-black">Sign in</h1>
        <p className="mt-2 text-sm text-stone-500">Restaurant owners and kitchen staff can use their account email.</p>
        <form onSubmit={submit} className="mt-6 space-y-4">
          <label className="block text-sm font-bold">Email
            <input required type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-3 outline-none focus:border-[#EA580C] focus:ring-2 focus:ring-orange-100" />
          </label>
          <label className="block text-sm font-bold">Password
            <input required type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-3 outline-none focus:border-[#EA580C] focus:ring-2 focus:ring-orange-100" />
          </label>
          {error && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2.5 text-sm font-semibold text-red-700">{error}</p>}
          <button disabled={busy} className="w-full rounded-xl bg-[#EA580C] py-3.5 font-extrabold text-white disabled:opacity-60">{busy ? "Signing in…" : "Sign In"}</button>
        </form>
        <p className="mt-5 text-center text-sm text-stone-600">New to TableTap? <Link href="/signup" className="font-extrabold text-[#EA580C]">Start a free trial</Link></p>
      </section>
    </main>
  );
}
