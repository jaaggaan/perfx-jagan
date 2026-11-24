"use client";
import { useActionState, useState } from "react";
import { acceptSignup, rejectSignup, removeSignup, type DecisionState } from "@/app/actions/loi-admin";

/** Accept / Reject / Remove buttons for one letter of intent in Admin → Letters of intent. */
export function LoiDecision({ id, status }: { id: string; status: string }) {
  const [acc, accept, accepting] = useActionState<DecisionState, FormData>(acceptSignup, null);
  const [rej, reject, rejecting] = useActionState<DecisionState, FormData>(rejectSignup, null);
  const [rem, remove, removing] = useActionState<DecisionState, FormData>(removeSignup, null);
  const [sure, setSure] = useState(false);
  const busy = accepting || rejecting || removing;
  const msg = rem ?? acc ?? rej;
  const now = acc?.ok ? "accepted" : rej?.ok ? "rejected" : status;

  if (rem?.ok) return <span className="text-xs text-stone-500">Removed</span>;
  return (
    <div className="flex min-w-[150px] flex-col gap-1.5">
      {now === "accepted" ? <span className="text-xs font-medium text-emerald-700">✓ Accepted</span> : null}
      {now === "rejected" ? <span className="text-xs font-medium text-red-600">✗ Rejected</span> : null}
      <div className="flex gap-1.5">
        {now !== "accepted" ? (
          <form action={accept}>
            <input type="hidden" name="id" value={id} />
            <button disabled={busy} className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-60">
              {accepting ? "…" : "Accept"}
            </button>
          </form>
        ) : null}
        {now !== "rejected" && now !== "accepted" ? (
          <form action={reject}>
            <input type="hidden" name="id" value={id} />
            <button disabled={busy} className="rounded-lg border border-red-300 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-60">
              {rejecting ? "…" : "Reject"}
            </button>
          </form>
        ) : null}
      </div>
      {sure ? (
        <form action={remove} className="flex items-center gap-1.5">
          <input type="hidden" name="id" value={id} />
          <button disabled={busy} className="rounded-lg bg-red-600 px-2 py-0.5 text-[11px] font-medium text-white disabled:opacity-60">
            {removing ? "…" : "Yes, remove"}
          </button>
          <button type="button" onClick={() => setSure(false)} className="text-[11px] text-stone-500 underline">
            Cancel
          </button>
        </form>
      ) : (
        <button type="button" onClick={() => setSure(true)} className="self-start text-[11px] text-stone-500 underline hover:text-red-600">
          Remove
        </button>
      )}
      {msg && !msg.ok ? <span className="text-[11px] text-red-600">{msg.message}</span> : null}
      {acc?.ok ? <span className="text-[11px] text-stone-500">{acc.message}</span> : null}
    </div>
  );
}
