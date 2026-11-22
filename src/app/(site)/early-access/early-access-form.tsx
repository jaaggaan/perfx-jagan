"use client";
import Link from "next/link";
import { useActionState, useMemo, useState } from "react";
import { submitEarlyAccess, type EarlyAccessState } from "@/app/actions/early-access";
import { CATEGORIES, CONSENTS, DATA_ACCESS, INTERESTS, METRICS, SPEND, WEEKS, loiText, needsData, todayIST, type Interest } from "@/lib/early-access";

export function EarlyAccessForm({ initial, initialLoi }: { initial: Interest; initialLoi: boolean }) {
  const [state, action, pending] = useActionState<EarlyAccessState, FormData>(submitEarlyAccess, null);
  const [interest, setInterest] = useState<Interest>(initial);
  const [loi, setLoi] = useState(initialLoi);
  // Live values for the LOI preview (the server rebuilds the same text from the submitted form).
  const [f, setF] = useState({ name: "", title: "", email: "", company: "", legal_name: "", pilot_weeks: "8", primary_metric: "ROAS", data_access: "meta_read", start_month: "" });
  const on = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF((p) => ({ ...p, [k]: e.target.value }));
  const data = needsData(interest);
  const preview = useMemo(
    () => loiText({ ...f, interest, pilot_weeks: Number(f.pilot_weeks), primary_metric: data ? f.primary_metric : undefined, data_access: data ? f.data_access : undefined, start_month: data ? f.start_month : undefined }, todayIST()),
    [f, interest, data],
  );

  if (state?.ok) {
    const i = state.interest ?? interest;
    return (
      <div role="status" className="glass rounded-3xl p-8">
        <h2 className="text-[22px] font-semibold">{state.signed ? "Signed. Thank you." : "You're on the list."}</h2>
        <p className="mt-2 text-[15px] text-muted">
          {i === "early_access" ? "We'll email you when we open more seats." : `A person from our team will reply soon to plan your ${i === "backtest" ? "back-test" : "pilot"}.`}
          {state.emailed ? (state.signed ? " A copy of your letter is in your inbox." : " A confirmation is in your inbox.") : ""}
        </p>
        <Link href="/" className="mt-5 inline-block text-[14px] font-medium text-[#a99cff]">
          ← Back to the site
        </Link>
      </div>
    );
  }

  const needTitle = data || loi;

  return (
    <form action={action} className="glass flex flex-col gap-4 rounded-3xl p-7">
      <div>
        <h2 className="text-[22px] font-semibold">Get early access</h2>
        <p className="mt-1 text-[14px] text-muted">Two minutes. No pricing, no commitment.</p>
      </div>

      <label>
        <span className="label">What would you like to start with?</span>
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
          <span className="label">Your role{needTitle ? "" : " (optional)"}</span>
          <input name="title" required={needTitle} maxLength={80} placeholder="Founder, growth lead, agency…" value={f.title} onChange={on("title")} className="input h-11" />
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
      </div>

      {data ? (
        <fieldset className="grid gap-4 border-t border-line pt-5 sm:grid-cols-2">
          <legend className="mb-3 text-[13px] font-semibold uppercase tracking-[0.08em] text-faint">{interest === "backtest" ? "Back-test" : "Pilot"}</legend>
          <label>
            <span className="label">How you&apos;d share ad data</span>
            <select name="data_access" required value={f.data_access} onChange={on("data_access")} className="input h-11">
              {DATA_ACCESS.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="label">Main metric</span>
            <select name="primary_metric" value={f.primary_metric} onChange={on("primary_metric")} className="input h-11">
              {METRICS.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </label>
          {interest === "pilot" ? (
            <label>
              <span className="label">Pilot length</span>
              <select name="pilot_weeks" value={f.pilot_weeks} onChange={on("pilot_weeks")} className="input h-11">
                {WEEKS.map((w) => (
                  <option key={w} value={w}>
                    {w} weeks
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <label>
            <span className="label">Preferred start (optional)</span>
            <input name="start_month" type="month" value={f.start_month} onChange={on("start_month")} className="input h-11" />
          </label>
        </fieldset>
      ) : null}

      <label>
        <span className="label">Anything we should know? (optional)</span>
        <textarea name="message" rows={3} maxLength={4000} className="input" />
      </label>

      {/* Optional LOI, same form */}
      <label className="flex items-start gap-3 rounded-2xl border border-line bg-white/[0.03] p-4">
        <input type="checkbox" name="sign_loi" checked={loi} onChange={(e) => setLoi(e.target.checked)} className="mt-1 h-4 w-4 shrink-0 accent-[#a99cff]" />
        <span>
          <span className="text-[15px] font-medium text-fg">Also sign a letter of intent (optional)</span>
          <span className="mt-0.5 block text-[13px] text-muted">A non-binding letter that shows your interest in piloting PerfX. No pricing, no obligation.</span>
        </span>
      </label>

      {loi ? (
        <div className="flex flex-col gap-4">
          <label>
            <span className="label">Registered (legal) company name</span>
            <input name="legal_name" required maxLength={200} placeholder="e.g. Brand Name Private Limited" value={f.legal_name} onChange={on("legal_name")} className="input h-11" />
          </label>
          <div>
            <span className="label">Your letter of intent</span>
            <pre className="max-h-72 overflow-auto whitespace-pre-wrap rounded-2xl border border-line bg-black/30 p-4 font-sans text-[13px] leading-relaxed text-muted">{preview}</pre>
          </div>
        </div>
      ) : null}

      <div className="flex flex-col gap-3">
        {CONSENTS.filter((c) => c.when({ interest, loi })).map((c) => (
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
        {pending ? "Sending…" : loi ? "Sign and join" : "Get early access"}
      </button>
    </form>
  );
}
