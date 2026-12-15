import Link from "next/link";
import { redirect } from "next/navigation";
import { Atom, BarChart3, CheckSquare, ChevronDown, Compass, Gem, Home, Image as ImageIcon, LogOut, Plus, Send, SlidersHorizontal } from "lucide-react";
import { getContext } from "@/lib/context";
import { can } from "@/lib/permissions";
import { ROLES } from "@/lib/config";
import RingsBg from "@/components/perfx/RingsBg";

// PerfX dashboard shell, as in the demo: dark sidebar, top bar and rings background. Used by the home page.
const PURPLE = "linear-gradient(180deg, #b7acff, #8f80f0)";

const NAV = [
  { label: "Home", href: "/home", icon: Home, active: true },
  { label: "Discovery", href: "/discovery", icon: Compass },
  { label: "Simulations", href: "/simulations", icon: Atom },
  { label: "Ad Creative", href: "/creative", icon: ImageIcon },
  { label: "Deploy", href: "/deploy", icon: Send },
  { label: "Reports", href: "/reports", icon: BarChart3 },
  { label: "Ledger", href: "/ledger", icon: CheckSquare },
  { label: "Brand", href: "/brand", icon: Gem },
];

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const ctx = await getContext();
  if (!ctx.workspace) redirect("/welcome");
  const canRun = can(ctx, "run_simulations");
  const initial = (ctx.email[0] ?? "?").toUpperCase();

  return (
    <main className="dash-root relative flex min-h-screen w-full bg-black text-white" style={{ fontFamily: '"Space Mono", monospace' }}>
      <style>{`
        .dash-root button, .dash-root a { transition: transform 0.2s ease, background-color 0.2s ease, color 0.2s ease; }
        .dash-root button:hover, .dash-root a:hover { transform: scale(1.02); }
      `}</style>

      <RingsBg />

      {/* Sidebar */}
      <aside className="relative z-10 flex w-[260px] shrink-0 flex-col border-r border-white/10 bg-[#0a0a0e]/30 p-5 backdrop-blur-sm">
        <Link href="/home" aria-label="PerfX home" className="self-start">
          <img src="/brand/perfx-logo-transparent-white.svg" alt="PerfX" className="h-9 w-auto" />
        </Link>
        <p className="mt-8 truncate text-[11px] uppercase tracking-[0.18em] text-white/50">{ctx.workspace.name}</p>
        <div className="mt-2 flex h-11 items-center justify-between rounded-xl border border-white/15 bg-white/[0.03] px-4 text-[14px]">
          <span className="truncate">{ctx.brand?.name ?? "No brand yet"}</span>
          <ChevronDown className="h-4 w-4 shrink-0 text-white/60" />
        </div>

        <nav className="mt-6 flex flex-col gap-1">
          {NAV.map(({ label, href, icon: Icon, active }) => (
            <Link
              key={label}
              href={href}
              className={`flex items-center gap-3 rounded-xl px-4 py-3 text-[14px] ${active ? "border border-[#9E6BFC]/50 bg-[#9E6BFC]/15 text-white" : "text-white/70 hover:bg-white/5 hover:text-white"}`}
            >
              <Icon className="h-5 w-5" /> {label}
            </Link>
          ))}
        </nav>

        <Link href="/settings" className="mt-auto flex items-center gap-3 rounded-xl px-4 py-3 text-[14px] text-white/70 hover:bg-white/5 hover:text-white">
          <SlidersHorizontal className="h-5 w-5" /> Settings
        </Link>
        <div className="mt-4 flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/10 text-[13px]">{initial}</span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[12px]">{ctx.email}</p>
            <p className="text-[11px] text-white/50">{ROLES[ctx.workspace.role]}</p>
          </div>
          <form action="/auth/signout" method="post">
            <button className="grid h-8 w-8 place-items-center rounded-lg text-white/60 hover:text-white" aria-label="Sign out" title="Sign out">
              <LogOut className="h-4 w-4" />
            </button>
          </form>
        </div>
      </aside>

      {/* Main */}
      <section className="relative z-10 flex min-w-0 flex-1 flex-col">
        {/* Top bar */}
        <header className="flex items-center justify-between border-b border-white/10 px-8 py-5">
          <p className="text-[15px] text-white/70">Home</p>
          {canRun ? (
            <Link href="/simulations/new" className="inline-flex items-center gap-2 rounded-full px-6 py-3 text-[14px] font-semibold text-[#14102a] shadow-[0_10px_30px_-12px_rgba(143,128,240,0.8)] hover:brightness-110" style={{ background: PURPLE }}>
              <Plus className="h-4 w-4" /> New simulation
            </Link>
          ) : null}
        </header>

        <div className="flex flex-1 flex-col gap-6 p-8">{children}</div>
      </section>
    </main>
  );
}
