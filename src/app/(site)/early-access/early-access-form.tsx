"use client";
import Link from "next/link";
import { useActionState, useMemo, useState, useTransition } from "react";
import { sendEarlyAccessCode, submitEarlyAccess, type EarlyAccessState } from "@/app/actions/early-access";
import { managesMany, AGENCY_ACCOUNTS, CATEGORIES, CONSENTS, DATA_ACCESS, PER_ACCOUNT_SPEND, SIGNUP_AS, SPEND, loiText, todayIST, type SignupAs } from "@/lib/early-access";

export function EarlyAccessForm({ initialBacktest }: { initialBacktest: boolean }) {
  const [state, action, pending] = useActionState<EarlyAccessState, FormData>(submitEarlyAccess, null);
  const [backtest, setBacktest] = useState(initialBacktest);
  // Live values for the letter preview (the server rebuilds the same text from the submitted form).
  const [f, setF] = useState({ name: "", title: "", email: "", company: "", legal_name: "" });
  const on = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF((p) => ({ ...p, [k]: e.target.value }));
  // Email check inside the form: "Send code" emails a 6-digit code; they type it before submitting.
  const [codeMsg, setCodeMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [sentTo, setSentTo] = useState("");
  const [sending, startSending] = useTransition();
  const sendCode = () =>
    startSending(async () => {
      const r = await sendEarlyAccessCode(f.email);
      setCodeMsg(r.ok ? { ok: true, text: `Code sent to ${f.email.trim()}. Check your inbox (and spam).` } : { ok: false, text: r.error ?? "Couldn't send a code." });
      if (r.ok) setSentTo(f.email.trim().toLowerCase());
    });
  const [as, setAs] = useState<SignupAs>("brand");
  const [accounts, setAccounts] = useState("");
  const agency = managesMany(as); // agency or freelancer
  const freelancer = as === "freelancer";
  const preview = useMemo(() => loiText({ ...f, backtest, as, accounts }, todayIST()), [f, backtest, as, accounts]);

  if (state?.ok)
    return (
      <div role="status" className="glass rounded-3xl p-8">
        <h2 className="text-[22px] font-semibold">You&apos;re in. Thank you.</h2>
        <p className="mt-2 text-[15px] text-muted">
          Your email is confirmed and your letter of intent is signed. {backtest ? "We'll reply soon to set up the back-test on your previous ads." : "We'll be in touch."}
          {state.emailed ? " A copy of your letter is in your inbox." : ""}
        </p>
        <Link href="/" className="mt-5 inline-block text-[14px] font-medium text-[#014ae5]">
          ← Back to the site
        </Link>
      </div>
    );

  return (
    <form action={action} className="glass flex flex-col gap-4 rounded-3xl p-7">
      <div>
        <h2 className="text-[22px] font-semibold">Early access / letter of intent</h2>
        <p className="mt-1 text-[14px] text-muted">Sign up for early access with a short, non-binding letter of intent. No pricing, no commitment.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="sm:col-span-2">
          <span className="label">I&apos;m signing up as</span>
          <select name="signup_as" required value={as} onChange={(e) => setAs(e.target.value as SignupAs)} className="input h-11">
            {SIGNUP_AS.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="label">Your full name</span>
          <input name="name" required maxLength={120} autoComplete="name" value={f.name} onChange={on("name")} className="input h-11" />
        </label>
        <div>
          <span className="label">Work email</span>
          <div className="flex gap-2">
            <input name="email" type="email" required maxLength={200} autoComplete="email" placeholder="you@brand.com" value={f.email} onChange={on("email")} className="input h-11" aria-label="Work email" />
            <button type="button" onClick={sendCode} disabled={sending || !f.email.includes("@")} className="h-11 shrink-0 rounded-xl border border-[#014ae5]/60 px-3 text-[13px] font-medium text-[#0039b5] hover:bg-[#014ae5]/10 disabled:opacity-50">
              {sending ? "Sending…" : sentTo ? "Resend" : "Send code"}
            </button>
          </div>
        </div>
        <label>
          <span className="label">{freelancer ? "Your business name (or your own name)" : agency ? "Agency name" : "Brand name"}</span>
          <input name="company" required maxLength={160} autoComplete="organization" value={f.company} onChange={on("company")} className="input h-11" />
        </label>
        <label>
          <span className="label">Your role</span>
          <input name="title" required maxLength={80} placeholder="Founder, growth lead, agency…" value={f.title} onChange={on("title")} className="input h-11" />
        </label>
        <label className="sm:col-span-2">
          <span className="label">6-digit code (press Send code next to your email)</span>
          <input name="code" required inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="one-time-code" placeholder="123456" className="input h-11 tracking-[0.3em] placeholder:tracking-normal" />
          {codeMsg ? <span className={`mt-1 block text-[12.5px] ${codeMsg.ok ? "text-[#006b5f]" : "text-red-600"}`}>{codeMsg.text}</span> : null}
          {sentTo && f.email.trim().toLowerCase() !== sentTo ? <span className="mt-1 block text-[12.5px] text-amber-300">You changed your email. Press Send code again.</span> : null}
        </label>
        <label className="sm:col-span-2">
          <span className="label">{freelancer ? "Registered company name (optional; leave blank if you work under your own name)" : "Registered (legal) company name"}</span>
          <input name="legal_name" required={!freelancer} maxLength={200} placeholder={freelancer ? "Leave blank to use your own name" : agency ? "e.g. Agency Name Private Limited" : "e.g. Brand Name Private Limited"} value={f.legal_name} onChange={on("legal_name")} className="input h-11" />
        </label>
        <label>
          <span className="label">{agency ? "Main category you serve" : "Category"}</span>
          <select name="category" required defaultValue="" className="input h-11">
            <option value="" disabled>Choose one</option>
            {CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        {agency ? (
          <>
            <label>
              <span className="label">Brands / ad accounts you manage</span>
              <select name="agency_accounts" required value={accounts} onChange={(e) => setAccounts(e.target.value)} className="input h-11">
                <option value="" disabled>Choose one</option>
                {AGENCY_ACCOUNTS.map((a) => (
                  <option key={a}>{a}</option>
                ))}
              </select>
            </label>
            <label>
              <span className="label">Average monthly ad spend per account</span>
              <select name="agency_avg_spend" required defaultValue="" className="input h-11">
                <option value="" disabled>Choose one</option>
                {PER_ACCOUNT_SPEND.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
          </>
        ) : (
          <label>
            <span className="label">Monthly Meta ad spend</span>
            <select name="ad_spend" required defaultValue="" className="input h-11">
              <option value="" disabled>Choose one</option>
              {SPEND.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
        )}
        <label>
          <span className="label">Website or Instagram</span>
          <input name="website" required maxLength={200} placeholder="brand.com" className="input h-11" />
        </label>
        <label>
          <span className="label">Phone</span>
          <input name="phone" type="tel" required maxLength={30} placeholder="+91 98xxx xxxxx" autoComplete="tel" className="input h-11" />
        </label>
        <label>
          <span className="label">{agency ? "Also run a back-test on previous ads you ran?" : "Also run a back-test on our previous ads?"}</span>
          <select name="backtest" value={backtest ? "yes" : "no"} onChange={(e) => setBacktest(e.target.value === "yes")} className="input h-11">
            <option value="no">No, just early access</option>
            <option value="yes">Yes, back-test our previous ads</option>
          </select>
        </label>
        {backtest ? (
          <label>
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
      </div>

      <label>
        <span className="label">Anything we should know? (optional)</span>
        <textarea name="message" rows={3} maxLength={4000} className="input" />
      </label>

      <div>
        <span className="label">Your letter of intent (non-binding; pricing is discussed separately)</span>
        <pre className="max-h-60 overflow-auto whitespace-pre-wrap rounded-2xl border border-line bg-stone-100 p-4 font-sans text-[13px] leading-relaxed text-muted">{preview}</pre>
      </div>

      <div className="flex flex-col gap-3">
        {CONSENTS.filter((c) => !c.backtestOnly || backtest).map((c) => (
          <label key={c.key} className="flex items-start gap-3 text-[13.5px] leading-snug text-muted">
            <input type="checkbox" name={`consent_${c.key}`} required={c.required} className="mt-0.5 h-4 w-4 shrink-0 accent-[#014ae5]" />
            <span>
              {c.key === "authorised"
                ? freelancer
                  ? "I am signing in my own capacity, and will share a brand's ad data only with that brand's permission."
                  : agency
                    ? "I am authorised to act for this agency on this form, and will share a client's ad data only with that client's permission."
                    : c.label
                : c.label}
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

      <label>
        <span className="label">Type your full name to sign</span>
        <input name="signature_name" required maxLength={120} autoComplete="off" placeholder={f.name || "Your full name"} className="input h-12 font-serif text-[18px] italic" />
      </label>

      {/* Honeypot, hidden from people */}
      <input name="url_confirm" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />
      {state?.error ? <p className="text-sm text-red-600">{state.error}</p> : null}
      <button disabled={pending} className="btn-primary h-12 rounded-xl text-[15px] font-semibold disabled:opacity-60">
        {pending ? "Sending…" : "Sign up for early access"}
      </button>
    </form>
  );
}
