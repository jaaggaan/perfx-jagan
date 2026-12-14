"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

const I = {
  home: <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" />,
  discovery: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="m15.5 8.5-2 5-5 2 2-5z" />
    </>
  ),
  simulations: (
    <>
      <circle cx="12" cy="12" r="2" />
      <ellipse cx="12" cy="12" rx="9.5" ry="4" />
      <ellipse cx="12" cy="12" rx="9.5" ry="4" transform="rotate(60 12 12)" />
      <ellipse cx="12" cy="12" rx="9.5" ry="4" transform="rotate(120 12 12)" />
    </>
  ),
  creative: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2.5" />
      <circle cx="9" cy="10" r="2" />
      <path d="m21 16-5-5-9 9" />
    </>
  ),
  deploy: (
    <>
      <path d="M21 3 10 14" />
      <path d="M21 3 14.5 21l-4.5-7-7-4.5z" />
    </>
  ),
  reports: (
    <>
      <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
    </>
  ),
  ledger: (
    <>
      <path d="M4 4h12a4 4 0 0 1 4 4v12H8a4 4 0 0 1-4-4z" />
      <path d="m9 12 2 2 4-4" />
    </>
  ),
  brand: (
    <>
      <path d="M12 3 3 9.5 12 21l9-11.5z" />
      <path d="M3 9.5h18" />
    </>
  ),
  settings: (
    <>
      <path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12" />
      <circle cx="16" cy="6" r="2" />
      <circle cx="10" cy="12" r="2" />
      <circle cx="18" cy="18" r="2" />
    </>
  ),
  admin: <path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z" />,
} satisfies Record<string, ReactNode>;

type IconKey = keyof typeof I;

const PRIMARY: { href: string; label: string; icon: IconKey }[] = [{ href: "/home", label: "Home", icon: "home" }];

const SIMULATIONS_GROUP: { href: string; label: string; icon: IconKey }[] = [
  { href: "/simulations", label: "All simulations", icon: "simulations" },
  { href: "/discovery", label: "Discovery", icon: "discovery" },
  { href: "/creative", label: "Ad Creative", icon: "creative" },
  { href: "/deploy", label: "Deploy", icon: "deploy" },
];

const WORKSPACE_GROUP: { href: string; label: string; icon: IconKey }[] = [
  { href: "/reports", label: "Reports", icon: "reports" },
  { href: "/ledger", label: "Ledger", icon: "ledger" },
  { href: "/brand", label: "Brand", icon: "brand" },
];

function Icon({ k }: { k: IconKey }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true" className="shrink-0">
      {I[k]}
    </svg>
  );
}

function NavLink({ href, label, icon, path, tag }: { href: string; label: string; icon: IconKey; path: string; tag?: string }) {
  const active = path === href || path.startsWith(href + "/");
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`flex h-9 items-center gap-2.5 rounded-lg px-3 text-sm transition-colors duration-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 ${
        active ? "bg-indigo-100 font-semibold text-indigo-900" : "font-medium text-muted hover:bg-stone-200 hover:text-fg"
      }`}
    >
      <Icon k={icon} />
      <span>{label}</span>
      {tag ? <span className="ml-auto rounded-full bg-stone-300 px-2 py-0.5 text-xs font-semibold text-muted">{tag}</span> : null}
    </Link>
  );
}

function SectionLabel({ children }: { children: ReactNode }) {
  return <div className="mb-1 mt-3 px-3 text-[11px] font-semibold uppercase tracking-wide text-faint first:mt-0">{children}</div>;
}

/** One client row in the "Clients" section — a one-field form, same switch as the old brand dropdown, just listed instead of boxed. */
function ClientRow({ value, label, active, action }: { value: string; label: string; active: boolean; action: (formData: FormData) => void | Promise<void> }) {
  return (
    <form action={action}>
      <input type="hidden" name="brand" value={value} />
      <button
        type="submit"
        className={`flex h-9 w-full items-center gap-2.5 rounded-lg px-3 text-left text-sm transition-colors duration-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 ${
          active ? "bg-indigo-100 font-semibold text-indigo-900" : "font-medium text-muted hover:bg-stone-200 hover:text-fg"
        }`}
      >
        <span className="truncate">{label}</span>
      </button>
    </form>
  );
}

