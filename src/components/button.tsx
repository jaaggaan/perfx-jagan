"use client";
import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";

import { buttonStyles } from "@/components/button-styles";

/** Form button that locks while its server action runs, so a slow save can't be sent twice. */
export function Button({
  children,
  variant = "primary",
  type = "submit",
  name,
  value,
  disabled,
  formAction,
}: {
  children: ReactNode;
  variant?: keyof typeof buttonStyles;
  type?: "submit" | "button";
  name?: string;
  value?: string;
  disabled?: boolean;
  formAction?: (formData: FormData) => void | Promise<void>;
}) {
  const { pending } = useFormStatus();
  const busy = pending && type === "submit";
  return (
    <button
      type={type}
      name={name}
      value={value}
      disabled={disabled || busy}
      aria-busy={busy}
      formAction={formAction}
      className={`inline-flex h-10 items-center gap-2 rounded-lg px-4 text-sm transition-colors duration-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 disabled:opacity-50 ${buttonStyles[variant]}`}
    >
      {busy ? <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden="true" /> : null}
      {children}
    </button>
  );
}

/** Plain submit button for custom-styled forms: same double-submit lock. */
export function PendingButton({ children, className, disabled }: { children: ReactNode; className: string; disabled?: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button disabled={disabled || pending} aria-busy={pending} className={className}>
      {pending ? <span className="mr-2 inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent align-[-2px]" aria-hidden="true" /> : null}
      {children}
    </button>
  );
}
