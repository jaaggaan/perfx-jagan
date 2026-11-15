import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/context";
import { createAdminClient } from "@/lib/supabase/admin";
import { RunProgress } from "@/components/run-progress";
import { Badge, Card, DemoBanner, PageHeader, Stat, pct } from "@/components/ui";

/** Spearman rank correlation between two equal-length arrays. */
function spearman(a: number[], b: number[]) {
  const rank = (xs: number[]) => {
    const order = xs.map((v, i) => [v, i] as const).sort((x, y) => y[0] - x[0]);
    const r = new Array<number>(xs.length);
    order.forEach(([, i], k) => (r[i] = k + 1));
    return r;
  };
  const ra = rank(a);
  const rb = rank(b);
  const n = a.length;
  if (n < 2) return null;
  const d2 = ra.reduce((s, r, i) => s + (r - rb[i]) ** 2, 0);
  return 1 - (6 * d2) / (n * (n * n - 1));
}

export default async function BacktestPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireAdmin();
  const db = createAdminClient();
  const { data: sim } = await db.from("simulations").select("*, brands(name)").eq("id", id).eq("goal", "backtest").maybeSingle();
  if (!sim) notFound();
  const [{ data: options }, { data: results }] = await Promise.all([
    db.from("simulation_options").select("id, label, past_ads(ctr, spend_inr)").eq("simulation_id", id),
    db.from("sim_results").select("*").eq("simulation_id", id).order("rank"),
  ]);

  const rows = (results ?? []).map((r) => {
    const o = options?.find((x) => x.id === r.option_id);
    const pa = o?.past_ads as unknown as { ctr: number | null; spend_inr: number | null } | null;
    return { ...r, label: o?.label ?? "", actualCtr: pa?.ctr !== null && pa?.ctr !== undefined ? Number(pa.ctr) : null };
  });
  const withActual = rows.filter((r) => r.actualCtr !== null);
  const actualRank = [...withActual].sort((a, b) => (b.actualCtr ?? 0) - (a.actualCtr ?? 0)).map((r) => r.option_id);
  const rho = spearman(withActual.map((r) => Number(r.score)), withActual.map((r) => r.actualCtr ?? 0));
  const topPick = rows[0];
  const topPickActualRank = topPick ? actualRank.indexOf(topPick.option_id) + 1 : null;
  const running = ["preparing", "running", "aggregating", "diagnosing"].includes(sim.status);

  return (
    <div className="space-y-6">
      <PageHeader title={sim.name} subtitle={`Back-test · ${(sim.brands as { name: string } | null)?.name} · ${options?.length} past ads`} />
      {sim.is_demo ? <DemoBanner>This back-test uses fictional test personas, so it checks the pipeline, not accuracy. The real accuracy test runs in V0 with the real audience.</DemoBanner> : null}
      {running ? (
        <RunProgress simulationId={sim.id} initial={{ status: sim.status, totalCalls: sim.total_calls, doneCalls: sim.done_calls, costInr: Number(sim.cost_inr), costCapInr: Number(sim.cost_cap_inr), error: sim.error }} />
      ) : (
        <>
          <div className="grid grid-cols-3 gap-3">
            <Stat label="Rank correlation (Spearman)" value={rho === null ? "–" : rho.toFixed(2)} hint="simulated score vs real CTR; 1 = same order" />
            <Stat label="Simulated #1 is real rank" value={topPickActualRank ? `#${topPickActualRank}` : "–"} hint={`of ${withActual.length}`} />
            <Stat label="Random pick hits #1" value={withActual.length ? pct(1 / withActual.length, 0) : "–"} hint="baseline chance" />
          </div>
          <p className="text-xs text-stone-500">Brand-pick and plain-ChatGPT baselines are added in V0, as the PRD describes.</p>
          <Card title="Simulated vs real">
            <table className="table">
              <thead><tr><th>Sim rank</th><th>Real rank</th><th>Ad</th><th>Sim click</th><th>Score</th><th>Real CTR</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td>{r.rank}</td>
                    <td>{actualRank.indexOf(r.option_id) + 1 || "–"}</td>
                    <td>{r.label} {r.rank === 1 ? <Badge tone="indigo">sim pick</Badge> : null}</td>
                    <td>{pct(r.click_rate)}</td>
                    <td>{Number(r.score).toFixed(3)}</td>
                    <td>{r.actualCtr !== null ? `${r.actualCtr.toFixed(2)}%` : "–"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </>
      )}
    </div>
  );
}
