import Link from "next/link";
import { requireBrand } from "@/lib/context";
import { createClient } from "@/lib/supabase/server";
import { Badge, EmptyState, LinkButton, PageHeader, date, inr } from "@/components/ui";
import { GOALS, type GoalKey } from "@/lib/config";
import { can } from "@/lib/permissions";

const STATUS_TONE: Record<string, "gray" | "green" | "amber" | "red" | "indigo"> = {
  preparing: "indigo",
  running: "indigo",
  aggregating: "indigo",
  diagnosing: "indigo",
  done: "green",
  capped: "amber",
  failed: "red",
  cancelled: "gray",
};

export default async function SimulationsPage() {
  const ctx = await requireBrand();
  const supabase = await createClient();
  const { data: sims } = await supabase
    .from("simulations")
    .select("id, name, goal, preset, status, created_at, cost_inr, is_demo, simulation_options(count), sim_results(rank, option_id, simulation_options(label))")
    .eq("brand_id", ctx.brand.id)
    .neq("goal", "backtest")
    .order("created_at", { ascending: false });

  return (
    <div className="space-y-6">
      <PageHeader title="Simulations" subtitle="Test 10 to 30 ad options on the audience before spending." actions={can(ctx, "run_simulations") ? <LinkButton href="/simulations/new">New simulation</LinkButton> : null} />
      {sims?.length ? (
        <div className="glass overflow-x-auto rounded-2xl">
          <table className="table">
            <thead>
              <tr><th>Name</th><th>Goal</th><th>Options</th><th>Top pick</th><th>Preset</th><th>Status</th>{ctx.isAdmin ? <th>AI cost</th> : null}<th>Created</th></tr>
            </thead>
            <tbody>
              {sims.map((s) => {
                const top = (s.sim_results as unknown as { rank: number; simulation_options: { label: string } | null }[]).find((r) => r.rank === 1);
                const count = (s.simulation_options as unknown as { count: number }[])[0]?.count ?? 0;
                return (
                  <tr key={s.id} className="hover:bg-stone-50">
                    <td><Link href={`/simulations/${s.id}`} className="font-medium text-indigo-700">{s.name}</Link>{s.is_demo ? <span className="ml-2"><Badge tone="amber">demo</Badge></span> : null}</td>
                    <td>{GOALS[s.goal as GoalKey]}</td>
                    <td>{count}</td>
                    <td className="max-w-48 truncate">{top?.simulation_options?.label ?? "–"}</td>
                    <td className="capitalize">{s.preset}</td>
                    <td><Badge tone={STATUS_TONE[s.status] ?? "gray"}>{s.status}</Badge></td>
                    {ctx.isAdmin ? <td className="font-mono text-xs text-stone-400">{inr(s.cost_inr, 2)}</td> : null}
                    <td>{date(s.created_at)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState title="No simulations yet" action={<LinkButton href="/simulations/new">Start one</LinkButton>}>
          Upload creatives first, then pick 10 to 30 options to compare.
        </EmptyState>
      )}
    </div>
  );
}
