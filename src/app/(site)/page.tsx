import Link from "next/link";
import type { Metadata } from "next";
import { Section } from "@/components/site/site-chrome";
import { ABTester, HeroDemo, LearnLoop, ShopperExplorer, SourceMarquee, StepsShowcase } from "@/components/site/home-interactive";

export const metadata: Metadata = {
  title: "PerfX · Know which ad wins before you spend",
  description: "Test your Meta ads on simulated Indian shoppers. Launch only the winners.",
};

const FAQ = [
  { q: "Are these real people?", a: "No. Simulated shoppers built from India's own data, then tuned with real survey answers and real ad results." },
  { q: "How accurate is it?", a: "Every prediction is logged before launch and checked against the real result. You see that record." },
  { q: "Is my data safe?", a: "Encrypted, used only for your brand, only with your consent. Never sold." },
  { q: "Which channels?", a: "Meta today. Google and YouTube next." },
];

export default function SiteHome() {
  return (
    <>
      {/* Hero */}
      <section className="mx-auto grid max-w-6xl items-center gap-10 px-5 pb-10 pt-12 lg:grid-cols-[1fr_1.05fr] lg:pt-16">
        <div className="flex flex-col gap-6">
          <span data-hero className="w-fit rounded-full border border-line bg-panel px-3 py-1 text-[12px] text-muted">
            🇮🇳 Built for Indian brands on Meta
          </span>
          <h1 data-hero className="text-[46px] font-semibold leading-[0.98] tracking-[-0.045em] md:text-[68px]">
            Know which ad wins.
            <br />
            <span className="bg-gradient-to-r from-[#7b68f5] via-[#0ea5c6] to-[#65a30d] bg-clip-text text-transparent">Before you spend.</span>
          </h1>
          <p data-hero className="max-w-md text-[18px] leading-snug text-muted">
            Test ads on simulated Indian shoppers. Launch only the winners.
          </p>
          <div data-hero className="flex flex-wrap gap-3">
            <Link href="/signup" className="btn-primary rounded-xl px-6 py-3.5 text-[15px] font-semibold">
              Request access
            </Link>
            <Link href="/contact" className="rounded-xl border border-line-strong px-6 py-3.5 text-[15px] font-medium hover:bg-stone-100">
              Book a demo
            </Link>
          </div>
          <div data-hero className="flex gap-8 pt-2">
            {[
              ["Minutes", "not weeks"],
              ["Up to 400", "shoppers per test"],
              ["8", "India data sources"],
            ].map(([a, b]) => (
              <div key={a}>
                <div className="text-[22px] font-semibold tracking-tight">{a}</div>
                <div className="text-[12px] text-faint">{b}</div>
              </div>
            ))}
          </div>
        </div>
        <div data-hero>
          <HeroDemo />
        </div>
      </section>

      {/* Data strip */}
      <section className="mx-auto max-w-6xl px-5 pb-6">
        <p className="mb-2 text-center text-[12px] uppercase tracking-[0.12em] text-faint">Shoppers built from</p>
        <SourceMarquee />
      </section>

      <Section id="how" eyebrow="How it works" title="Four steps. Zero guesswork.">
        <div data-reveal>
          <StepsShowcase />
        </div>
      </Section>

      <Section id="india" eyebrow="Built for India" title="Meet your shoppers." lede="Metros to villages, in the mix Meta actually reaches.">
        <div data-reveal>
          <ShopperExplorer />
        </div>
      </Section>

      <Section id="test" eyebrow="Test anything" title="A or B? Know first.">
        <div data-reveal>
          <ABTester />
        </div>
      </Section>

      <section id="proof" className="mx-auto grid max-w-6xl scroll-mt-20 items-center gap-10 px-5 py-20 lg:grid-cols-2">
        <div data-reveal className="flex flex-col gap-4">
          <span className="eyebrow text-violet-ink">Accuracy</span>
          <h2 className="text-3xl font-semibold leading-[1.05] tracking-[-0.035em] md:text-[46px]">Every prediction gets checked.</h2>
          <p className="max-w-md text-[16px] text-muted">Logged before launch. Compared with real results. Smarter every campaign.</p>
        </div>
        <div data-reveal>
          <LearnLoop />
        </div>
      </section>

      <Section id="faq" eyebrow="FAQ" title="Quick answers.">
        <div className="grid gap-3 md:grid-cols-2">
          {FAQ.map((f) => (
            <details key={f.q} data-reveal className="glass group rounded-2xl px-6 py-4">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[16px] font-medium [&::-webkit-details-marker]:hidden">
                {f.q}
                <span className="text-[20px] text-faint transition-transform group-open:rotate-45">+</span>
              </summary>
              <p className="mt-2 text-[14px] leading-relaxed text-muted">{f.a}</p>
            </details>
          ))}
        </div>
      </Section>

      <section className="mx-auto max-w-6xl px-5 pb-24">
        <div data-reveal data-theme="dark" className="relative overflow-hidden rounded-[32px] border border-line bg-[#07080c] px-8 py-16 text-center text-fg">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(600px_300px_at_50%_0%,rgba(139,123,255,0.35),transparent_70%)]" />
          <h2 className="relative text-4xl font-semibold tracking-[-0.04em] md:text-[54px]">Stop guessing.</h2>
          <p className="relative mt-3 text-[17px] text-muted">Invite-only for now.</p>
          <div className="relative mt-8 flex flex-wrap justify-center gap-3">
            <Link href="/signup" className="btn-primary rounded-xl px-7 py-3.5 text-[15px] font-semibold">
              Request access
            </Link>
            <Link href="/contact" className="rounded-xl border border-line-strong px-7 py-3.5 text-[15px] font-medium hover:bg-white/10">
              Book a demo
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
