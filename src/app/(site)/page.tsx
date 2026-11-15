import Link from "next/link";
import type { Metadata } from "next";
import { PersonaSwarm } from "@/components/persona-swarm";
import { Section } from "@/components/site/site-chrome";

export const metadata: Metadata = {
  title: "PerfX · Know which ad wins before you spend",
  description: "Test your Meta ads on a simulated Indian audience, get them ranked with the reasons why, and put money behind the winners.",
};

const SAMPLE = [
  { rank: 1, ad: "Reel · trust angle · free gift · Hinglish", score: "Top pick", why: "Tier 2 women 25–34 stop for the face-to-camera demo; a gift beats a % discount" },
  { rank: 2, ad: "Static · price angle · 20% off · Hindi", score: "Strong", why: "Works with price-aware COD buyers in smaller towns" },
  { rank: 3, ad: "Carousel · quality angle · English", score: "Mixed", why: "Lands in metros, skipped almost everywhere else" },
];

const PROBLEMS = [
  { t: "Brands guess, then pay to learn", d: "Most ads are picked by gut feel, and Meta's budget is spent finding out which ones were wrong." },
  { t: "Testing is slow and costly", d: "Live A/B tests take days and real money. Traditional pre-testing takes weeks and is priced for big brands." },
  { t: "Global tools don't read India", d: "Prediction tools trained on US shoppers miss Indian price sensitivity, languages, COD and life outside the metros." },
];

const STEPS = [
  { n: "01", t: "Tell us who buys", d: "Describe your ideal customer in words, let us read your website, or pull it from your Meta account." },
  { n: "02", t: "Add your ads", d: "Upload the creatives, angles, offers and languages you're choosing between." },
  { n: "03", t: "Simulated shoppers react", d: "Hundreds of realistic Indian shoppers who match your buyer scroll past, stop, watch, click and explain why." },
  { n: "04", t: "Get a ranked report", d: "See which ad wins, for whom, how sure we are, and what to fix. Launch the winners, skip the rest." },
];

const TESTS = [
  { t: "Creative", d: "Reel vs static, face vs product, the first three seconds." },
  { t: "Message", d: "Price vs quality vs trust. Which angle actually moves your buyer." },
  { t: "Offer and price", d: "20% off vs a free gift. ₹299 vs ₹349." },
  { t: "Language", d: "Hindi, English, Hinglish and regional versions side by side." },
  { t: "Who it's for", d: "Which ad wins with Tier 2 women 25–34 and which with metro men." },
];

const INDIA = [
  { t: "Real India data, not invented people", d: "Every shopper's city, age, income and job come from the Census, PLFS, PRICE and other Indian public surveys." },
  { t: "Shaped like Meta's audience", d: "The age and gender mix follows who Meta actually shows ads to in India, not the whole population." },
  { t: "Beyond the metros", d: "Big cities, Tier 2 and Tier 3 towns and villages, in the proportions online India really lives in." },
  { t: "Price-aware by default", d: "Shoppers weigh rupees, COD, discounts and trust the way Indian buyers do." },
];

const FAQ = [
  { q: "Are these real people?", a: "No. They are simulated shoppers built from real Indian data: who lives where, what they earn, what work they do, and how Meta's audience is split. Over time we tune them with real survey answers and your real ad results." },
  { q: "How accurate is it?", a: "Every prediction is logged before launch and compared with the real result afterwards. We show you that record instead of a marketing number, and each report states how confident it is." },
  { q: "What do I need to start?", a: "Your ads and a description of your buyer. Connecting your Meta ad account is optional and lets us learn from your past results." },
  { q: "Is my data safe?", a: "Your data is encrypted, used only for your brand, and only with your consent. We never sell it or use it to train public models. See Privacy and data." },
  { q: "Which channels do you cover?", a: "Meta (Facebook and Instagram) today. Google and YouTube are next." },
  { q: "What does it cost?", a: "PerfX is invite-only while we onboard a small number of brands and agencies. See Pricing, request access or book a demo." },
];

