"use client";

import HalftoneBg from "./HalftoneBg";

// Pricing on the PerfX landing (same plans and FAQ as /pricing). Prices are not public: every plan is a quote.
const PLANS = [
  {
    name: "Pilot",
    for: "Try it on real campaigns",
    cta: { label: "Apply for a pilot", href: "/early-access?backtest=1" },
    features: ["Live ad tests", "Ranked reports + why", "Checked vs real results", "Set up with our team"],
  },
  {
    name: "Growth",
    for: "New ads every week",
    highlight: true,
    cta: { label: "Get a quote", href: "/contact?topic=growth" },
    features: ["Everything in Pilot", "Monthly test runs", "Winning ads made for you", "Your accuracy record"],
  },
  {
    name: "Agency",
    for: "Run many brands",
    cta: { label: "Get a quote", href: "/contact?topic=agency" },
    features: ["Many brands, one place", "Team seats", "Client-ready reports", "Priority support"],
  },
];

const FAQ: [string, string][] = [
  ["Why no prices?", "Every brand is different. Tell us your ad spend and goals, and we will send a quote."],
  ["Can I sign up myself?", "Invite-only for now. Request access."],
  ["Do I need to connect Meta?", "Optional. It lets us learn from your past ads."],
];

// Glass card on the halftone ground: translucent #08090D, soft #DBE0EB edge, blurred backdrop
const GLASS = "rounded-3xl border border-[#DBE0EB]/15 bg-[#08090D]/55 backdrop-blur-md shadow-[inset_0_1px_0_rgba(219,224,235,0.12)]";

export default function PricingSection() {
  return (
    <section id="pricing" className="relative isolate overflow-hidden bg-[#08090D] px-5 py-24 text-[#DBE0EB]">
      <HalftoneBg />
      {/* Soft ground scrim so the copy and cards stay readable over the dots */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(8,9,13,0.9)_0%,rgba(8,9,13,0.55)_55%,rgba(8,9,13,0.25)_100%)]" aria-hidden="true" />

      <div className="relative mx-auto max-w-6xl">
        <div className="text-center">
          <p className="text-[12px] uppercase tracking-[0.2em] text-[#DBE0EB]/60">Pricing</p>
          <h2 className="mx-auto mt-4 max-w-3xl text-[40px] font-medium leading-[1.08] tracking-[-0.03em] md:text-[54px]">Pay for winners.</h2>
          <p className="mx-auto mt-5 max-w-2xl text-[16px] leading-relaxed text-[#DBE0EB]/70">Invite-only early access. We set each plan up with you.</p>
        </div>

        <div className="mt-14 grid gap-4 md:grid-cols-3">
          {PLANS.map((p) => (
            <div key={p.name} className={`${GLASS} relative flex flex-col p-7 ${p.highlight ? "border-[#DBE0EB]/45 bg-[#08090D]/65" : ""}`}>
              <div className="flex items-center justify-between">
                <h3 className="text-[20px] font-medium">{p.name}</h3>
                {p.highlight ? <span className="rounded-full border border-[#DBE0EB]/40 px-2.5 py-0.5 text-[11px] text-[#DBE0EB]">Most brands</span> : null}
              </div>
              <p className="mt-1.5 text-[14px] text-[#DBE0EB]/60">{p.for}</p>
              <p className="mt-6 text-[32px] font-medium tracking-[-0.02em]">Custom</p>
              <p className="mt-1 text-[13px] text-[#DBE0EB]/45">Connect with us for a quote</p>
              <ul className="mt-6 flex flex-1 flex-col gap-2.5 text-[14px] text-[#DBE0EB]/85">
                {p.features.map((f) => (
                  <li key={f} className="flex gap-2">
                    <span className="text-[#DBE0EB]">✓</span>
                    {f}
                  </li>
                ))}
              </ul>
              <a
                href={p.cta.href}
                className={`mt-8 rounded-xl px-5 py-3 text-center text-[14px] font-semibold transition ${p.highlight ? "bg-[#DBE0EB] text-[#08090D] hover:bg-white" : "border border-[#DBE0EB]/25 text-[#DBE0EB] hover:bg-[#DBE0EB]/10"}`}
              >
                {p.cta.label}
              </a>
            </div>
          ))}
        </div>

        <div className="mx-auto mt-14 flex max-w-3xl flex-col gap-3">
          <p className="mb-2 text-center text-[12px] uppercase tracking-[0.2em] text-[#DBE0EB]/50">Pricing FAQ</p>
          {FAQ.map(([q, a]) => (
            <details key={q} className={`${GLASS} group px-6 py-4`}>
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[16px] [&::-webkit-details-marker]:hidden">
                {q}
                <span className="text-[#DBE0EB]/50 transition-transform group-open:rotate-45">+</span>
              </summary>
              <p className="mt-3 text-[14px] leading-relaxed text-[#DBE0EB]/65">{a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
