import Link from "next/link";
import { hasSignal } from "@/lib/signal";
import { requireBrand } from "@/lib/context";
import { createClient } from "@/lib/supabase/server";
import { Badge, EmptyState, LinkButton, PageHeader, Tabs, date, inr } from "@/components/ui";
import { GOALS, type GoalKey } from "@/lib/config";
import { can } from "@/lib/permissions";


export default async function SimulationsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const f = (await searchParams).f ?? "all";
  const ctx = await requireBrand();
  const supabase = await createClient();
  const { data: sims, error } = await supabase
    .from("simulations")
    .select("id, name, goal, preset, status, created_at, cost_inr, is_demo, agents_per_run, blind_pick_at, blind_pick_option_id, simulation_options!simulation_id(count), sim_results(rank, option_id, win_chance, n, stop_rate, simulation_options(label)), approvals(count)")
    .eq("brand_id", ctx.brand.id)
    .neq("goal", "backtest")
    .order("created_at", { ascending: false });

  if (error) console.error("simulations list", error.message);
  const ACTIVE = ["preparing", "running", "aggregating", "diagnosing"];
  const all = sims ?? [];
  const needsPick = (x: (typeof all)[number]) => ["done", "capped"].includes(x.status) && !x.blind_pick_at;
  const groups: Record<string, (x: (typeof all)[number]) => boolean> = {
    all: () => true,
    running: (x) => ACTIVE.includes(x.status),
    review: (x) => needsPick(x) || (["done", "capped"].includes(x.status) && ((x.approvals as unknown as { count: number }[])[0]?.count ?? 0) === 0),
    ready: (x) => ["done", "capped"].includes(x.status) && !needsPick(x),
  };
  const shown = all.filter(groups[f] ?? groups.all);
  const label = (x: (typeof all)[number]) =>
    ACTIVE.includes(x.status) ? { t: "Running", tone: "indigo" as const } :
    needsPick(x) ? { t: "Your pick needed", tone: "amber" as const } :
    x.status === "failed" ? { t: "Stopped", tone: "red" as const } :
    x.status === "cancelled" ? { t: "Cancelled", tone: "gray" as const } :
    { t: "Ready", tone: "green" as const };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={ctx.brand.name}
        title="Simulations"
        subtitle="Every test you've run and what the audience picked."
        actions={can(ctx, "run_simulations") ? <LinkButton href="/simulations/new">New simulation</LinkButton> : null}
      />
      <Tabs
        active={f}
        tabs={[
          { key: "all", label: "All", href: "/simulations", count: all.length },
          { key: "running", label: "Running", href: "/simulations?f=running", count: all.filter(groups.running).length },
          { key: "review", label: "Needs review", href: "/simulations?f=review", count: all.filter(groups.review).length },
          { key: "ready", label: "Ready", href: "/simulations?f=ready", count: all.filter(groups.ready).length },
        ]}
      />
      {shown.length ? (
        <div className="glass overflow-x-auto rounded-2xl p-2">
          <table className="table min-w-[860px]">
            <thead>
              <tr><th>Simulation</th><th>Goal</th><th>Status</th><th>Audience&apos;s pick</th><th>Win chance</th>{ctx.isAdmin ? <><th>People</th><th>AI cost</th></> : null}<th>Date</th><th className="text-right">Report</th></tr>
            </thead>
            <tbody>
              {shown.map((s) => {
                const top = (s.sim_results as unknown as { rank: number; win_chance: number | null; n: number; stop_rate: number; simulation_options: { label: string } | null }[]).find((r) => r.rank === 1);
                  const clear = hasSignal(s.sim_results as unknown as { n: number; stop_rate: number }[]);
                const count = (s.simulation_options as unknown as { count: number }[])[0]?.count ?? 0;
                const st = label(s);
                const hidden = needsPick(s);
                return (
                  <tr key={s.id}>
                    <td>
                      <Link href={`/simulations/${s.id}`} className="font-medium text-fg hover:text-indigo-700">{s.name}</Link>
                      <div className="mt-0.5 text-xs text-faint">{count} ads · <span className="capitalize">{s.preset}</span>{s.is_demo ? " · test audience" : ""}</div>
                    </td>
                    <td className="text-muted">{GOALS[s.goal as GoalKey]}</td>
                    <td><Badge tone={st.tone}>{st.t}</Badge></td>
                    <td className="max-w-56 truncate">{hidden ? <span className="text-faint">Hidden until you pick</span> : !clear && top ? <span className="text-faint">No clear winner</span> : top?.simulation_options?.label ?? "–"}</td>
                    <td className="whitespace-nowrap font-mono">{!hidden && clear && top?.win_chance ? `${Math.round(Number(top.win_chance) * 100)}%` : "–"}</td>
                    {ctx.isAdmin ? <><td className="font-mono">{s.agents_per_run ?? "–"}</td><td className="font-mono text-xs text-faint">{inr(s.cost_inr, 2)}</td></> : null}
                    <td className="whitespace-nowrap text-faint">{date(s.created_at)}</td>
                    <td className="text-right">{["done", "capped"].includes(s.status) && !hidden ? <Link href={`/simulations/${s.id}/report`} className="inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-lg border border-line-strong px-3 text-xs font-medium hover:bg-stone-100">Detailed report →</Link> : <span className="text-faint">–</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState title={f === "all" ? "No simulations yet" : "Nothing here"} action={f === "all" && can(ctx, "run_simulations") ? <LinkButton href="/simulations/new">Start one</LinkButton> : null}>
          {f === "all" ? "Upload your ads first, then pick 2 to 30 to compare." : "Try another filter."}
        </EmptyState>
      )}
    </div>
  );
}
