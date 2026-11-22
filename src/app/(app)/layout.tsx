import Link from "next/link";
import { redirect } from "next/navigation";
import { getContext } from "@/lib/context";
import { SideNav, BrandSelect, TopBar } from "@/components/nav";
import { PerfXWordmark } from "@/components/wordmark";
import { switchBrand } from "@/app/actions/workspace";
import { ROLES } from "@/lib/config";
import { can } from "@/lib/permissions";
import { getTheme } from "@/lib/theme";
import { ThemeToggle } from "@/components/theme-toggle";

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
  const theme = await getTheme();

  return (
    <div className="relative flex min-h-screen">
      <div className="aurora print:hidden" aria-hidden="true" />
      <aside className="sticky top-0 z-20 flex h-screen w-[248px] shrink-0 flex-col gap-5 border-r border-line bg-sidebar px-3.5 py-5 backdrop-blur-2xl print:hidden">
        <Link href="/home" className="flex items-center px-2" aria-label="PerfX home">
          <PerfXWordmark height={28} />
        </Link>
        {isBrandSpace ? (
          <div className="flex flex-col gap-1 px-2">
            <span className="eyebrow">Brand</span>
            <span className="truncate text-[15px] font-semibold">{ctx.brand?.name ?? ctx.workspace.name}</span>
          </div>
        ) : (
          <div className="flex flex-col gap-1.5">
            <span className="eyebrow truncate px-1">{/master|agency/i.test(ctx.workspace.name) ? ctx.workspace.name : `${ctx.workspace.kind === "master" ? "Master" : "Agency"} · ${ctx.workspace.name}`}</span>
            <BrandSelect options={options} current={current} action={switchBrand} />
          </div>
        )}
        <nav aria-label="Main" className="flex flex-1 flex-col">
          <SideNav isAdmin={ctx.isAdmin} />
        </nav>
        <div className="glass flex items-center gap-3 rounded-xl p-3">
          <span aria-hidden="true" className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-gradient-to-br from-indigo-100 to-indigo-200 text-indigo-900 text-xs font-semibold">
            {initial}
          </span>
          <div className="min-w-0 flex-1 leading-tight">
            <div className="truncate text-[13px]">{ctx.email}</div>
            <div className="text-[11px] text-stone-400">{ROLES[ctx.workspace.role]}</div>
          </div>
          <ThemeToggle initial={theme} compact />
          <form action="/auth/signout" method="post">
            <button className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100 hover:text-fg" aria-label="Sign out" title="Sign out">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                <path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l5-5-5-5M15 12H3" />
              </svg>
            </button>
          </form>
        </div>
      </aside>
      <div className="relative z-10 flex min-w-0 flex-1 flex-col">
        <TopBar canRun={can(ctx, "run_simulations")} />
        <main className="mx-auto w-full max-w-[1280px] flex-1 px-8 py-8 print:px-0 print:py-0">{children}</main>
      </div>
    </div>
  );
}
