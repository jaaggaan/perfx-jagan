"use client";
import Link from "next/link";
import { useActionState, useMemo, useState } from "react";
import { submitEarlyAccess, type EarlyAccessState } from "@/app/actions/early-access";
import { CATEGORIES, CONSENTS, DATA_ACCESS, INTERESTS, SPEND, loiText, todayIST, type Interest } from "@/lib/early-access";

const BUTTON: Record<Interest, string> = { early_access: "Get early access", backtest: "Get early access + back-test", loi: "Sign the letter" };

export function EarlyAccessForm({ initial }: { initial: Interest }) {
  const [state, action, pending] = useActionState<EarlyAccessState, FormData>(submitEarlyAccess, null);
  const [interest, setInterest] = useState<Interest>(initial);
  // Live values for the LOI preview (the server rebuilds the same text from the submitted form).
  const [f, setF] = useState({ name: "", title: "", email: "", company: "", legal_name: "" });
  const on = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF((p) => ({ ...p, [k]: e.target.value }));
  const preview = useMemo(() => loiText(f, todayIST()), [f]);
  const backtest = interest === "backtest";
  const loi = interest === "loi";

  if (state?.ok) {
    const i = state.interest ?? interest;
    return (
      <div role="status" className="glass rounded-3xl p-8">
        <h2 className="text-[22px] font-semibold">{i === "loi" ? "Signed. Thank you." : "You're on the list."}</h2>
        <p className="mt-2 text-[15px] text-muted">
          {i === "loi" ? "We'll be in touch." : i === "backtest" ? "A person from our team will reply soon to set up your back-test." : "We'll email you when we open more seats."}
          {state.emailed ? (i === "loi" ? " A copy of your letter is in your inbox." : " A confirmation is in your inbox.") : ""}
        </p>
        <Link href="/" className="mt-5 inline-block text-[14px] font-medium text-[#a99cff]">
          ← Back to the site
        </Link>
      </div>
    );
  }

  return (
    <form action={action} className="glass flex flex-col gap-4 rounded-3xl p-7">
      <div>
        <h2 className="text-[22px] font-semibold">Get early access</h2>
        <p className="mt-1 text-[14px] text-muted">Two minutes. No pricing, no commitment.</p>
      </div>

      <label>
        <span className="label">I&apos;d like to</span>
        <select name="interest" value={interest} onChange={(e) => setInterest(e.target.value as Interest)} className="input h-11">
          {INTERESTS.map(([k, l]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </select>
      </label>

      <div className="grid gap-4 sm:grid-cols-2">
        <label>
          <span className="label">Your full name</span>
          <input name="name" required maxLength={120} autoComplete="name" value={f.name} onChange={on("name")} className="input h-11" />
        </label>
        <label>
          <span className="label">Work email</span>
          <input name="email" type="email" required maxLength={200} autoComplete="email" placeholder="you@brand.com" value={f.email} onChange={on("email")} className="input h-11" />
        </label>
        <label>
          <span className="label">Brand or company</span>
          <input name="company" required maxLength={160} autoComplete="organization" value={f.company} onChange={on("company")} className="input h-11" />
        </label>
        <label>
          <span className="label">Your role{backtest || loi ? "" : " (optional)"}</span>
          <input name="title" required={backtest || loi} maxLength={80} placeholder="Founder, growth lead, agency…" value={f.title} onChange={on("title")} className="input h-11" />
        </label>
        <label>
          <span className="label">Category</span>
          <select name="category" defaultValue="" className="input h-11">
            <option value="">Choose one</option>
            {CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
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
        <label>
          <span className="label">Website or Instagram (optional)</span>
          <input name="website" maxLength={200} placeholder="brand.com" className="input h-11" />
        </label>
        <label>
          <span className="label">Phone (optional)</span>
          <input name="phone" type="tel" maxLength={30} autoComplete="tel" className="input h-11" />
        </label>
        {backtest ? (
          <label className="sm:col-span-2">
            <span className="label">How you&apos;d share past ad data</span>
            <select name="data_access" required defaultValue="meta_read" className="input h-11">
              {DATA_ACCESS.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        {loi ? (
          <label className="sm:col-span-2">
            <span className="label">Registered (legal) company name</span>
            <input name="legal_name" required maxLength={200} placeholder="e.g. Brand Name Private Limited" value={f.legal_name} onChange={on("legal_name")} className="input h-11" />
          </label>
        ) : null}
      </div>

      <label>
        <span className="label">Anything we should know? (optional)</span>
        <textarea name="message" rows={3} maxLength={4000} className="input" />
      </label>

      {loi ? (
        <div>
          <span className="label">Your letter of intent (non-binding; pricing is discussed separately)</span>
          <pre className="max-h-72 overflow-auto whitespace-pre-wrap rounded-2xl border border-line bg-black/30 p-4 font-sans text-[13px] leading-relaxed text-muted">{preview}</pre>
        </div>
      ) : null}

      <div className="flex flex-col gap-3">
        {CONSENTS.filter((c) => c.showOn.includes(interest)).map((c) => (
          <label key={c.key} className="flex items-start gap-3 text-[13.5px] leading-snug text-muted">
            <input type="checkbox" name={`consent_${c.key}`} required={c.required} className="mt-0.5 h-4 w-4 shrink-0 accent-[#a99cff]" />
            <span>
              {c.label}
              {c.key === "privacy" ? (
                <>
                  {" "}
                  <Link href="/privacy" target="_blank" className="underline">
                    Read it
                  </Link>
                </>
              ) : null}
            </span>
          </label>
        ))}
      </div>

      {loi ? (
        <label>
          <span className="label">Type your full name to sign</span>
          <input name="signature_name" required maxLength={120} autoComplete="off" placeholder={f.name || "Your full name"} className="input h-12 font-serif text-[18px] italic" />
        </label>
      ) : null}

      {/* Honeypot, hidden from people */}
      <input name="url_confirm" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />
      {state?.error ? <p className="text-sm text-red-400">{state.error}</p> : null}
      <button disabled={pending} className="btn-primary h-12 rounded-xl text-[15px] font-semibold disabled:opacity-60">
        {pending ? "Sending…" : BUTTON[interest]}
      </button>
    </form>
  );
}
