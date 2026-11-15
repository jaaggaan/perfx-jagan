"use client";
import Link from "next/link";
import { useActionState } from "react";
import { submitContact, type ContactState } from "@/app/actions/contact";

const SPEND = ["Under ₹1 lakh / month", "₹1–5 lakh / month", "₹5–20 lakh / month", "₹20 lakh+ / month", "Not running ads yet"];

/** /signup: PerfX is invite-only, so this asks for access instead of creating an account. */
export function RequestAccess() {
  const [state, action, pending] = useActionState<ContactState, FormData>(submitContact, null);

  if (state?.ok)
    return (
      <div className="flex flex-col gap-4" role="status">
        <h2 className="text-[28px] font-semibold tracking-[-0.02em]">Request received</h2>
        <p className="text-[15px] text-stone-500">Thanks. We&apos;ll review it and email you when your access is ready. Then you just log in with your work email.</p>
        <Link href="/" className="text-[14px] font-medium text-violet-ink">
          ← Back to the site
        </Link>
      </div>
    );

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h2 className="text-[28px] font-semibold tracking-[-0.02em]">Request access</h2>
        <p className="mt-2 text-[15px] text-stone-500">PerfX is invite-only while we work closely with each brand. Tell us who you are and we&apos;ll set you up.</p>
      </div>
      <form action={action} className="flex flex-col gap-3">
        <input type="hidden" name="topic" value="access" />
        <label className="text-[13px] text-stone-600" htmlFor="ra-name">
          Your name
        </label>
        <input id="ra-name" name="name" required maxLength={120} autoComplete="name" className="input h-12 text-[15px]" />
        <label className="text-[13px] text-stone-600" htmlFor="ra-email">
          Work email
        </label>
        <input id="ra-email" name="email" type="email" required maxLength={200} autoComplete="email" placeholder="you@brand.com" className="input h-12 text-[15px]" />
        <label className="text-[13px] text-stone-600" htmlFor="ra-company">
          Company or brand
        </label>
        <input id="ra-company" name="company" required maxLength={160} autoComplete="organization" className="input h-12 text-[15px]" />
        <label className="text-[13px] text-stone-600" htmlFor="ra-spend">
          Monthly Meta ad spend
        </label>
        <select id="ra-spend" name="ad_spend" defaultValue="" className="input h-12 text-[15px]">
          <option value="">Choose one</option>
          {SPEND.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <input name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />
        {state?.error ? <p className="text-sm text-red-600">{state.error}</p> : null}
        <button disabled={pending} className="btn-primary h-12 rounded-xl text-[15px] font-semibold disabled:opacity-50">
          {pending ? "Sending…" : "Request access"}
        </button>
      </form>
      <p className="text-[14px] text-stone-500">
        Already have access?{" "}
        <Link href="/login" className="font-medium text-violet-ink">
          Log in
        </Link>
      </p>
    </div>
  );
}
