import Link from "next/link";
import type { Metadata } from "next";
import { Section } from "@/components/site/site-chrome";

export const metadata: Metadata = { title: "About · PerfX", description: "We're building the most accurate model of the Indian consumer, starting with ads." };

const BELIEFS = [
  { t: "Show the score, wins and misses", d: "Every prediction is logged before launch and checked after. If we can't show how we did, we haven't earned your budget." },
  { t: "India first, not India later", d: "Our shoppers start from India's own data: the Census, labour and income surveys, and how Meta's audience here is actually split." },
  { t: "Your data stays yours", d: "We use a brand's data only with its consent, only for that brand, and never sell it." },
  { t: "Honest about uncertainty", d: "Every answer comes with how sure we are. A confident wrong answer costs more than a careful right one." },
];

const ROADMAP = [
  { t: "Now", d: "Meta ads for Indian D2C brands and the agencies that run them." },
  { t: "Next", d: "Google and YouTube, plus pricing, offer and launch-market questions." },
  { t: "Later", d: "Consumer research on the same simulated India, for any company trying to win here." },
];

export default function AboutPage() {
  return (
    <>
      <section className="mx-auto max-w-6xl px-5 pb-6 pt-16">
        <span data-hero className="eyebrow text-cyan-ink">
          About PerfX
        </span>
        <h1 data-hero className="mt-4 max-w-3xl text-[40px] font-semibold leading-[1.05] tracking-[-0.04em] md:text-[54px]">
          We&apos;re building the most accurate model of the Indian consumer.
        </h1>
        <p data-hero className="mt-5 max-w-2xl text-[17px] leading-relaxed text-muted">
          We start with the question every brand asks each week: which of these ads will actually work? Then we take the same model of India to every decision a company makes before it spends.
        </p>
      </section>

      <Section eyebrow="Why we exist" title="Brands pay to learn what they could have known.">
        <div data-reveal className="grid gap-6 text-[15px] leading-relaxed text-muted md:grid-cols-2">
          <p>
            We&apos;ve spent years running ads for Indian brands. The pattern never changes: a team picks creatives on instinct, launches them, and lets the budget discover which ones were wrong. With Meta now automating targeting, the creative is the main thing left to get right, and it&apos;s still mostly a guess.
          </p>
          <p>
            The tools that promise to predict ads were built on American shoppers. They don&apos;t understand a Tier 3 buyer choosing COD, a Hinglish hook, or a ₹50 price gap. PerfX is built from India&apos;s own data and checked against real Indian results.
          </p>
        </div>
      </Section>

      <Section eyebrow="What we believe" title="Four rules we build by.">
        <div className="grid gap-4 md:grid-cols-2">
          {BELIEFS.map((b) => (
            <div key={b.t} data-reveal className="glass lift rounded-2xl p-6">
              <h3 className="text-[17px] font-semibold">{b.t}</h3>
              <p className="mt-2 text-[14px] leading-relaxed text-muted">{b.d}</p>
            </div>
          ))}
        </div>
      </Section>

      <Section eyebrow="Where we're going" title="Ads first. Then every decision about India.">
        <div className="grid gap-4 md:grid-cols-3">
          {ROADMAP.map((r) => (
            <div key={r.t} data-reveal className="rounded-2xl border border-line bg-panel p-6">
              <span className="font-mono text-[13px] text-violet-ink">{r.t}</span>
              <p className="mt-2 text-[15px] leading-relaxed">{r.d}</p>
            </div>
          ))}
        </div>
        <div data-reveal className="mt-10 flex flex-wrap items-center gap-3">
          <Link href="/contact" className="btn-primary rounded-xl px-6 py-3 text-[15px] font-semibold">
            Talk to us
          </Link>
          <span className="text-[14px] text-muted">Built in Bengaluru.</span>
        </div>
      </Section>
    </>
  );
}