export function SideNav({
  isAdmin,
  brands,
  current,
  isBrandSpace,
  recents,
  switchBrandAction,
}: {
  isAdmin: boolean;
  /** `${workspaceId}:${brandId}` values, matching switchBrand's expected form field — omit for single-brand workspaces. */
  brands?: { value: string; name: string }[];
  /** The current `${workspaceId}:${brandId}` value, same shape as BrandSelect's `current`. */
  current?: string;
  isBrandSpace: boolean;
  recents: { id: string; name: string; status: string }[];
  switchBrandAction: (formData: FormData) => void | Promise<void>;
}) {
  const path = usePathname();
  return (
    <div className="flex flex-1 flex-col gap-1">
      {PRIMARY.map((t) => (
        <NavLink key={t.href} {...t} path={path} />
      ))}
      <SectionLabel>Simulations</SectionLabel>
      {SIMULATIONS_GROUP.map((t) => (
        <NavLink key={t.href} {...t} path={path} />
      ))}
      {!isBrandSpace && brands?.length ? (
        <>
          <SectionLabel>Clients</SectionLabel>
          {brands.map((b) => (
            <ClientRow key={b.value} value={b.value} label={b.name} active={b.value === current} action={switchBrandAction} />
          ))}
        </>
      ) : null}
      {recents.length ? (
        <>
          <SectionLabel>Recents</SectionLabel>
          {recents.map((s) => (
            <NavLink key={s.id} href={`/simulations/${s.id}`} label={s.name} icon="simulations" path={path} />
          ))}
          <Link href="/simulations" className="px-3 py-1 text-xs font-medium text-indigo-600 hover:underline">
            View all
          </Link>
        </>
      ) : null}
      <SectionLabel>Workspace</SectionLabel>
      {WORKSPACE_GROUP.map((t) => (
        <NavLink key={t.href} {...t} path={path} />
      ))}
      <div className="mt-auto flex flex-col gap-1 border-t border-line-strong pt-2">
        <NavLink href="/settings" label="Settings" icon="settings" path={path} />
        {isAdmin ? <NavLink href="/admin" label="Admin console" icon="admin" path={path} tag="team" /> : null}
      </div>
    </div>
  );
}

const TITLES: [string, string][] = [
  ["/simulations/new", "New simulation"],
  ["/simulations", "Simulations"],
  ["/creative/studio", "Studio"],
  ["/creative", "Ad Creative"],
  ["/discovery", "Discovery"],
  ["/deploy", "Deploy"],
  ["/reports", "Reports"],
  ["/ledger", "Ledger"],
  ["/brand", "Brand"],
  ["/settings", "Settings"],
  ["/admin", "Admin console"],
  ["/home", "Home"],
];

export function TopBar({ canRun }: { canRun: boolean }) {
  const path = usePathname();
  const title = TITLES.find(([p]) => path === p || path.startsWith(p + "/"))?.[1] ?? "PerfX";
  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-4 border-b border-line-strong bg-white px-6 print:hidden">
      <span className="font-display text-lg font-semibold text-fg">{title}</span>
      {canRun && path !== "/simulations/new" ? (
        <Link href="/simulations/new" className="btn-primary ml-auto inline-flex h-9 items-center gap-1.5 rounded-lg px-4 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2">
          <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
            <path d="M12 5v14M5 12h14" />
          </svg>
          New simulation
        </Link>
      ) : null}
    </header>
  );
}

export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden="true">
      <defs>
        <linearGradient id="pxg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#9C8CFF" />
          <stop offset="1" stopColor="#3DDCFF" />
        </linearGradient>
      </defs>
      <rect width="28" height="28" rx="8" fill="url(#pxg)" />
      <path d="M9 9l10 10M19 9L9 19" stroke="#0A0820" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

export function BrandSelect({
  options,
  current,
  action,
}: {
  options: { value: string; label: string }[];
  current: string;
  action: (formData: FormData) => void | Promise<void>;
}) {
  return (
    <form action={action}>
      <label className="sr-only" htmlFor="brand-select">
        Brand
      </label>
      {/* key: remount whenever the server-selected brand changes, so the box never shows a stale brand
          (switch in another tab, back button, a brand just created). autoComplete off stops the browser restoring an old choice. */}
      <select
        key={current}
        id="brand-select"
        name="brand"
        autoComplete="off"
        defaultValue={current}
        onChange={(e) => e.currentTarget.form?.requestSubmit()}
        className="input h-9 font-medium"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </form>
  );
}
