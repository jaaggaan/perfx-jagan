import Link from "next/link";
import type { Metadata } from "next";
import { Section } from "@/components/site/site-chrome";

export const metadata: Metadata = { title: "Pricing · PerfX", description: "Early-access plans for Indian brands and agencies." };

// Prices are not public yet (founder decision pending): every plan says "Talk to us".
const PLANS = [
  {
    name: "Pilot",
    for: "For a brand trying PerfX on real campaigns",
    price: "Talk to us",
    cta: { label: "Apply for a pilot", href: "/contact?topic=pilot" },
    features: ["Simulations on your live ad choices", "Ranked reports with the reasons why", "Predictions checked against your real Meta results", "Set up and reviewed with our team"],
  },
  {
    name: "Growth",
    for: "For brands launching new ads every week",
    price: "Talk to us",
    highlight: true,
    cta: { label: "Book a demo", href: "/contact?topic=growth" },
    features: ["Everything in Pilot", "Regular simulation runs every month", "Winning ads made for you from the report", "Accuracy record for your brand over time", "Meta account connected for learning"],
  },
  {
    name: "Agency",
    for: "For agencies running many brands",
    price: "Talk to us",
    cta: { label: "Contact us", href: "/contact?topic=agency" },
    features: ["Many brands in one workspace", "Team seats and roles", "Shareable reports for your clients", "Priority support"],
  },
];

const FAQ = [
  ["Why no prices on the page?", "We're in early access and set each plan up with the brand. Tell us your monthly ad spend and how often you launch new ads, and we'll come back with a price."],
  ["Can I sign up myself?", "PerfX is invite-only for now. Request access or apply for a pilot, and we set your account up with you."],
  ["Do I need to connect Meta?", "No. It's optional. Connecting lets us learn from your past results and check our predictions against what actually ran."],
];

export default function PricingPage() {
  return (
    <>
      <section className="mx-auto max-w-6xl px-5 pb-4 pt-16 text-center">
        <span data-hero className="eyebrow text-cyan-ink">
          Pricing
        </span>
        <h1 data-hero className="mx-auto mt-4 max-w-3xl text-[40px] font-semibold leading-[1.05] tracking-[-0.04em] md:text-[54px]">
          Pay for winning ads, not for guesses.
        </h1>
        <p data-hero className="mx-auto mt-5 max-w-2xl text-[17px] leading-relaxed text-muted">
          We&apos;re onboarding a small number of brands and agencies in early access. Pick the plan that fits and we&apos;ll set it up with you.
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
