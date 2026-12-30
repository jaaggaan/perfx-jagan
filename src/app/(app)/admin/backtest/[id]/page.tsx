import Link from "next/link";
import { notFound } from "next/navigation";
import { requireBacktest } from "@/lib/context";
import { createAdminClient } from "@/lib/supabase/admin";
import { RunProgress } from "@/components/run-progress";
import { Badge, Button, Card, DemoBanner, PageHeader, Stat, date, inr, pct } from "@/components/ui";
import { rerunBaseline } from "@/app/actions/backtest";
import { KPIS, PASS, PREDICTOR_LABEL, groupingOf, kpiValue, missPatterns, scoreFromMeta, verdict, type AdActual, type BacktestMeta } from "@/lib/backtest";
import { MissPatterns } from "@/components/miss-patterns";
import { CATEGORICAL_TAG_KEYS } from "@/lib/tags";

export const maxDuration = 60; // "Run baseline again" makes several AI calls

/** Spearman rank correlation between two equal-length arrays (legacy back-tests). */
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

const fmt = (x: number | null | undefined, d = 0) => (x === null || x === undefined ? "–" : `${(x * 100).toFixed(d)}%`);

export default async function BacktestPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireBacktest();
  const db = createAdminClient();
  const { data: sim } = await db.from("simulations").select("*, brands(name)").eq("id", id).eq("goal", "backtest").maybeSingle();
  if (!sim) notFound();
  if (ctx.sandbox && !ctx.brands.some((b) => b.id === sim.brand_id)) notFound(); // sandbox: its own brands only
  const [{ data: options }, { data: results }] = await Promise.all([
    db.from("simulation_options").select("id, label, past_ad_id, tags, past_ads(ctr, spend_inr)").eq("simulation_id", id),
    db.from("sim_results").select("*").eq("simulation_id", id).order("rank"),
  ]);
  const running = ["preparing", "running", "aggregating", "diagnosing"].includes(sim.status);
  const brandName = (sim.brands as { name: string } | null)?.name;
  const meta = (sim.backtest ?? null) as BacktestMeta | null;
  const progress = running ? (
    <RunProgress simulationId={sim.id} initial={{ status: sim.status, totalCalls: sim.total_calls, doneCalls: sim.done_calls, costInr: Number(sim.cost_inr), costCapInr: Number(sim.cost_cap_inr), error: sim.error }} />
  ) : null;

  if (!meta?.groups) return <LegacyBacktest sim={sim} brandName={brandName} options={options ?? []} results={results ?? []} progress={progress} />;

  const kpi = KPIS[meta.kpi];
  const score = scoreFromMeta(meta, options ?? [], results ?? []);
  const px = score.byPredictor.perfx;
  const ai = score.byPredictor.plain_ai;
  const bp = score.byPredictor.brand_pick;
  const v = verdict(score);
  const actual = new Map(Object.entries(meta.actual));
  const nameOf = (pid: string) => actual.get(pid)?.adName ?? "Ad";
  const showKpi = (a: AdActual | undefined) => {
    const x = a ? kpiValue(a, meta.kpi) : null;
    if (x === null) return "–";
    return meta.kpi === "ctr" ? `${x.toFixed(2)}%` : meta.kpi === "roas" ? `${x.toFixed(2)}×` : inr(x);
  };
  const scoreByPast = new Map<string, number>();
  for (const r of results ?? []) {
    const pid = options?.find((o) => o.id === r.option_id)?.past_ad_id;
    if (pid) scoreByPast.set(pid, Number(r.score));
  }
  const aiRank = meta.baseline?.avg_rank ?? {};
  const misses = score.matchups.filter((m) => m.called.perfx === "wrong" || m.called.perfx === "tie");
  const baselineState = meta.baseline?.status;
  const tagsByPast = new Map((options ?? []).filter((o) => o.past_ad_id).map((o) => [o.past_ad_id as string, (o.tags ?? {}) as Record<string, unknown>]));
  const patterns = missPatterns(score.matchups, tagsByPast, CATEGORICAL_TAG_KEYS, 2);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={<Link href="/admin?tab=backtest" className="hover:underline">← Back-test</Link>}
        title={sim.name}
        subtitle={`${brandName} · scored on ${kpi.label} · ${score.groups.length} ad sets · ${Object.keys(meta.actual).length} ads · predictions locked ${date(meta.locked_at)}`}
      />
      {sim.is_demo ? <DemoBanner>This back-test ran on fictional test personas, so it checks the pipeline, not accuracy.</DemoBanner> : null}
      {groupingOf(meta) === "campaign" ? (
        <p className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <strong>Cross-ad-set back-test.</strong> Ads were compared within each campaign, across ad sets that may have had different audiences, budgets and dates. Read it as a weaker signal; it isn&apos;t counted in the main accuracy score.
        </p>
      ) : null}
      {progress}

      {!running ? (
        <>
          <div className={`rounded-2xl border px-4 py-3 text-sm ${v.tone === "green" ? "border-emerald-300 bg-emerald-50 text-emerald-900" : v.tone === "indigo" ? "border-indigo-200 bg-indigo-50 text-indigo-900" : v.tone === "amber" ? "border-amber-300 bg-amber-50 text-amber-900" : "border-line text-muted"}`}>
            <strong>Verdict:</strong> {v.text}
          </div>

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="PerfX: matchups called right" value={px.scored ? `${fmt(px.pairwise)}` : "–"} hint={px.scored ? `${px.right} of ${px.scored} · 95% range ${fmt(px.low)}–${fmt(px.high)} · coin flip = 50%` : "no matchup with a clear winner"} />
            <Stat
              label="Plain AI (no audience)"
              value={ai.scored ? fmt(ai.pairwise) : baselineState === "running" ? "running…" : "–"}
              hint={ai.scored ? `${ai.right} of ${ai.scored} · PerfX ${px.pairwise !== null && ai.pairwise !== null ? `${px.pairwise >= ai.pairwise ? "+" : ""}${Math.round((px.pairwise - ai.pairwise) * 100)} pts` : ""} (bar: +${PASS.overPlainAi * 100})` : baselineState === "failed" ? `failed: ${meta.baseline?.error ?? ""}` : "same ads, asked to rank them"}
            />
            <Stat label="Our #1 was the real #1" value={px.topSets ? `${px.topHits} of ${px.topSets}` : "–"} hint={`random would hit ${fmt(score.randomTop)} of ad sets`} />
            <Stat label="Could this be luck?" value={px.pLuck === null ? "–" : px.pLuck < 0.001 ? "<0.1%" : fmt(px.pLuck, 1)} hint="chance a coin flip does this well or better" />
          </div>

          <Card title="PerfX vs the baselines">
            <table className="table text-sm">
              <thead><tr><th>Who picks</th><th className="text-right">Matchups right</th><th className="text-right">95% range</th><th className="text-right">Our #1 = real #1</th><th className="text-right">Value captured</th></tr></thead>
              <tbody>
                {(["perfx", "plain_ai", "brand_pick"] as const).map((k) => {
                  const p = score.byPredictor[k];
                  const pairwiseShown = k !== "brand_pick";
                  return (
                    <tr key={k}>
                      <td className={k === "perfx" ? "font-semibold" : ""}>{PREDICTOR_LABEL[k]}</td>
                      <td className="text-right tabular-nums">{pairwiseShown && p.scored ? `${fmt(p.pairwise)} (${p.right}/${p.scored})` : "–"}</td>
                      <td className="text-right tabular-nums text-muted">{pairwiseShown && p.low !== null ? `${fmt(p.low)}–${fmt(p.high)}` : "–"}</td>
                      <td className="text-right tabular-nums">{p.topSets ? `${p.topHits} of ${p.topSets}` : "–"}</td>
                      <td className="text-right tabular-nums">{fmt(p.captured)}</td>
                    </tr>
                  );
                })}
                <tr className="text-muted"><td>Random</td><td className="text-right">50%</td><td className="text-right">–</td><td className="text-right">{fmt(score.randomTop)}</td><td className="text-right">–</td></tr>
              </tbody>
            </table>
            <p className="mt-3 text-xs text-faint">
              Matchup = two ads in the same ad set where the real gap is bigger than noise ({meta.kpi === "ctr" ? "two-proportion test, p < 0.10" : "20%+ better"} 🔴). {score.totalTies} pairs were too close to call and aren&apos;t scored. Value captured = real {kpi.label} of the pick ÷ the real best in its ad set.
              {bp.topSets ? "" : " Brand's own pick: not entered for any ad set."}
            </p>
            <form action={rerunBaseline} className="mt-3 flex items-center gap-3">
              <input type="hidden" name="simulation_id" value={sim.id} />
              <Button variant="secondary">{baselineState ? "Run plain-AI baseline again" : "Run plain-AI baseline"}</Button>
              <span className="text-xs text-muted">
                {baselineState === "done" ? `${meta.baseline?.model} · ${meta.baseline?.runs} runs per ad set · ${inr(meta.baseline?.cost_inr ?? 0, 2)}` : baselineState === "running" ? "Running in the background; refresh in a minute." : null}
              </span>
            </form>
          </Card>

          {score.groups.map((g) => {
            const order = (map: (pid: string) => number | undefined, asc = false) =>
              [...g.ads].filter((pid) => map(pid) !== undefined).sort((a, b) => (asc ? map(a)! - map(b)! : map(b)! - map(a)!));
            const pxOrder = order((pid) => scoreByPast.get(pid));
            const aiOrder = order((pid) => aiRank[pid], true);
            const right = g.right.perfx;
            return (
              <Card key={g.group} title={g.group} actions={<span className="text-sm text-muted">PerfX {g.pairs ? `${right}/${g.pairs} matchups` : "no clear matchups"}{g.ties ? ` · ${g.ties} too close` : ""}</span>}>
                <div className="overflow-x-auto">
                  <table className="table min-w-[760px] text-sm">
                    <thead><tr><th>Real rank</th><th>Ad</th><th className="text-right">Real {kpi.label}</th><th className="text-right">Impressions</th><th className="text-right">PerfX rank</th><th className="text-right">PerfX score</th><th className="text-right">Plain AI rank</th><th>Brand pick</th></tr></thead>
                    <tbody>
                      {g.realOrder.map((pid, i) => {
                        const a = actual.get(pid);
                        const pr = pxOrder.indexOf(pid) + 1;
                        const ar = aiOrder.indexOf(pid) + 1;
                        return (
                          <tr key={pid}>
                            <td className="tabular-nums">#{i + 1}</td>
                            <td className="max-w-[16rem] truncate">{a?.adName}{groupingOf(meta) === "campaign" ? <div className="truncate text-xs text-faint">ad set: {a?.group}</div> : null}</td>
                            <td className="text-right tabular-nums">{showKpi(a)}</td>
                            <td className="text-right tabular-nums text-muted">{a?.impressions.toLocaleString("en-IN")}</td>
                            <td className="text-right tabular-nums">{pr ? <>#{pr} {pr === 1 ? <Badge tone={g.topPick.perfx?.hit ? "green" : "red"}>pick</Badge> : null}</> : "–"}</td>
                            <td className="text-right tabular-nums">{scoreByPast.has(pid) ? Math.round(scoreByPast.get(pid)!) : "–"}</td>
                            <td className="text-right tabular-nums">{ar ? `#${ar}` : "–"}</td>
                            <td>{meta.brand_picks?.[g.group] === pid ? <Badge tone="indigo">their pick</Badge> : null}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </Card>
            );
          })}

          <Card title={`Where PerfX got it wrong · ${misses.length}`}>
            {misses.length ? (
              <table className="table text-sm">
                <thead><tr><th>Ad set</th><th>Real winner</th><th>Beat</th><th className="text-right">PerfX scores</th><th>Plain AI</th></tr></thead>
                <tbody>
                  {misses.map((m) => (
                    <tr key={`${m.group}${m.winner}${m.loser}`}>
                      <td className="text-muted">{m.group}</td>
                      <td>{nameOf(m.winner)} <span className="text-muted">({showKpi(actual.get(m.winner))})</span></td>
                      <td>{nameOf(m.loser)} <span className="text-muted">({showKpi(actual.get(m.loser))})</span></td>
                      <td className="text-right tabular-nums">{Math.round(scoreByPast.get(m.winner) ?? 0)} vs {Math.round(scoreByPast.get(m.loser) ?? 0)}{m.called.perfx === "tie" ? " (tie)" : ""}</td>
                      <td>{m.called.plain_ai === "right" ? <Badge tone="green">got it</Badge> : m.called.plain_ai === "wrong" ? <Badge tone="red">also wrong</Badge> : "–"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="text-sm text-muted">{px.scored ? "No misses." : "Nothing scored yet."}</p>
            )}
            <p className="mt-2 text-xs text-faint">Look for patterns before changing prompts: hook type, offer vs no offer, language, video vs image. Open an ad in Ad Creative to see its tags.</p>
          </Card>

          <MissPatterns rows={patterns} minN={2} />

          {meta.excluded?.length ? (
            <details className="glass rounded-2xl p-5 text-sm">
              <summary className="cursor-pointer font-semibold">Left out · {meta.excluded.length} ads</summary>
              <ul className="mt-3 space-y-1 text-muted">
                {meta.excluded.map((e, i) => <li key={i}>{e.adName} <span className="text-faint">({e.group})</span>: {e.reason}</li>)}
              </ul>
            </details>
          ) : null}
          <p className="text-xs text-faint">Cost {inr(sim.cost_inr, 2)} · {sim.agents_per_run} people × {sim.repeat_runs} · engine {sim.engine_version}</p>
        </>
      ) : null}
    </div>
  );
}

/** Back-tests started before 29 Nov 2026 (no ad sets saved): the original view. */
function LegacyBacktest({ sim, brandName, options, results, progress }: {
  sim: { id: string; name: string; is_demo: boolean };
  brandName?: string;
  options: { id: string; label: string; past_ads: unknown }[];
  results: { id: string; option_id: string; rank: number; score: number; click_rate: number }[];
  progress: React.ReactNode;
}) {
  const rows = results.map((r) => {
    const o = options.find((x) => x.id === r.option_id);
    const pa = o?.past_ads as { ctr: number | null } | null;
    return { ...r, label: o?.label ?? "", actualCtr: pa?.ctr !== null && pa?.ctr !== undefined ? Number(pa.ctr) : null };
  });
  const withActual = rows.filter((r) => r.actualCtr !== null);
  const actualRank = [...withActual].sort((a, b) => (b.actualCtr ?? 0) - (a.actualCtr ?? 0)).map((r) => r.option_id);
  const rho = spearman(withActual.map((r) => Number(r.score)), withActual.map((r) => r.actualCtr ?? 0));
  const topPick = rows[0];
  const topPickActualRank = topPick ? actualRank.indexOf(topPick.option_id) + 1 : null;
  return (
    <div className="space-y-6">
      <PageHeader title={sim.name} subtitle={`Back-test (old format) · ${brandName} · ${options.length} past ads`} />
      {sim.is_demo ? <DemoBanner>This back-test uses fictional test personas, so it checks the pipeline, not accuracy.</DemoBanner> : null}
      {progress ?? (
        <>
          <div className="grid grid-cols-3 gap-3">
            <Stat label="Rank correlation (Spearman)" value={rho === null ? "–" : rho.toFixed(2)} hint="simulated score vs real CTR; 1 = same order" />
            <Stat label="Simulated #1 is real rank" value={topPickActualRank ? `#${topPickActualRank}` : "–"} hint={`of ${withActual.length}`} />
            <Stat label="Random pick hits #1" value={withActual.length ? pct(1 / withActual.length, 0) : "–"} hint="baseline chance" />
          </div>
          <p className="text-xs text-stone-500">Old-format back-test: ads weren&apos;t grouped by ad set, so there&apos;s no matchup score. Run a new one from the Back-test tab.</p>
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
                    <td>{Number(r.score).toFixed(1)}</td>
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
