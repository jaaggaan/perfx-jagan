import Link from "next/link";
import type { Metadata } from "next";
import { Section } from "@/components/site/site-chrome";
import { AccuracyChart, BudgetCalculator, EnginePipeline, HeroConsole, SegmentHeatmap, SpecStrip } from "@/components/site/engine-visuals";
import { PeopleGlobe } from "@/components/site/people-globe";
import { BackedByDigimuse } from "@/components/site/backed-by";

export const metadata: Metadata = {
  title: "PerfX · Predict ad performance before you spend",
  description: "Synthetic Indian consumers built from India's own data. Test creatives, offers and language on your exact buyer. Fund only the winners.",
};

const TRUST = [
  ["DPDP-aligned", "Consent recorded per brand"],
  ["Encrypted", "In transit and at rest"],
  ["Isolated", "Workspaces walled off in the database"],
  ["Yours", "Never sold, never used to train public models"],
];

export default function SiteHome() {
  return (
    <>
      {/* Hero */}
      <section className="relative">
        <div className="grid-bg pointer-events-none absolute inset-0" aria-hidden="true" />
        <div className="pointer-events-none absolute left-1/2 top-[-200px] h-[520px] w-[900px] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(123,104,245,0.28),transparent)]" aria-hidden="true" />
        <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-5 pb-20 pt-16 lg:grid-cols-[1.05fr_0.95fr] lg:pt-24">
          <div className="flex flex-col gap-7">
            <span data-hero className="flex w-fit items-center gap-2 rounded-full border border-line bg-white/[0.03] px-3 py-1 font-mono text-[11px] uppercase tracking-[0.12em] text-muted">
              <span className="h-1.5 w-1.5 rounded-full bg-[#b6f36a]" /> Audience simulation engine · India
            </span>
            <h1 data-hero className="text-[44px] font-semibold leading-[1.0] tracking-[-0.025em] md:text-[64px]">
              Predict ad performance{" "}
              <span className="whitespace-nowrap bg-gradient-to-r from-[#a99cff] via-[#3ddcff] to-[#b6f36a] bg-clip-text text-transparent">before you spend.</span>
            </h1>
            <p data-hero className="max-w-lg text-[17px] leading-relaxed text-muted">
              Synthetic Indian consumers, built from India&apos;s own data and checked against real results. Test creatives, offers and language on your exact buyer, then fund only the winners.
            </p>
            <div data-hero className="flex flex-wrap gap-3">
              <Link href="/signup" className="btn-primary rounded-lg px-6 py-3 text-[14.5px] font-semibold">
                Request access
              </Link>
              <Link href="/contact" className="rounded-lg border border-line-strong px-6 py-3 text-[14.5px] font-medium hover:bg-white/[0.04]">
                Book a technical demo →
              </Link>
            </div>
          </div>
          <div data-hero className="relative">
            <PeopleGlobe className="mx-auto aspect-square w-full max-w-[580px]" label="Simulated shoppers · sample" />
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-5" data-reveal>
        <SpecStrip />
      </div>

      <div data-reveal>
        <BackedByDigimuse />
      </div>

      <Section id="output" eyebrow="The output" title="A ranked answer, not a hunch." lede="Every ad scored on your exact buyer, with how sure we are.">
        <div data-reveal>
          <HeroConsole />
        </div>
      </Section>

      <Section id="how" eyebrow="The engine" title="Five stages from raw data to a funding decision." lede="Built on India's own data. Anchored to real outcomes.">
        <div data-reveal>
          <EnginePipeline />
        </div>
      </Section>

      <Section id="india" eyebrow="Audience intelligence" title="Know which ad wins, and for whom." lede="One creative rarely wins everywhere. See every segment's response before a rupee goes live.">
        <div data-reveal>
          <SegmentHeatmap />
        </div>
      </Section>

      <section id="proof" className="mx-auto grid max-w-6xl scroll-mt-20 items-center gap-12 px-5 py-20 lg:grid-cols-[0.8fr_1.2fr]">
        <div data-reveal className="flex flex-col gap-4">
          <span className="font-mono text-[11.5px] uppercase tracking-[0.14em] text-[#3ddcff]">Accuracy</span>
          <h2 className="text-3xl font-semibold leading-[1.08] tracking-[-0.025em] md:text-[42px]">Every prediction carries a band. Every band gets checked.</h2>
          <ul className="mt-2 flex flex-col gap-3 font-mono text-[13px] text-muted">
            <li className="flex gap-3">
              <span className="text-[#3ddcff]">01</span> Logged before launch, with confidence
            </li>
            <li className="flex gap-3">
              <span className="text-[#3ddcff]">02</span> Compared with real Meta results
            </li>
            <li className="flex gap-3">
              <span className="text-[#3ddcff]">03</span> Misses recalibrate the model
            </li>
          </ul>
        </div>
        <div data-reveal>
          <AccuracyChart />
        </div>
      </section>

      <Section id="savings" eyebrow="Budget" title="Stop paying Meta to learn what you could know first.">
        <div data-reveal>
          <BudgetCalculator />
        </div>
      </Section>

      <section className="mx-auto max-w-6xl px-5 py-16">
        <div data-reveal className="grid grid-cols-2 overflow-hidden rounded-2xl border border-line md:grid-cols-4">
          {TRUST.map(([t, d], k) => (
            <div key={t} className={`border-line p-6 ${k % 2 ? "border-l" : ""} ${k > 1 ? "border-t md:border-t-0" : ""} ${k === 2 ? "md:border-l" : ""}`}>
              <div className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#b6f36a]">{t}</div>
              <div className="mt-2 text-[14px] text-muted">{d}</div>
            </div>
          ))}
        </div>
      </section>

      <section className="relative mx-auto max-w-6xl px-5 pb-24 pt-8">
        <div data-reveal className="relative overflow-hidden rounded-3xl border border-line-strong bg-[#090a10] px-8 py-16 text-center">
          <div className="grid-bg pointer-events-none absolute inset-0 opacity-60" aria-hidden="true" />
          <PeopleGlobe className="pointer-events-none absolute -right-24 top-1/2 h-[460px] w-[460px] -translate-y-1/2 opacity-40" cards={false} people={14} dots={600} />
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(600px_280px_at_50%_0%,rgba(123,104,245,0.35),transparent_70%)]" aria-hidden="true" />
          <h2 className="relative text-4xl font-semibold tracking-[-0.028em] md:text-[52px]">Fund the winners. Skip the rest.</h2>
          <p className="relative mt-3 font-mono text-[13px] text-faint">Invite-only · onboarding Indian brands and agencies</p>
          <div className="relative mt-8 flex flex-wrap justify-center gap-3">
            <Link href="/signup" className="btn-primary rounded-lg px-7 py-3 text-[14.5px] font-semibold">
              Request access
            </Link>
            <Link href="/contact" className="rounded-lg border border-line-strong px-7 py-3 text-[14.5px] font-medium hover:bg-white/[0.04]">
              Book a technical demo →
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
