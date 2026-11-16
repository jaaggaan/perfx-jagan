import Link from "next/link";
import type { Metadata } from "next";
import { Section } from "@/components/site/site-chrome";
import { PeopleGlobe } from "@/components/site/people-globe";

export const metadata: Metadata = { title: "About · PerfX", description: "We're building the most accurate model of the Indian consumer, starting with ads." };

const BELIEFS = [
  { i: "01", t: "Show the score", d: "Wins and misses, logged." },
  { i: "02", t: "India first", d: "Built from India's own data." },
  { i: "03", t: "Your data is yours", d: "Consent first. Never sold." },
  { i: "04", t: "Honest confidence", d: "Every answer says how sure." },
];

const ROADMAP = [
  { t: "Now", d: "Meta ads", c: "from-[#7b68f5] to-[#3ddcff]" },
  { t: "Next", d: "Google · YouTube · pricing tests", c: "from-[#0ea5c6] to-[#65a30d]" },
  { t: "Later", d: "Consumer research on India", c: "from-[#65a30d] to-[#ff8a5b]" },
];

export default function AboutPage() {
  return (
    <>
      <section className="mx-auto max-w-6xl px-5 pb-4 pt-16 text-center">
        <span data-hero className="font-mono text-[11.5px] uppercase tracking-[0.14em] text-[#3ddcff]">
          About PerfX
        </span>
        <h1 data-hero className="mx-auto mt-4 max-w-4xl text-[42px] font-semibold leading-[1.0] tracking-[-0.025em] md:text-[64px]">
          The most accurate model of the{" "}
          <span className="bg-gradient-to-r from-[#a99cff] via-[#3ddcff] to-[#b6f36a] bg-clip-text text-transparent">Indian consumer.</span>
        </h1>
        <p data-hero className="mx-auto mt-5 max-w-xl text-[18px] text-muted">
          Starting with one question: which ad will win?
        </p>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-12">
        <div data-reveal data-theme="dark" className="relative grid overflow-hidden rounded-[28px] border border-line bg-[#07080c] p-7 text-fg md:grid-cols-2 md:px-10 md:py-8">
          <div className="pointer-events-none absolute -left-20 top-0 h-80 w-80 rounded-full bg-[radial-gradient(circle,rgba(139,123,255,0.35),transparent_65%)] blur-2xl" />
          <div className="relative">
            <span className="text-[13px] uppercase tracking-[0.1em] text-faint">Today</span>
            <p className="mt-2 text-[20px] font-semibold leading-tight tracking-[-0.015em] md:whitespace-nowrap md:text-[24px]">Guess, then pay Meta to learn.</p>
          </div>
          <PeopleGlobe className="pointer-events-none absolute -bottom-40 left-1/2 h-[360px] w-[360px] -translate-x-1/2 opacity-30" cards={false} people={10} dots={500} />
          <div className="relative mt-8 md:mt-0 md:border-l md:border-line md:pl-10">
            <span className="text-[13px] uppercase tracking-[0.1em] text-[#b6f36a]">With PerfX</span>
            <p className="mt-2 text-[20px] font-semibold leading-tight tracking-[-0.015em] md:whitespace-nowrap md:text-[24px]">Test first. Fund only winners.</p>
          </div>
        </div>
      </section>

      <Section eyebrow="What we believe" title="Four rules.">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {BELIEFS.map((b) => (
            <div key={b.t} data-reveal className="rounded-2xl border border-line bg-panel/60 p-6">
              <span className="font-mono text-[12px] text-[#3ddcff]">{b.i}</span>
              <h3 className="mt-5 text-[18px] font-semibold">{b.t}</h3>
              <p className="mt-1 text-[14px] text-muted">{b.d}</p>
            </div>
          ))}
        </div>
      </Section>

      <Section eyebrow="Where we're going" title="Ads first. Then all of India.">
        <div className="grid gap-3 md:grid-cols-3">
          {ROADMAP.map((r, k) => (
            <div key={r.t} data-reveal className="relative overflow-hidden rounded-3xl border border-line bg-panel p-6">
              <div className={`absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r ${r.c}`} />
              <span className="font-mono text-[13px] text-faint">0{k + 1} · {r.t}</span>
              <p className="mt-3 text-[20px] font-semibold tracking-tight">{r.d}</p>
            </div>
          ))}
        </div>
        <div data-reveal className="mt-10 flex flex-wrap items-center gap-4">
          <Link href="/contact" className="btn-primary rounded-xl px-6 py-3 text-[15px] font-semibold">
            Talk to us
          </Link>
          <span className="font-mono text-[12px] text-faint">Built in Bengaluru</span>
        </div>
      </Section>
    </>
  );
}
