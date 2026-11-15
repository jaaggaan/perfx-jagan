"use client";
import { useActionState } from "react";
import { grantAccess, type AccessState } from "@/app/actions/access";

/** Admin form to let one person into PerfX. Pre-filled when used from a website request. */
export function GrantAccessForm({ email = "", name = "", company = "", contactId = "", compact = false }: { email?: string; name?: string; company?: string; contactId?: string; compact?: boolean }) {
  const [state, action, pending] = useActionState<AccessState, FormData>(grantAccess, null);
  if (compact)
    return (
      <form action={action} className="flex flex-col gap-1">
        <input type="hidden" name="email" value={email} />
        <input type="hidden" name="name" value={name} />
        <input type="hidden" name="company" value={company} />
        <input type="hidden" name="contact_id" value={contactId} />
        <button disabled={pending || state?.ok} className="rounded-lg border border-line-strong px-2.5 py-1 text-xs font-medium hover:bg-stone-100 disabled:opacity-60">
          {state?.ok ? "Access given" : pending ? "Giving…" : "Give access"}
        </button>
        {state && !state.ok ? <span className="text-xs text-red-600">{state.message}</span> : null}
      </form>
    );
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-[1.4fr_1fr_1fr_auto] sm:items-end">
      <label>
        <span className="label">Work email</span>
        <input name="email" type="email" required defaultValue={email} className="input" placeholder="name@brand.com" />
      </label>
      <label>
        <span className="label">Name (optional)</span>
        <input name="name" defaultValue={name} className="input" />
      </label>
      <label>
        <span className="label">Company (optional)</span>
        <input name="company" defaultValue={company} className="input" />
      </label>
      <button disabled={pending} className="btn-primary h-10 rounded-xl px-4 text-sm font-semibold disabled:opacity-60">
        {pending ? "Giving…" : "Give access"}
      </button>
      {state ? <p className={`text-sm sm:col-span-4 ${state.ok ? "text-emerald-700" : "text-red-600"}`}>{state.message}</p> : null}
    </form>
  );
}
