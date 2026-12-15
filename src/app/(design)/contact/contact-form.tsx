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

const FIELD = "liquid-glass h-11 w-full rounded-lg bg-transparent px-3 text-[13px] text-white outline-none";
const LABEL = "mb-1.5 block text-[12px] text-white/60";
const BUTTON = "h-11 w-full rounded-full text-[14px] font-semibold text-[#14102a] disabled:cursor-not-allowed disabled:opacity-40";
const PURPLE_GRADIENT = "linear-gradient(180deg, #b7acff, #8f80f0)";

export function ContactForm({ topic }: { topic: string }) {
  const [state, action, pending] = useActionState<ContactState, FormData>(submitContact, null);

  if (state?.ok)
    return (
      <div role="status" className="liquid-glass-strong rounded-3xl p-8 text-white">
        <h2 className="text-[22px] font-medium">Thanks, we&apos;ve got it.</h2>
        <p className="mt-2 text-[14px] text-white/60">A person from our team will reply to your email soon.</p>
      </div>
    );

  return (
    <form action={action} className="liquid-glass-strong flex flex-col gap-4 rounded-3xl p-7 text-white">
      <div className="grid gap-4 sm:grid-cols-2">
        <label>
          <span className={LABEL}>Your name</span>
          <input name="name" required maxLength={120} autoComplete="name" className={FIELD} />
        </label>
        <label>
          <span className={LABEL}>Work email</span>
          <input name="email" type="email" required maxLength={200} autoComplete="email" placeholder="you@brand.com" className={FIELD} />
        </label>
        <label>
          <span className={LABEL}>Company or brand</span>
          <input name="company" maxLength={160} autoComplete="organization" className={FIELD} />
        </label>
        <label>
          <span className={LABEL}>Your role</span>
          <input name="role" maxLength={80} placeholder="Founder, growth lead, agency…" className={FIELD} />
        </label>
        <label>
          <span className={LABEL}>What can we help with?</span>
          <select name="topic" defaultValue={TOPICS.some(([k]) => k === topic) ? topic : "demo"} className={FIELD}>
            {TOPICS.map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className={LABEL}>Monthly Meta ad spend</span>
          <select name="ad_spend" defaultValue="" className={FIELD}>
            <option value="">Choose one</option>
            {SPEND.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
      </div>
      <label>
        <span className={LABEL}>Anything we should know? (optional)</span>
        <textarea name="message" rows={4} maxLength={4000} className={`${FIELD} h-auto py-2`} />
      </label>
      {/* Honeypot, hidden from people */}
      <input name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />
      {state?.error ? <p className="text-sm text-red-300">{state.error}</p> : null}
      <button disabled={pending} className={BUTTON} style={{ background: PURPLE_GRADIENT }}>
        {pending ? "Sending…" : "Send"}
      </button>
      <p className="text-xs text-white/45">We use these details only to reply to you. See Privacy and data.</p>
    </form>
  );
}
