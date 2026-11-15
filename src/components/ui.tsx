import Link from "next/link";
import type { ReactNode } from "react";

export function PageHeader({ title, subtitle, actions, eyebrow }: { title: string; subtitle?: ReactNode; actions?: ReactNode; eyebrow?: ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {eyebrow ? <div className="eyebrow mb-2">{eyebrow}</div> : null}
        <h1 className="text-3xl font-semibold tracking-[-0.03em] text-stone-900">{title}</h1>
        {subtitle ? <div className="mt-2 text-[15px] text-stone-500">{subtitle}</div> : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </div>
  );
}

export function Card({ title, children, actions, className = "" }: { title?: ReactNode; children: ReactNode; actions?: ReactNode; className?: string }) {
  return (
    <section className={`glass rounded-2xl ${className}`}>
      {title ? (
        <div className="flex items-center justify-between gap-3 px-5 pt-5">
          <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-stone-900">{title}</h2>
          {actions}
        </div>
      ) : null}
      <div className="p-5">{children}</div>
    </section>
  );
}

const buttonStyles = {
  primary: "btn-primary font-semibold",
  secondary: "border border-white/12 bg-white/[0.04] text-stone-900 hover:bg-white/[0.08]",
  danger: "border border-red-200 bg-transparent text-red-600 hover:bg-red-50",
  ghost: "text-stone-600 hover:bg-white/[0.06] hover:text-stone-900",
};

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
  return (
    <button
      type={type}
      name={name}
      value={value}
      disabled={disabled}
      formAction={formAction}
      className={`inline-flex h-10 items-center gap-2 rounded-xl px-4 text-sm transition disabled:opacity-50 ${buttonStyles[variant]}`}
    >
      {children}
    </button>
  );
}

export function LinkButton({ href, children, variant = "primary" }: { href: string; children: ReactNode; variant?: keyof typeof buttonStyles }) {
  return (
    <Link href={href} className={`inline-flex h-10 items-center gap-2 rounded-xl px-4 text-sm transition ${buttonStyles[variant]}`}>
      {children}
    </Link>
  );
}

const badgeStyles = {
  gray: "bg-white/[0.06] text-stone-600",
  green: "bg-emerald-50 text-emerald-700",
  amber: "bg-amber-50 text-amber-700",
  red: "bg-red-50 text-red-600",
  indigo: "bg-indigo-50 text-indigo-700",
};

export function Badge({ children, tone = "gray" }: { children: ReactNode; tone?: keyof typeof badgeStyles }) {
  return <span className={`inline-flex h-[22px] items-center rounded-full px-2.5 text-xs font-medium ${badgeStyles[tone]}`}>{children}</span>;
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
      {hint ? <span className="mt-1.5 block text-xs text-stone-400">{hint}</span> : null}
    </label>
  );
}

export function DemoBanner({ children }: { children?: ReactNode }) {
  return (
    <div className="mb-4 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
      <strong>Test audience.</strong>{" "}
      {children ?? "These results come from a test audience that is not yet calibrated to real ad results. Use them to explore, not to decide spend."}
    </div>
  );
}

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-white/15 bg-white/[0.02] px-6 py-12 text-center">
      <p className="font-medium text-stone-900">{title}</p>
      {children ? <div className="mx-auto mt-1.5 max-w-md text-sm text-stone-500">{children}</div> : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="glass rounded-2xl p-5">
      <div className="eyebrow">{label}</div>
      <div className="mt-2 text-3xl font-semibold tracking-[-0.02em] tabular-nums text-stone-900">{value}</div>
      {hint ? <div className="mt-1.5 text-xs text-stone-400">{hint}</div> : null}
    </div>
  );
}

export function pct(x: number | null | undefined, digits = 1) {
  if (x === null || x === undefined || Number.isNaN(Number(x))) return "–";
  return `${(Number(x) * 100).toFixed(digits)}%`;
}

export function inr(x: number | null | undefined, digits = 0) {
  if (x === null || x === undefined) return "–";
  return `₹${Number(x).toLocaleString("en-IN", { maximumFractionDigits: digits, minimumFractionDigits: digits })}`;
}

export function date(x: string | null | undefined) {
  if (!x) return "–";
  return new Date(x).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}