export default function SiteHome() {
  return (
    <>
      {/* Hero */}
      <section className="mx-auto grid max-w-6xl items-center gap-10 px-5 pb-16 pt-14 lg:grid-cols-[1.05fr_1fr] lg:pt-20">
        <div className="flex flex-col gap-6">
          <span data-hero className="eyebrow text-cyan-ink">
            Built for Indian brands on Meta
          </span>
          <h1 data-hero className="text-[42px] font-semibold leading-[1.02] tracking-[-0.04em] md:text-[58px]">
            Know which ad wins{" "}
            <span className="bg-gradient-to-r from-[#7b68f5] via-[#0ea5c6] to-[#65a30d] bg-clip-text text-transparent">before you spend.</span>
          </h1>
          <p data-hero className="max-w-xl text-[17px] leading-relaxed text-muted">
            PerfX shows your ads to a simulated Indian audience, ranks them with the reasons why, and checks every prediction against real results. You put money behind the winners.
          </p>
          <div data-hero className="flex flex-wrap gap-3">
            <Link href="/signup" className="btn-primary rounded-xl px-6 py-3 text-[15px] font-semibold">
              Request access
            </Link>
            <Link href="/contact" className="rounded-xl border border-line-strong px-6 py-3 text-[15px] font-medium hover:bg-stone-100">
              Book a demo
            </Link>
          </div>
          <ul data-hero className="flex flex-col gap-1.5 text-[14px] text-muted">
            <li>✓ Shoppers built from Census, PLFS and Meta audience data</li>
            <li>✓ A ranked report in minutes, not weeks</li>
            <li>✓ Your data used only for you, only with your consent</li>
          </ul>
        </div>

        <div data-hero data-theme="dark" className="relative overflow-hidden rounded-3xl border border-line bg-[#07080c] p-5 text-fg shadow-[0_30px_80px_-40px_rgba(60,40,160,0.6)]">
          <div className="pointer-events-none absolute -left-20 top-0 h-72 w-72 rounded-full bg-[radial-gradient(circle,rgba(139,123,255,0.35),transparent_65%)] blur-2xl" aria-hidden="true" />
          <div className="pointer-events-none absolute -right-10 bottom-0 h-72 w-72 rounded-full bg-[radial-gradient(circle,rgba(61,220,255,0.22),transparent_65%)] blur-2xl" aria-hidden="true" />
          <div className="relative flex items-center justify-between text-[12px] text-faint">
            <span>Simulation · 400 shoppers</span>
            <span className="rounded-full border border-line px-2 py-0.5">Sample</span>
          </div>
          <div className="relative mx-auto h-[260px] w-full max-w-[340px]">
            <PersonaSwarm ambient size={300} className="absolute inset-0" />
          </div>
          <div className="relative flex flex-col gap-2">
            {SAMPLE.map((s) => (
              <div key={s.rank} className="flex items-start gap-3 rounded-xl border border-line bg-white/5 px-3 py-2.5">
                <span className="mt-0.5 font-mono text-[12px] text-cyan-ink">#{s.rank}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2 text-[13px] font-medium">
                    <span className="truncate">{s.ad}</span>
                    <span className="shrink-0 text-[11px] text-lime-ink">{s.score}</span>
                  </div>
                  <p className="mt-0.5 text-[12px] leading-snug text-muted">{s.why}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Problem */}
      <Section id="problem" eyebrow="The problem" title="Most ads are picked by gut feel, then Meta's budget finds out.">
        <div className="grid gap-4 md:grid-cols-3">
          {PROBLEMS.map((p) => (
            <div key={p.t} data-reveal className="glass lift rounded-2xl p-6">
              <h3 className="text-[17px] font-semibold">{p.t}</h3>
              <p className="mt-2 text-[14px] leading-relaxed text-muted">{p.d}</p>
            </div>
          ))}
        </div>
      </Section>

      {/* How it works */}
      <Section id="how" eyebrow="How it works" title="From brief to ranked ads in four steps." lede="No panels to recruit, no weeks of waiting. You see how your buyers react before a rupee goes live.">
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s) => (
            <div key={s.n} data-reveal className="glass rounded-2xl p-6">
              <span className="font-mono text-[13px] text-violet-ink">{s.n}</span>
              <h3 className="mt-3 text-[17px] font-semibold">{s.t}</h3>
              <p className="mt-2 text-[14px] leading-relaxed text-muted">{s.d}</p>
            </div>
          ))}
        </div>
      </Section>

      {/* What you can test */}
      <Section id="test" eyebrow="What you can test" title="Every choice that decides whether an ad works.">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {TESTS.map((t) => (
            <div key={t.t} data-reveal className="rounded-2xl border border-line bg-panel p-5">
              <h3 className="text-[15px] font-semibold">{t.t}</h3>
              <p className="mt-1.5 text-[13px] leading-relaxed text-muted">{t.d}</p>
            </div>
          ))}
        </div>
      </Section>

      {/* Built for India */}
      <Section id="india" eyebrow="Built for India" title="Made for how India actually buys." lede="Tools trained on American shoppers don't know a ₹349 COD order from Indore. Ours start from India's own data.">
        <div className="grid gap-4 md:grid-cols-2">
          {INDIA.map((c) => (
            <div key={c.t} data-reveal className="glass lift rounded-2xl p-6">
              <h3 className="text-[17px] font-semibold">{c.t}</h3>
              <p className="mt-2 text-[14px] leading-relaxed text-muted">{c.d}</p>
            </div>
          ))}
        </div>
      </Section>

      {/* Proof */}
      <Section id="proof" eyebrow="Accuracy" title="We keep score on every prediction." lede="Every prediction is written down before your ads go live, then compared with what actually happened. That record, wins and misses, is how PerfX earns trust and gets sharper with every campaign.">
        <div className="grid gap-4 md:grid-cols-3">
          {[
            ["Predict", "Ranked ads with a confidence band, logged before launch."],
            ["Measure", "Real Meta results come back and sit next to the prediction."],
            ["Learn", "Misses tune the model for your brand and your category."],
          ].map(([t, d]) => (
            <div key={t} data-reveal className="rounded-2xl border border-line bg-panel p-6">
              <h3 className="text-[17px] font-semibold">{t}</h3>
              <p className="mt-2 text-[14px] leading-relaxed text-muted">{d}</p>
            </div>
          ))}
        </div>
      </Section>

      {/* FAQ */}
      <Section id="faq" eyebrow="FAQ" title="Questions brands ask us.">
        <div className="flex flex-col gap-3">
          {FAQ.map((f) => (
            <details key={f.q} data-reveal className="glass group rounded-2xl px-6 py-4">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[16px] font-medium [&::-webkit-details-marker]:hidden">
                {f.q}
                <span className="text-faint transition-transform group-open:rotate-45">+</span>
              </summary>
              <p className="mt-3 text-[14px] leading-relaxed text-muted">{f.a}</p>
            </details>
          ))}
        </div>
      </Section>

      {/* CTA */}
      <section className="mx-auto max-w-6xl px-5 pb-24">
        <div data-reveal data-theme="dark" className="relative overflow-hidden rounded-3xl border border-line bg-[#07080c] px-8 py-14 text-center text-fg">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(600px_300px_at_50%_0%,rgba(139,123,255,0.3),transparent_70%)]" aria-hidden="true" />
          <h2 className="relative text-3xl font-semibold tracking-[-0.03em] md:text-[40px]">See which of your ads would win.</h2>
          <p className="relative mx-auto mt-3 max-w-xl text-[16px] text-muted">PerfX is invite-only for now. Request access, or let us walk you through it on a call.</p>
          <div className="relative mt-7 flex flex-wrap justify-center gap-3">
            <Link href="/signup" className="btn-primary rounded-xl px-6 py-3 text-[15px] font-semibold">
              Request access
            </Link>
            <Link href="/contact" className="rounded-xl border border-line-strong px-6 py-3 text-[15px] font-medium hover:bg-white/10">
              Book a demo
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
