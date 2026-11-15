"use client";
import { useActionState } from "react";
import { submitContact, type ContactState } from "@/app/actions/contact";

const TOPICS: [string, string][] = [
  ["demo", "Book a demo"],
  ["access", "Request access"],
  ["pilot", "Apply for a pilot"],
  ["growth", "Growth plan"],
  ["agency", "Agency plan"],
  ["other", "Something else"],
];

const SPEND = ["Under ₹1 lakh / month", "₹1–5 lakh / month", "₹5–20 lakh / month", "₹20 lakh+ / month", "Not running ads yet"];

export function ContactForm({ topic }: { topic: string }) {
  const [state, action, pending] = useActionState<ContactState, FormData>(submitContact, null);

  if (state?.ok)
    return (
      <div role="status" className="glass rounded-3xl p-8">
        <h2 className="text-[22px] font-semibold">Thanks, we&apos;ve got it.</h2>
        <p className="mt-2 text-[15px] text-muted">A person from our team will reply to your email soon.</p>
      </div>
    );

  return (
    <form action={action} className="glass flex flex-col gap-4 rounded-3xl p-7">
      <div className="grid gap-4 sm:grid-cols-2">
        <label>
          <span className="label">Your name</span>
          <input name="name" required maxLength={120} autoComplete="name" className="input h-11" />
        </label>
        <label>
          <span className="label">Work email</span>
          <input name="email" type="email" required maxLength={200} autoComplete="email" placeholder="you@brand.com" className="input h-11" />
        </label>
        <label>
          <span className="label">Company or brand</span>
          <input name="company" maxLength={160} autoComplete="organization" className="input h-11" />
        </label>
        <label>
          <span className="label">Your role</span>
          <input name="role" maxLength={80} placeholder="Founder, growth lead, agency…" className="input h-11" />
        </label>
        <label>
          <span className="label">What can we help with?</span>
          <select name="topic" defaultValue={TOPICS.some(([k]) => k === topic) ? topic : "demo"} className="input h-11">
            {TOPICS.map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="label">Monthly Meta ad spend</span>
          <select name="ad_spend" defaultValue="" className="input h-11">
            <option value="">Choose one</option>
            {SPEND.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
      </div>
      <label>
        <span className="label">Anything we should know? (optional)</span>
        <textarea name="message" rows={4} maxLength={4000} className="input" />
      </label>
      {/* Honeypot, hidden from people */}
      <input name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />
      {state?.error ? <p className="text-sm text-red-600">{state.error}</p> : null}
      <button disabled={pending} className="btn-primary h-12 rounded-xl text-[15px] font-semibold disabled:opacity-60">
        {pending ? "Sending…" : "Send"}
      </button>
      <p className="text-xs text-faint">We use these details only to reply to you. See Privacy and data.</p>
    </form>
  );
}
