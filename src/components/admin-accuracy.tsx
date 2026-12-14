import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import { Badge, Card, date } from "@/components/ui";
import { ACCURACY_GOAL, PASS, PREDICTOR_LABEL, combineScores, groupingOf, missPatterns, scoreFromMeta, type BacktestMeta } from "@/lib/backtest";
import { MissPatterns } from "@/components/miss-patterns";
import { CATEGORICAL_TAG_KEYS } from "@/lib/tags";

/**
 * PerfX team only: how accurate are we? Two kinds of proof, kept apart:
 *  1. Back-tests: past ads with known real CTR, run blind through the simulation.
 *  2. Pilot results: ads tested in PerfX, then run live; the real CTR is entered in the ledger.
 * Plus: does our confidence mean anything (high-confidence calls should be right more often)?
 */

type Row = { simId: string; name: string; brand: string; date: string; kind: "backtest" | "pilot"; n: number; simWinner: string; realWinner: string; hit: boolean; simWinnerRealRank: number; rho: number | null; winChance: number | null; brandPick?: { label: string; realRank: number } | null };

function spearman(a: number[], b: number[]) {
  const n = a.length;
  if (n < 3) return null;
  const rank = (xs: number[]) => {
    const order = xs.map((v, i) => [v, i] as const).sort((x, y) => y[0] - x[0]);
    const r = new Array<number>(n);
    order.forEach(([, i], k) => (r[i] = k + 1));
    return r;
  };
  const ra = rank(a), rb = rank(b);
  return 1 - (6 * ra.reduce((s, r, i) => s + (r - rb[i]) ** 2, 0)) / (n * (n * n - 1));
}

