import Link from "next/link";
import { redirect } from "next/navigation";
import { getContext } from "@/lib/context";
import { getRecentSimulations } from "@/lib/recents";
import { SideNav, BrandSelect, TopBar } from "@/components/nav";
import { PerfXWordmark } from "@/components/wordmark";
import { switchBrand } from "@/app/actions/workspace";
import { ROLES } from "@/lib/config";
import { can } from "@/lib/permissions";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ctx = await getContext();
  if (!ctx.workspace) redirect("/welcome");

  const isBrandSpace = ctx.workspace.kind === "brand";
  const options = [
    ...ctx.brands.map((b) => ({ value: `${ctx.workspace!.id}:${b.id}`, label: b.name })),
    ...(isBrandSpace ? [] : [{ value: `${ctx.workspace.id}:new`, label: "+ Add a brand" }]),
  ];
  const current = ctx.brand ? `${ctx.workspace.id}:${ctx.brand.id}` : `${ctx.workspace.id}:new`;
  const initial = (ctx.email[0] ?? "?").toUpperCase();
  const recents = ctx.brand ? await getRecentSimulations(ctx.brand.id) : [];

  return (
    <div data-theme="dark" className="relative flex min-h-screen bg-ground font-sans text-fg antialiased">
      {/* PerfX background video on every app page (the home dashboard has its own rings background) */}
      <video className="pointer-events-none fixed inset-0 z-0 h-full w-full object-cover" src="/backgrounds/app-bg.mp4" autoPlay muted loop playsInline preload="auto" aria-hidden="true" />
      <div className="pointer-events-none fixed inset-0 z-0 bg-black/50" aria-hidden="true" />
      <aside className="sticky top-0 z-20 flex h-screen w-60 shrink-0 flex-col border-r border-line-strong bg-sidebar print:hidden">
        <div className="flex h-16 shrink-0 items-center border-b border-line-strong px-4">
          <Link href="/home" className="inline-flex items-center gap-2.5 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600" aria-label="PerfX home">
            <PerfXWordmark height={30} />
          </Link>
        </div>
        {isBrandSpace ? (
          <div className="flex flex-col gap-1 border-b border-line-strong p-4">
            <span className="eyebrow">Brand</span>
            <span className="truncate text-[15px] font-semibold">{ctx.brand?.name ?? ctx.workspace.name}</span>
          </div>
        ) : (
          <div className="flex flex-col gap-2 border-b border-line-strong p-4">
            <span className="eyebrow truncate">{/master|agency/i.test(ctx.workspace.name) ? ctx.workspace.name : `${ctx.workspace.kind === "master" ? "Master" : "Agency"} · ${ctx.workspace.name}`}</span>
            <BrandSelect options={options} current={current} action={switchBrand} />
          </div>
        )}
        <nav aria-label="Main" className="flex min-h-0 flex-1 flex-col overflow-y-auto p-2">
          <SideNav
            isAdmin={ctx.isAdmin}
            isBrandSpace={isBrandSpace}
            brands={isBrandSpace ? undefined : ctx.brands.map((b) => ({ value: `${ctx.workspace!.id}:${b.id}`, name: b.name }))}
            current={current}
            recents={recents}
            switchBrandAction={switchBrand}
          />
        </nav>
        <div className="border-t border-line-strong p-2">
          <div className="flex items-center gap-2.5 rounded-lg border border-line-strong bg-white p-2.5">
            <span aria-hidden="true" className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-indigo-600 text-xs font-semibold text-white">
              {initial}
            </span>
            <div className="min-w-0 flex-1 leading-tight">
              <div className="truncate text-xs font-semibold">{ctx.email}</div>
              <div className="truncate text-xs text-faint">{ROLES[ctx.workspace.role]}</div>
            </div>
            <form action="/auth/signout" method="post">
              <button className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-stone-100 hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600" aria-label="Sign out" title="Sign out">
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                  <path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l5-5-5-5M15 12H3" />
                </svg>
              </button>
            </form>
          </div>
        </div>
      </aside>
      <div className="relative z-10 flex min-w-0 flex-1 flex-col">
        <TopBar canRun={can(ctx, "run_simulations")} />
        <main className="mx-auto w-full max-w-[1280px] flex-1 px-6 py-6 lg:px-8 lg:py-8 print:px-0 print:py-0">{children}</main>
      </div>
    </div>
  );
}
