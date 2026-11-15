"use client";
import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";

/** Submit button that shows a working state while the server action runs. */
export function SubmitButton({ children, pending, variant = "primary" }: { children: ReactNode; pending: ReactNode; variant?: "primary" | "secondary" }) {
  const { pending: busy } = useFormStatus();
  return (
    <button
      disabled={busy}
      aria-busy={busy}
      className={`inline-flex h-10 items-center gap-2 rounded-xl px-4 text-sm font-semibold transition disabled:opacity-70 ${variant === "primary" ? "btn-primary" : "border border-line-strong hover:bg-stone-100"}`}
    >
      {busy ? <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden="true" /> : null}
      {busy ? pending : children}
    </button>
  );
}
