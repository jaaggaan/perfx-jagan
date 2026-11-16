import type { Metadata } from "next";

export const metadata: Metadata = { title: "Privacy and data · PerfX", description: "What PerfX collects, why, and how it is protected." };

const ROWS: [string, string][] = [
  ["Your account", "Your name, work email and company, so you can sign in and we can set up your workspace. Sign-in uses a one-time code sent to your email; we never store a password."],
  ["Your brand and ads", "The brand details, ideal customer and ad creatives you add. They are used only to run simulations and reports for your brand, and only people in your workspace can see them."],
  ["Meta connection (optional)", "If you connect your Meta ad account, we read your past ads and their results to learn what works for you. The access token is encrypted before it is stored, and you can disconnect at any time."],
  ["Simulated shoppers", "The shoppers in a simulation are synthetic. They are built from public, aggregated Indian statistics, not from real individuals."],
  ["AI processing", "Simulations call a large language model provider to generate shoppers' reactions. Your ads are sent only for that purpose; we do not let your data be used to train public models."],
  ["Consent", "Before we use a brand's data, someone from the brand agrees to how it will be used. The agreement is recorded with its date and can be withdrawn."],
  ["Contact form", "If you write to us, we keep what you send so we can reply. We don't add you to marketing lists without asking."],
];

export default function PrivacyPage() {
  return (
    <section className="mx-auto max-w-3xl px-5 py-16">
      <span data-hero className="font-mono text-[11.5px] uppercase tracking-[0.14em] text-[#3ddcff]">
        Privacy and data
      </span>
      <h1 data-hero className="mt-4 text-[38px] font-semibold leading-[1.08] tracking-[-0.025em] md:text-[46px]">
        Your data, <span className="bg-gradient-to-r from-[#a99cff] via-[#3ddcff] to-[#b6f36a] bg-clip-text text-transparent">your rules.</span>
      </h1>
      <p data-hero className="mt-5 text-[16px] leading-relaxed text-muted">
        A plain summary of how PerfX handles data today. We follow India&apos;s Digital Personal Data Protection Act: we collect only what the product needs, use it only for the reason we gave, and never sell it.
      </p>
      <div className="mt-10 flex flex-col gap-3">
        {ROWS.map(([t, d]) => (
          <div key={t} data-reveal className="glass rounded-2xl p-6">
            <h2 className="text-[16px] font-semibold">{t}</h2>
            <p className="mt-2 text-[14px] leading-relaxed text-muted">{d}</p>
          </div>
        ))}
      </div>
      <div data-reveal className="mt-8 rounded-2xl border border-line bg-panel p-6 text-[14px] leading-relaxed text-muted">
        <b className="text-fg">Security.</b> All traffic is encrypted in transit and the database is encrypted at rest. Every workspace&apos;s data is walled off at the database level, so one brand can never read another&apos;s. To see, export or delete your data, use the contact page and we&apos;ll handle it.
      </div>
      <p className="mt-6 text-[12px] text-faint">Last updated {new Date("2026-11-15").toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}.</p>
    </section>
  );
}
