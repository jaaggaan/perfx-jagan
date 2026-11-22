"use client";
import Link from "next/link";
import { useActionState, useMemo, useState } from "react";
import { submitEarlyAccess, type EarlyAccessState } from "@/app/actions/early-access";
import { CATEGORIES, CONSENTS, DATA_ACCESS, KINDS, KIND_COPY, METRICS, SPEND, WEEKS, loiText, todayIST, type Kind } from "@/lib/early-access";

export function EarlyAccessForm({ initial }: { initial: Kind }) {
  const [kind, setKind] = useState<Kind>(initial);
  const [state, action, pending] = useActionState<EarlyAccessState, FormData>(submitEarlyAccess, null);
  // Live values for the LOI preview (the server rebuilds the same text from the submitted form).
  const [f, setF] = useState({ name: "", title: "", email: "", company: "", legal_name: "", pilot_weeks: "8", primary_metric: "ROAS", data_access: "meta_read", start_month: "" });
  const on = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF((p) => ({ ...p, [k]: e.target.value }));
  const preview = useMemo(() => loiText({ ...f, pilot_weeks: Number(f.pilot_weeks) }, todayIST()), [f]);

  if (state?.ok) {
    const k = state.kind ?? kind;
    return (
      <div role="status" className="glass rounded-3xl p-8">
        <h2 className="text-[22px] font-semibold">{k === "loi" ? "Signed. Thank you." : k === "pilot" ? "Application received." : "You're on the list."}</h2>
        <p className="mt-2 text-[15px] text-muted">
          {k === "loi"
            ? "We've saved your letter of intent and will reach out to set up the pilot agreement."
            : k === "pilot"
              ? "A person from our team will reply soon to plan your pilot."
              : "We'll email you when we open more seats."}
          {state.emailed ? " A copy is in your inbox." : ""}
        </p>
        <Link href="/" className="mt-5 inline-block text-[14px] font-medium text-[#a99cff]">
          ← Back to the site
        </Link>
      </div>
    );
  }

  const copy = KIND_COPY[kind];
  const full = kind !== "waitlist";

  return (
    <div className="glass rounded-3xl p-7">
      <div role="tablist" aria-label="How do you want to start?" className="mb-6 grid grid-cols-3 gap-1 rounded-2xl border border-line p-1 text-[13px]">
        {KINDS.map((k) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={kind === k}
            onClick={() => setKind(k)}
            className={`rounded-xl px-2 py-2.5 font-medium transition ${kind === k ? "bg-white/10 text-fg" : "text-muted hover:text-fg"}`}
          >
            {KIND_COPY[k].tab}
          </button>
        ))}
      </div>

      <h2 className="text-[22px] font-semibold">{copy.title}</h2>
      <p className="mt-1 text-[14px] text-muted">{copy.blurb}</p>

      <form key={kind} action={action} className="mt-6 flex flex-col gap-4">
        <input type="hidden" name="kind" value={kind} />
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
            <span className="label">Your role{full ? "" : " (optional)"}</span>
            <input name="title" required={full} maxLength={80} placeholder="Founder, growth lead, agency…" value={f.title} onChange={on("title")} className="input h-11" />
          </label>
          {kind === "loi" ? (
            <label className="sm:col-span-2">
              <span className="label">Registered (legal) company name</span>
              <input name="legal_name" required maxLength={200} placeholder="e.g. Brand Name Private Limited" value={f.legal_name} onChange={on("legal_name")} className="input h-11" />
            </label>
          ) : null}
          <label>
            <span className="label">Website or Instagram (optional)</span>
            <input name="website" maxLength={200} placeholder="brand.com" className="input h-11" />
          </label>
          <label>
            <span className="label">Phone (optional)</span>
            <input name="phone" type="tel" maxLength={30} autoComplete="tel" className="input h-11" />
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
        </div>

        {full ? (
          <fieldset className="grid gap-4 border-t border-line pt-5 sm:grid-cols-2">
            <legend className="mb-3 text-[13px] font-semibold uppercase tracking-[0.08em] text-faint">Pilot</legend>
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

        {kind === "loi" ? (
          <div>
            <span className="label">Your letter of intent (non-binding, shows interest only; pricing is discussed separately)</span>
            <pre className="max-h-72 overflow-auto whitespace-pre-wrap rounded-2xl border border-line bg-black/30 p-4 font-sans text-[13px] leading-relaxed text-muted">{preview}</pre>
          </div>
        ) : null}

        <div className="flex flex-col gap-3">
          {CONSENTS.filter((c) => c.showOn.includes(kind)).map((c) => (
            <label key={c.key} className="flex items-start gap-3 text-[13.5px] leading-snug text-muted">
              <input type="checkbox" name={`consent_${c.key}`} required={c.required.includes(kind)} className="mt-0.5 h-4 w-4 shrink-0 accent-[#a99cff]" />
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

        {kind === "loi" ? (
          <label>
            <span className="label">Type your full name to sign</span>
            <input name="signature_name" required maxLength={120} autoComplete="off" placeholder={f.name || "Your full name"} className="input h-12 font-serif text-[18px] italic" />
          </label>
        ) : null}

        {/* Honeypot, hidden from people */}
        <input name="url_confirm" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />
        {state?.error ? <p className="text-sm text-red-400">{state.error}</p> : null}
        <button disabled={pending} className="btn-primary h-12 rounded-xl text-[15px] font-semibold disabled:opacity-60">
          {pending ? "Sending…" : copy.button}
        </button>
      </form>
    </div>
  );
}
