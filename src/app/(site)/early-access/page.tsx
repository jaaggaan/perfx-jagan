import type { Metadata } from "next";
import { isInterest, type Interest } from "@/lib/early-access";
import { EarlyAccessForm } from "./early-access-form";

export const metadata: Metadata = {
  title: "Early access · PerfX",
  description: "Get early access to PerfX: join the list, start with a back-test on your past ads, or a live pilot. Optionally sign a non-binding letter of intent.",
};

const STEPS = [
  ["Back-test", "We rank your past ads without seeing results, then compare with what really happened."],
  ["Live test", "We predict your next ads before launch and check against small live tests."],
  ["Proof", "You get every result, misses included, in one accuracy report."],
];

export default async function EarlyAccessPage({ searchParams }: PageProps<"/early-access">) {
  // ?interest=early_access|backtest|pilot and ?loi=1. Old links (?type=waitlist|pilot|loi) still work.
  const { interest, loi, type } = await searchParams;
  const legacy: Record<string, Interest> = { waitlist: "early_access", pilot: "pilot", backtest: "backtest" };
  const initial: Interest = isInterest(interest) ? interest : typeof type === "string" && legacy[type] ? legacy[type] : "early_access";
  const initialLoi = loi === "1" || type === "loi";
  return (
    <section className="mx-auto grid max-w-6xl gap-10 px-5 py-16 lg:grid-cols-[0.85fr_1.15fr]">
      <div className="flex flex-col gap-5">
        <span data-hero className="font-mono text-[11.5px] uppercase tracking-[0.14em] text-[#3ddcff]">
          Early access
        </span>
        <h1 data-hero className="text-[40px] font-semibold leading-[1.05] tracking-[-0.028em] md:text-[50px]">
          Be one of our{" "}
          <span className="bg-gradient-to-r from-[#a99cff] via-[#3ddcff] to-[#b6f36a] bg-clip-text text-transparent">first brands.</span>
        </h1>
        <p data-hero className="text-[17px] leading-relaxed text-muted">
          We&apos;re onboarding a small group of Indian brands and agencies. Start with a back-test on your past ads, or just join the list.
        </p>
        <ol data-hero className="mt-2 flex flex-col gap-3 text-[15px]">
          {STEPS.map(([t, d], i) => (
            <li key={t} className="glass rounded-2xl px-5 py-4">
              <span className="font-mono text-[12px] text-faint">0{i + 1}</span> <b>{t}</b>
              <p className="mt-1 text-[14px] text-muted">{d}</p>
            </li>
          ))}
        </ol>
        <p data-hero className="text-[13px] text-faint">
          Your data stays yours. Shared only if you opt in, used only for your predictions and our accuracy, never shown to other brands. Withdraw anytime.
        </p>
      </div>
      <div data-hero>
        <EarlyAccessForm initial={initial} initialLoi={initialLoi} />
      </div>
    </section>
  );
}
