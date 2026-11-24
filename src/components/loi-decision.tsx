"use client";
import { useActionState, useState } from "react";
import { acceptSignup, giveAccessSignup, rejectSignup, removeSignup, type DecisionState } from "@/app/actions/loi-admin";

/** Accept / Reject / Give access / Remove for one letter of intent. Only "Give access" (after a confirm step) creates a login. */
export function LoiDecision({ id, status, email }: { id: string; status: string; email: string }) {
  const [acc, accept, accepting] = useActionState<DecisionState, FormData>(acceptSignup, null);
  const [rej, reject, rejecting] = useActionState<DecisionState, FormData>(rejectSignup, null);
  const [rem, remove, removing] = useActionState<DecisionState, FormData>(removeSignup, null);
  const [gav, giveAccess, giving] = useActionState<DecisionState, FormData>(giveAccessSignup, null);
  const [sure, setSure] = useState(false);
  const [sureAccess, setSureAccess] = useState(false);
  const busy = accepting || rejecting || removing || giving;
  const msg = rem ?? gav ?? acc ?? rej;
  const now = acc?.ok ? "accepted" : rej?.ok ? "rejected" : status;

  if (rem?.ok) return <span className="text-xs text-stone-500">Removed</span>;
  return (
    <div className="flex min-w-[150px] flex-col gap-1.5">
      {now === "accepted" ? <span className="text-xs font-semibold" style={{ color: "#4ade80" }}>✓ Accepted</span> : null}
      {now === "rejected" ? <span className="text-xs font-semibold" style={{ color: "#f87171" }}>✗ Rejected</span> : null}
      <div className="flex gap-1.5">
        {now !== "accepted" ? (
          <form action={accept}>
            <input type="hidden" name="id" value={id} />
            <button
              disabled={busy}
              style={{ background: "#16a34a", color: "#ffffff", border: "1px solid #16a34a" }}
              className="rounded-lg px-2.5 py-1 text-xs font-semibold hover:opacity-90 disabled:opacity-60"
            >
              {accepting ? "…" : "Accept"}
            </button>
          </form>
        ) : null}
        {now !== "rejected" && now !== "accepted" ? (
          <form action={reject}>
            <input type="hidden" name="id" value={id} />
            <button
              disabled={busy}
              style={{ background: "transparent", color: "#f87171", border: "1px solid #f87171" }}
              className="rounded-lg px-2.5 py-1 text-xs font-semibold hover:opacity-90 disabled:opacity-60"
            >
              {rejecting ? "…" : "Reject"}
            </button>
          </form>
        ) : null}
      </div>
      {gav?.ok ? (
        <span className="text-[11px] font-semibold" style={{ color: "#a5b4fc" }}>🔑 {gav.message}</span>
      ) : sureAccess ? (
        <form action={giveAccess} className="flex flex-col gap-1">
          <span className="text-[11px]" style={{ color: "#fbbf24" }}>Give {email} a PerfX login now?</span>
          <div className="flex items-center gap-1.5">
            <input type="hidden" name="id" value={id} />
            <button disabled={busy} style={{ background: "#6366f1", color: "#ffffff" }} className="rounded-lg px-2 py-0.5 text-[11px] font-semibold disabled:opacity-60">
              {giving ? "…" : "Yes, give access"}
            </button>
            <button type="button" onClick={() => setSureAccess(false)} className="text-[11px] underline" style={{ color: "#a8a29e" }}>
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <button
          type="button"
          disabled={busy}
          onClick={() => setSureAccess(true)}
          style={{ background: "transparent", color: "#a5b4fc", border: "1px solid #6366f1" }}
          className="self-start rounded-lg px-2.5 py-1 text-xs font-semibold hover:opacity-90 disabled:opacity-60"
        >
          Give access
        </button>
      )}
      {sure ? (
        <form action={remove} className="flex items-center gap-1.5">
          <input type="hidden" name="id" value={id} />
          <button disabled={busy} style={{ background: "#dc2626", color: "#ffffff" }} className="rounded-lg px-2 py-0.5 text-[11px] font-semibold disabled:opacity-60">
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
