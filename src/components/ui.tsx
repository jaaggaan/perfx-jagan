import Link from "next/link";
import { PersonaSwarm } from "@/components/persona-swarm";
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
  secondary: "border border-line-strong bg-stone-50 text-stone-900 hover:bg-stone-100",
  danger: "border border-red-200 bg-transparent text-red-600 hover:bg-red-50",
  ghost: "text-stone-600 hover:bg-stone-100 hover:text-stone-900",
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
  gray: "bg-stone-200 text-stone-600",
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
    <div className="rounded-2xl border border-dashed border-line-strong bg-stone-50 px-6 py-12 text-center">
      <div className="relative mx-auto mb-5 h-40 w-40" aria-hidden="true">
        <div className="absolute inset-0 rounded-full bg-[radial-gradient(circle,rgba(139,123,255,0.14),transparent_70%)]" />
        <PersonaSwarm ambient size={140} className="absolute inset-0" />
      </div>
      <p className="font-medium text-stone-900">{title}</p>
      {children ? <div className="mx-auto mt-1.5 max-w-md text-sm text-stone-500">{children}</div> : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="glass lift rounded-2xl p-5">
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

/** Segmented tabs driven by links (?tab=…), so every tab has its own URL. */
export function Tabs({ tabs, active }: { tabs: { key: string; label: string; href: string; count?: number }[]; active: string }) {
  return (
    <nav aria-label="Sections" className="inline-flex flex-wrap gap-1 rounded-xl border border-line bg-stone-50 p-1">
      {tabs.map((t) => (
        <Link
          key={t.key}
          href={t.href}
          aria-current={t.key === active ? "page" : undefined}
          className={`inline-flex h-9 items-center gap-2 rounded-lg px-3.5 text-[13px] font-medium transition ${t.key === active ? "bg-white text-fg shadow-sm ring-1 ring-line" : "text-muted hover:text-fg"}`}
        >
          {t.label}
          {t.count !== undefined ? <span className="font-mono text-[11px] text-faint">{t.count}</span> : null}
        </Link>
      ))}
    </nav>
  );
}

/** Horizontal bars for ranked values (e.g. CTR by hook). `max` sets the 100% width. */
export function BarList({ rows, max, format }: { rows: { label: ReactNode; value: number; note?: ReactNode }[]; max?: number; format?: (v: number) => string }) {
  const top = max ?? Math.max(0.0001, ...rows.map((r) => r.value));
  return (
    <ul className="flex flex-col gap-3">
      {rows.map((r, i) => (
        <li key={i} className="flex flex-col gap-1.5">
          <div className="flex items-baseline gap-2 text-[13px]">
            <span className="min-w-0 truncate">{r.label}</span>
            {r.note ? <span className="text-xs text-faint">{r.note}</span> : null}
            <span className="ml-auto font-mono">{format ? format(r.value) : r.value}</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-stone-200">
            <div className={`h-full rounded-full ${i === 0 ? "bg-gradient-to-r from-violet to-lime" : "bg-gradient-to-r from-cyan to-violet"}`} style={{ width: `${Math.max(3, (r.value / top) * 100)}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
