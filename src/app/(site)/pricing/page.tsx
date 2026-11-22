import Link from "next/link";
import type { Metadata } from "next";
import { Section } from "@/components/site/site-chrome";

export const metadata: Metadata = { title: "Pricing · PerfX", description: "Early-access plans for Indian brands and agencies." };

// Prices are not public (founder, 16 Nov 2026): every plan is "Custom", connect for a quote.
const PLANS = [
  {
    name: "Pilot",
    for: "Try it on real campaigns",
    price: "Custom",
    cta: { label: "Apply for a pilot", href: "/early-access?interest=backtest" },
    features: ["Live ad tests", "Ranked reports + why", "Checked vs real results", "Set up with our team"],
  },
  {
    name: "Growth",
    for: "New ads every week",
    price: "Custom",
    highlight: true,
    cta: { label: "Get a quote", href: "/contact?topic=growth" },
    features: ["Everything in Pilot", "Monthly test runs", "Winning ads made for you", "Your accuracy record"],
  },
  {
    name: "Agency",
    for: "Run many brands",
    price: "Custom",
    cta: { label: "Get a quote", href: "/contact?topic=agency" },
    features: ["Many brands, one place", "Team seats", "Client-ready reports", "Priority support"],
  },
];

const FAQ = [
  ["Why no prices?", "Every brand is different. Tell us your ad spend and goals, and we will send a quote."],
  ["Can I sign up myself?", "Invite-only for now. Request access."],
  ["Do I need to connect Meta?", "Optional. It lets us learn from your past ads."],
];

export default function PricingPage() {
  return (
    <>
      <section className="mx-auto max-w-6xl px-5 pb-4 pt-16 text-center">
        <span data-hero className="font-mono text-[11.5px] uppercase tracking-[0.14em] text-[#3ddcff]">
          Pricing
        </span>
        <h1 data-hero className="mx-auto mt-4 max-w-3xl text-[40px] font-semibold leading-[1.05] tracking-[-0.028em] md:text-[54px]">
          Pay for <span className="bg-gradient-to-r from-[#a99cff] via-[#3ddcff] to-[#b6f36a] bg-clip-text text-transparent">winners.</span>
        </h1>
        <p data-hero className="mx-auto mt-5 max-w-2xl text-[17px] leading-relaxed text-muted">
          Invite-only early access. We set each plan up with you.
        </p>
      </section>

      <section className="mx-auto grid max-w-6xl gap-4 px-5 py-12 md:grid-cols-3">
        {PLANS.map((p) => (
          <div key={p.name} data-reveal className={`glass flex flex-col rounded-3xl p-7 ${p.highlight ? "ring-2 ring-indigo-400" : ""}`}>
            <div className="flex items-center justify-between">
              <h2 className="text-[20px] font-semibold">{p.name}</h2>
              {p.highlight ? <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-medium text-violet-ink">Most brands</span> : null}
            </div>
            <p className="mt-1.5 text-[14px] text-muted">{p.for}</p>
            <p className="mt-6 text-[28px] font-semibold tracking-[-0.02em]">{p.price}</p>
            <p className="mt-1 text-[13px] text-faint">Connect with us for a quote</p>
            <ul className="mt-6 flex flex-1 flex-col gap-2.5 text-[14px]">
              {p.features.map((f) => (
                <li key={f} className="flex gap-2">
                  <span className="text-lime-ink">✓</span>
                  {f}
                </li>
              ))}
            </ul>
            <Link href={p.cta.href} className={`mt-8 rounded-xl px-5 py-3 text-center text-[15px] font-semibold ${p.highlight ? "btn-primary" : "border border-line-strong hover:bg-stone-100"}`}>
              {p.cta.label}
            </Link>
          </div>
        ))}
      </section>

      <Section eyebrow="Pricing FAQ" title="Before you ask.">
        <div className="flex flex-col gap-3">
          {FAQ.map(([q, a]) => (
            <details key={q} data-reveal className="glass group rounded-2xl px-6 py-4">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[16px] font-medium [&::-webkit-details-marker]:hidden">
                {q}
                <span className="text-faint transition-transform group-open:rotate-45">+</span>
              </summary>
              <p className="mt-3 text-[14px] leading-relaxed text-muted">{a}</p>
            </details>
          ))}
        </div>
      </Section>
    </>
  );
}
