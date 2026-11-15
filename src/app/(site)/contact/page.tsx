import type { Metadata } from "next";
import { ContactForm } from "./contact-form";

export const metadata: Metadata = { title: "Contact · PerfX", description: "Book a demo, apply for a pilot or ask us anything." };

export default async function ContactPage({ searchParams }: PageProps<"/contact">) {
  const { topic } = await searchParams;
  return (
    <section className="mx-auto grid max-w-6xl gap-10 px-5 py-16 lg:grid-cols-[0.9fr_1.1fr]">
      <div className="flex flex-col gap-5">
        <span data-hero className="eyebrow text-cyan-ink">
          Contact
        </span>
        <h1 data-hero className="text-[40px] font-semibold leading-[1.05] tracking-[-0.04em] md:text-[50px]">
          Let&apos;s test your next ads.
        </h1>
        <p data-hero className="text-[17px] leading-relaxed text-muted">
          Book a 30-minute demo, apply for a pilot on your real campaigns, or just ask a question. A person reads every message.
        </p>
        <ul data-hero className="mt-2 flex flex-col gap-3 text-[15px]">
          <li className="glass rounded-2xl px-5 py-4">
            <b>Demo.</b> <span className="text-muted">We run your ads through PerfX live with you.</span>
          </li>
          <li className="glass rounded-2xl px-5 py-4">
            <b>Pilot.</b> <span className="text-muted">A few weeks on real campaigns, predictions checked against real results.</span>
          </li>
          <li className="glass rounded-2xl px-5 py-4">
            <b>Agencies.</b> <span className="text-muted">Run PerfX across your clients&apos; brands.</span>
          </li>
        </ul>
      </div>
      <div data-hero>
        <ContactForm topic={typeof topic === "string" ? topic : "demo"} />
      </div>
    </section>
  );
}
