import Link from "next/link";

export default function Home() {
  return (
    <main className="min-h-screen bg-[#FAFAF9] px-5 py-8 text-[#1C1917] sm:px-8">
      <header className="mx-auto flex max-w-6xl items-center justify-between">
        <Link href="/" className="text-2xl font-black tracking-tight">Table<span className="text-[#EA580C]">Tap</span></Link>
        <Link href="/login" className="rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm font-bold hover:border-[#EA580C]">Owner Login</Link>
      </header>
      <section className="mx-auto grid max-w-6xl items-center gap-10 py-16 md:grid-cols-[1.1fr_.9fr] md:py-24">
        <div>
          <p className="mb-4 inline-flex rounded-full bg-orange-100 px-3 py-1 text-xs font-extrabold uppercase tracking-wide text-[#C2410C]">QR ordering for restaurants</p>
          <h1 className="max-w-2xl text-4xl font-black leading-tight sm:text-6xl">Less waiting.<br /><span className="text-[#EA580C]">More hospitality.</span></h1>
          <p className="mt-5 max-w-xl text-lg leading-8 text-stone-600">Give every table a simple QR menu, send orders straight to the kitchen, and keep bills and GST in one place.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/signup" className="rounded-xl bg-[#EA580C] px-5 py-3.5 font-extrabold text-white shadow-lg shadow-orange-200">Start Free Trial / Setup</Link>
            <Link href="/r/royal-highway-dhaba/t/07" className="rounded-xl border-2 border-stone-300 bg-white px-5 py-3.5 font-extrabold hover:border-[#EA580C]">Try Live Demo</Link>
          </div>
        </div>
        <div className="rounded-3xl border border-stone-200 bg-white p-6 shadow-xl shadow-stone-200/50">
          <p className="text-sm font-bold uppercase tracking-wider text-stone-500">One connected service</p>
          <div className="mt-5 space-y-3">
            {[
              ["01", "Scan & order", "Guests browse your live menu and send a round from their table."],
              ["02", "Kitchen stays in sync", "New tickets appear in the KDS without refreshing."],
              ["03", "Settle with confidence", "Track table bills, payments, and GST receipts."],
            ].map(([number, title, detail]) => (
              <div key={number} className="flex gap-4 rounded-2xl bg-[#FAFAF9] p-4">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-100 font-black text-[#EA580C]">{number}</span>
                <div><p className="font-extrabold">{title}</p><p className="mt-1 text-sm leading-6 text-stone-600">{detail}</p></div>
              </div>
            ))}
          </div>
        </div>
      </section>
      <footer className="mx-auto max-w-6xl border-t border-stone-200 pt-5 text-sm text-stone-500">TableTap · QR ordering and restaurant operations</footer>
    </main>
  );
}