export async function AdminAccuracy() {
  const db = createAdminClient();
  const [{ data: sims }, { data: results }, { data: options }, { data: ledger }, { data: brands }] = await Promise.all([
    db.from("simulations").select("id, name, brand_id, goal, status, created_at, blind_pick_option_id, is_demo").in("status", ["done", "capped"]),
    db.from("sim_results").select("simulation_id, option_id, rank, score, win_chance, click_rate"),
    db.from("simulation_options").select("id, simulation_id, label, past_ad_id, tags, past_ads(ctr)"),
    db.from("ledger_entries").select("simulation_id, option_id, predicted, band_low, band_high, actual_ctr, status, is_demo"),
    db.from("brands").select("id, name"),
  ]);
  const brandName = new Map((brands ?? []).map((b) => [b.id, b.name]));

  // Back-test v2 (29 Nov 2026): matchups pooled across every brand. Separate query: works before migration 0027.
  const { data: v2 } = await db.from("simulations").select("id, brand_id, backtest").eq("goal", "backtest").in("status", ["done", "capped"]);
  const v2Scores = (v2 ?? [])
    .filter((s) => (s.backtest as BacktestMeta | null)?.groups)
    .map((s) => ({
      key: s.id,
      brand: s.brand_id as string,
      cross: groupingOf(s.backtest as BacktestMeta) === "campaign",
      score: scoreFromMeta(
        s.backtest as BacktestMeta,
        (options ?? []).filter((o) => o.simulation_id === s.id).map((o) => ({ id: o.id, past_ad_id: (o as { past_ad_id?: string | null }).past_ad_id ?? null })),
        (results ?? []).filter((r) => r.simulation_id === s.id),
      ),
    }));
  // Cross-ad-set back-tests (compared within campaign) are a weaker test: shown on their own line, never in the main score
  const pooled = combineScores(v2Scores.filter((x) => !x.cross));
  const pooledCross = combineScores(v2Scores.filter((x) => x.cross));
  const v2Ids = new Set(v2Scores.map((x) => x.key));
  const pooledTags = new Map(
    (options ?? [])
      .filter((o) => v2Ids.has(o.simulation_id) && (o as { past_ad_id?: string | null }).past_ad_id)
      .map((o) => [(o as { past_ad_id: string }).past_ad_id, ((o as { tags?: unknown }).tags ?? {}) as Record<string, unknown>]),
  );
  const pooledPatterns = missPatterns(pooled.matchups, pooledTags, CATEGORICAL_TAG_KEYS, 5);
  const pooledBrands = new Set(v2Scores.filter((x) => !x.cross && x.score.totalPairs > 0).map((x) => x.brand)).size;
  const optById = new Map((options ?? []).map((o) => [o.id, o]));
  const resBySim = new Map<string, NonNullable<typeof results>>();
  for (const r of results ?? []) resBySim.set(r.simulation_id, [...(resBySim.get(r.simulation_id) ?? []), r]);
  const liveBySim = new Map<string, Map<string, number>>();
  for (const l of ledger ?? []) if (l.actual_ctr !== null && l.actual_ctr !== undefined) {
    const m = liveBySim.get(l.simulation_id) ?? new Map<string, number>();
    m.set(l.option_id, Number(l.actual_ctr));
    liveBySim.set(l.simulation_id, m);
  }

  const rows: Row[] = [];
  for (const s of sims ?? []) {
    const rs = (resBySim.get(s.id) ?? []).sort((a, b) => a.rank - b.rank);
    if (rs.length < 2) continue;
    const actual = new Map<string, number>();
    if (s.goal === "backtest") {
      for (const r of rs) {
        const ctr = (optById.get(r.option_id)?.past_ads as unknown as { ctr: number | null } | null)?.ctr;
        if (ctr !== null && ctr !== undefined) actual.set(r.option_id, Number(ctr));
      }
    } else for (const [k, v] of liveBySim.get(s.id) ?? []) actual.set(k, v);
    const known = rs.filter((r) => actual.has(r.option_id));
    if (known.length < 2) continue;
    const realOrder = [...known].sort((a, b) => actual.get(b.option_id)! - actual.get(a.option_id)!).map((r) => r.option_id);
    const simTop = known[0];
    const label = (id: string) => optById.get(id)?.label ?? "Ad";
    const bp = s.blind_pick_option_id && actual.has(s.blind_pick_option_id) ? { label: label(s.blind_pick_option_id), realRank: realOrder.indexOf(s.blind_pick_option_id) + 1 } : null;
    rows.push({
      simId: s.id,
      name: s.name,
      brand: brandName.get(s.brand_id) ?? "–",
      date: s.created_at,
      kind: s.goal === "backtest" ? "backtest" : "pilot",
      n: known.length,
      simWinner: label(simTop.option_id),
      realWinner: label(realOrder[0]),
      hit: simTop.option_id === realOrder[0],
      simWinnerRealRank: realOrder.indexOf(simTop.option_id) + 1,
      rho: spearman(known.map((r) => Number(r.score)), known.map((r) => actual.get(r.option_id)!)),
      winChance: simTop.win_chance === null ? null : Number(simTop.win_chance),
      brandPick: bp,
    });
  }

  const bt = rows.filter((r) => r.kind === "backtest");
  const pilot = rows.filter((r) => r.kind === "pilot");
  const rate = (xs: Row[]) => (xs.length ? xs.filter((r) => r.hit).length / xs.length : null);
  const randomBase = (xs: Row[]) => (xs.length ? xs.reduce((a, r) => a + 1 / r.n, 0) / xs.length : null);
  const avgRho = (xs: Row[]) => {
    const v = xs.map((r) => r.rho).filter((x): x is number => x !== null);
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
  };
  const vsBrand = rows.filter((r) => r.brandPick);
  const weBeat = vsBrand.filter((r) => r.simWinnerRealRank < r.brandPick!.realRank).length;
  const tie = vsBrand.filter((r) => r.simWinnerRealRank === r.brandPick!.realRank).length;

  const bands = [
    { label: "High (winner in 80%+ of re-draws)", test: (w: number | null) => w !== null && w >= 0.8 },
    { label: "Medium (60–80%)", test: (w: number | null) => w !== null && w >= 0.6 && w < 0.8 },
    { label: "Low (under 60%)", test: (w: number | null) => w === null || w < 0.6 },
  ].map((b) => {
    const xs = rows.filter((r) => b.test(r.winChance));
    return { ...b, n: xs.length, hit: rate(xs), base: randomBase(xs) };
  });

  const L = (ledger ?? []).filter((l) => !l.is_demo);
  const checked = L.filter((l) => l.status === "hit" || l.status === "miss");
  const fmt = (x: number | null, d = 0) => (x === null ? "–" : `${(x * 100).toFixed(d)}%`);

  return (
    <div className="space-y-6">
      <p className="rounded-2xl border border-line px-4 py-3 text-sm text-muted">
        PerfX team only. Brands never see this page. The bar to beat: pick the real winner more often than chance, more often than the brand&apos;s own pick, and be right more often when we say we&apos;re sure.
      </p>

      <Card title="Matchups called right · all back-tests, all brands">
        {pooled.totalPairs ? (
          <>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {(["perfx", "plain_ai"] as const).map((k) => {
                const p = pooled.byPredictor[k];
                return <K key={k} label={PREDICTOR_LABEL[k]} value={fmt(p.pairwise)} hint={p.scored ? `${p.right} of ${p.scored} · 95% range ${fmt(p.low)}–${fmt(p.high)}` : "not run"} good={k === "perfx" && (p.low ?? 0) > 0.5 && (p.pairwise ?? 0) >= PASS.pairwise} />;
              })}
              <K label="Our #1 was the real #1" value={pooled.byPredictor.perfx.topSets ? `${pooled.byPredictor.perfx.topHits} of ${pooled.byPredictor.perfx.topSets}` : "–"} hint={`random ${fmt(pooled.randomTop)}`} />
              <K label="Progress to proof" value={`${pooled.totalPairs} / ${PASS.minPairs}`} hint={`matchups · ${pooled.groups.length}/${PASS.minSets} ad sets · ${pooledBrands}/${PASS.minBrands} brands`} />
            </div>
            <p className="mt-3 text-xs text-faint"><strong>Goal: {ACCURACY_GOAL * 100}% of matchups right.</strong> Pass bar: PerfX ≥ {PASS.pairwise * 100}% with the low end of its range above 50%, and {PASS.overPlainAi * 100}+ points above plain AI, on {PASS.minPairs}+ matchups from {PASS.minSets}+ ad sets across {PASS.minBrands}+ brands. An ad set used in two back-tests counts twice.</p>
          </>
        ) : (
          <p className="text-sm text-muted">No scored matchups yet. Run a back-test from the Back-test tab.</p>
        )}
        {pooledCross.totalPairs ? (
              <p className="mt-3 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                Cross-ad-set back-tests (not in the numbers above): PerfX {fmt(pooledCross.byPredictor.perfx.pairwise)} of {pooledCross.byPredictor.perfx.scored} matchups · plain AI {fmt(pooledCross.byPredictor.plain_ai.pairwise)}.
              </p>
            ) : null}

      </Card>

      {pooled.totalPairs ? <MissPatterns rows={pooledPatterns} minN={5} pooled /> : null}

      <div>
        <div className="eyebrow mb-2">Back-tests (past ads, real results hidden from the simulation)</div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <K label="Back-tests scored" value={String(bt.length)} hint={`${bt.reduce((a, r) => a + r.n, 0)} past ads`} />
          <K label="Picked the real winner" value={fmt(rate(bt))} hint={`random would be ${fmt(randomBase(bt))}`} good={rate(bt) !== null && rate(bt)! > (randomBase(bt) ?? 1)} />
          <K label="Order matches real (avg)" value={avgRho(bt) === null ? "–" : avgRho(bt)!.toFixed(2)} hint="rank correlation: 1 = same order, 0 = none" />
          <K label="Our #1 lands in real top half" value={bt.length ? fmt(bt.filter((r) => r.simWinnerRealRank <= Math.ceil(r.n / 2)).length / bt.length) : "–"} />
        </div>
      </div>

      <div>
        <div className="eyebrow mb-2">Pilot results (tested in PerfX, then run live)</div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <K label="Pilot tests with live results" value={String(pilot.length)} hint="2+ ads with a real CTR entered" />
          <K label="Picked the live winner" value={fmt(rate(pilot))} hint={`random would be ${fmt(randomBase(pilot))}`} good={rate(pilot) !== null && rate(pilot)! > (randomBase(pilot) ?? 1)} />
          <K label="Our pick vs brand's own pick" value={vsBrand.length ? `${weBeat} of ${vsBrand.length}` : "–"} hint={vsBrand.length ? `we did better · ${tie} same · ${vsBrand.length - weBeat - tie} brand better` : "needs blind picks with live results"} />
          <K label="Live CTR inside our range" value={checked.length ? fmt(checked.filter((l) => l.status === "hit").length / checked.length) : "–"} hint={`${checked.length} ads checked in the ledger`} />
        </div>
      </div>

      <Card title="Does our confidence mean anything?">
        <table className="table">
          <thead><tr><th>How sure we said we were</th><th className="text-right">Tests</th><th className="text-right">Picked the real winner</th><th className="text-right">Random would be</th></tr></thead>
          <tbody>
            {bands.map((b) => (
              <tr key={b.label}>
                <td>{b.label}</td>
                <td className="text-right tabular-nums">{b.n}</td>
                <td className="text-right tabular-nums font-semibold">{fmt(b.hit)}</td>
                <td className="text-right tabular-nums text-muted">{fmt(b.base)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-2 text-xs text-faint">Healthy pattern: the High row is right far more often than the Low row. If not, the confidence label needs recalibrating before we show it to brands as a promise.</p>
      </Card>

      <Card title="Every scored test">
        {rows.length ? (
          <div className="overflow-x-auto">
            <table className="table min-w-[980px]">
              <thead><tr><th>Test</th><th>Brand</th><th>Type</th><th className="text-right">Ads</th><th>Our winner</th><th>Real winner</th><th>Result</th><th className="text-right">Our #1 real rank</th><th className="text-right">Order match</th><th className="text-right">How sure</th><th>Brand&apos;s pick</th><th>Date</th></tr></thead>
              <tbody>
                {rows.sort((a, b) => b.date.localeCompare(a.date)).map((r) => (
                  <tr key={r.simId}>
                    <td className="max-w-[14rem] truncate">{r.kind === "backtest" ? <Link href={`/admin/backtest/${r.simId}`} className="text-indigo-700 hover:underline">{r.name}</Link> : r.name}</td>
                    <td className="text-muted">{r.brand}</td>
                    <td><Badge tone={r.kind === "backtest" ? "indigo" : "green"}>{r.kind === "backtest" ? "back-test" : "pilot"}</Badge></td>
                    <td className="text-right tabular-nums">{r.n}</td>
                    <td className="max-w-[12rem] truncate">{r.simWinner}</td>
                    <td className="max-w-[12rem] truncate">{r.realWinner}</td>
                    <td>{r.hit ? <Badge tone="green">match</Badge> : <Badge tone="red">miss</Badge>}</td>
                    <td className="text-right tabular-nums">#{r.simWinnerRealRank} of {r.n}</td>
                    <td className="text-right tabular-nums">{r.rho === null ? "–" : r.rho.toFixed(2)}</td>
                    <td className="text-right tabular-nums">{fmt(r.winChance)}</td>
                    <td className="text-muted">{r.brandPick ? `real #${r.brandPick.realRank}` : "–"}</td>
                    <td className="whitespace-nowrap text-muted">{date(r.date)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-muted">
            Nothing scored yet. Run a back-test (Back-test tab) on a brand&apos;s past ads, or enter live CTRs for a pilot test&apos;s ads in the brand&apos;s Ledger. Each test needs real results for 2+ ads.
          </p>
        )}
      </Card>
    </div>
  );
}

function K({ label, value, hint, good }: { label: string; value: string; hint?: string; good?: boolean }) {
  return (
    <div className={`glass h-full rounded-2xl p-5 ${good ? "ring-1 ring-emerald-400/50" : ""}`}>
      <div className="text-xs text-muted">{label}</div>
      <div className="mt-1.5 text-3xl font-semibold tabular-nums">{value}</div>
      {hint ? <div className="mt-1 text-xs text-faint">{hint}</div> : null}
    </div>
  );
}
