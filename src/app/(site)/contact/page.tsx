import type { Metadata } from "next";
import { ContactForm } from "./contact-form";

export const metadata: Metadata = { title: "Contact · PerfX", description: "Book a demo, apply for a pilot or ask us anything." };

export default async function ContactPage({ searchParams }: PageProps<"/contact">) {
  const { topic } = await searchParams;
  return (
    <section className="mx-auto grid max-w-6xl gap-10 px-5 py-16 lg:grid-cols-[0.9fr_1.1fr]">
      <div className="flex flex-col gap-5">
        <span data-hero className="font-mono text-[11.5px] uppercase tracking-[0.14em] text-[#014ae5]">
          Contact
        </span>
        <h1 data-hero className="text-[40px] font-semibold leading-[1.05] tracking-[-0.028em] md:text-[50px]">
          Test your <span className="text-indigo-600">next ads.</span>
        </h1>
        <p data-hero className="text-[17px] leading-relaxed text-muted">
          Demo, pilot or a question. A real person replies.
        </p>
        <ul data-hero className="mt-2 flex flex-col gap-3 text-[15px]">
          <li className="glass rounded-2xl px-5 py-4">
            <b>Technical demo</b> <span className="text-muted">· your ads, tested live</span>
          </li>
          <li className="glass rounded-2xl px-5 py-4">
            <b>Pilot</b> <span className="text-muted">· real campaigns, real results</span>
          </li>
          <li className="glass rounded-2xl px-5 py-4">
            <b>Agencies</b> <span className="text-muted">· all your brands, one place</span>
          </li>
        </ul>
      </div>
      <div data-hero>
        <ContactForm topic={typeof topic === "string" ? topic : "demo"} />
      </div>
    </section>
  );
}
