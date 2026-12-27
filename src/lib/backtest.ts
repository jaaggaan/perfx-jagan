/**
 * Back-test scoring (29 Nov 2026). Pure functions: no database, no AI.
 *
 * The question: when two ads ran against each other (same ad set, same period, same audience),
 * did we say the real winner would win? Every such pair is one "matchup".
 *   pairwise accuracy = matchups called right ÷ matchups with a real winner.   Coin flip = 50%.
 * Plus: top pick (was our #1 the real #1 in each ad set), value captured (real result of our #1
 * vs the real best), and the same numbers for the baselines (plain AI, the brand's own pick, random).
 *
 * All thresholds are 🔴 starting values, flagged for founder review.
 */

export type Kpi = "ctr" | "roas" | "cpa";

export const KPIS: Record<Kpi, { label: string; higherIsBetter: boolean; unit: string }> = {
  ctr: { label: "CTR (link click-through)", higherIsBetter: true, unit: "%" },
  roas: { label: "ROAS", higherIsBetter: true, unit: "×" },
  cpa: { label: "CPA (cost per result)", higherIsBetter: false, unit: "₹" },
};

/** Minimum delivery for an ad to count. Meta starves losers early, so their numbers are mostly noise. 🔴 */
export const MIN_DELIVERY = {
  impressions: 5000,
  clicks: 50,
  /** For ROAS / CPA: results (purchases, leads…) per ad. */
  results: 30,
};

/** CTR pairs: two-proportion z-test; |z| below this = the gap is within noise → a tie, not scored. 1.645 ≈ p < 0.10 two-sided. 🔴 */
export const Z_MIN = 1.645;
/** ROAS / CPA pairs (no click counts to test): the better ad must be at least this much better. 🔴 */
export const REL_MIN = 0.2;
/** Pass rule (see the 28 Nov chat). 🔴 */
export const PASS = { pairwise: 0.6, overPlainAi: 0.05, minPairs: 100, minSets: 15, minBrands: 3 };
/** Goal (9 Dec 2026, CTO): PerfX calls at least 80% of real matchups right. PASS stays the minimum bar to keep building. */
export const ACCURACY_GOAL = 0.8;

/** One ad's real results, summed over all rows of the export (date breakdowns are merged). */
export type AdActual = {
  pastAdId: string;
  adName: string;
  /** Ad set (the ad's own group). */
  group: string;
  /** Campaign name, if the export had it (for "compare within campaign"). */
  campaign?: string | null;
  impressions: number;
  clicks: number;
  spend: number;
  results: number;
  roas: number | null;
  ctr: number | null;
  cpa: number | null;
};

/** Merges export rows of the same ad (same ad set + ad name) into one set of totals. */
export function mergeRows(
  rows: {
    id: string;
    ad_name: string;
    adset_name: string | null;
    campaign_name: string | null;
    impressions: number | null;
    clicks: number | null;
    spend_inr: number | null;
    results: number | null;
    purchases: number | null;
    roas: number | null;
    ctr: number | null;
  }[],
): AdActual[] {
  const by = new Map<string, AdActual & { roasSpend: number; roasWeight: number; ctrOnly: number | null }>();
  for (const r of rows) {
    const group = groupOf(r);
    const key = `${group}␟${r.ad_name.trim().toLowerCase()}`;
    const cur =
      by.get(key) ??
      { pastAdId: r.id, adName: r.ad_name.trim(), group, campaign: r.campaign_name?.trim() || null, impressions: 0, clicks: 0, spend: 0, results: 0, roas: null, ctr: null, cpa: null, roasSpend: 0, roasWeight: 0, ctrOnly: null };
    const imp = num(r.impressions);
    const clk = num(r.clicks);
    const spend = num(r.spend_inr);
    cur.impressions += imp;
    cur.clicks += clk;
    cur.spend += spend;
    cur.results += num(r.results ?? r.purchases);
    if (r.roas !== null && r.roas !== undefined && Number.isFinite(Number(r.roas))) {
      // ROAS is a ratio: weight by spend so a ₹100 day doesn't count like a ₹10,000 day
      const w = spend > 0 ? spend : 1;
      cur.roasSpend += Number(r.roas) * w;
      cur.roasWeight += w;
    }
    if (!imp && r.ctr !== null && r.ctr !== undefined) cur.ctrOnly = Number(r.ctr);
    by.set(key, cur);
  }
  return [...by.values()].map(({ roasSpend, roasWeight, ctrOnly, ...a }) => ({
    ...a,
    ctr: a.impressions > 0 ? (a.clicks / a.impressions) * 100 : ctrOnly,
    roas: roasWeight > 0 ? roasSpend / roasWeight : null,
    cpa: a.results > 0 ? a.spend / a.results : null,
  }));
}

/**
 * How ads are paired. "adset" (default): only ads in the same ad set, which ran to the same audience and budget.
 * "campaign": ads in the same campaign, even across ad sets (29 Nov 2026, founder). Weaker: each ad set can
 * have its own audience and budget, so these back-tests are labelled "cross-ad-set" and kept out of the main score.
 */
export type Grouping = "adset" | "campaign";
export const GROUPINGS: Record<Grouping, string> = { adset: "Same ad set (strict)", campaign: "Same campaign (cross-ad-set, weaker)" };

/** The comparison group for an ad under a grouping. Without a campaign name, an ad stays in its ad set. */
export function compareGroup(a: AdActual, grouping: Grouping) {
  return grouping === "campaign" && a.campaign ? `${a.campaign} (campaign)` : a.group;
}

export function groupOf(r: { adset_name: string | null; campaign_name: string | null }) {
  return r.adset_name?.trim() || (r.campaign_name?.trim() ? `${r.campaign_name.trim()} (campaign)` : "No ad set given");
}

function num(x: unknown) {
  const n = Number(x);
  return Number.isFinite(n) ? n : 0;
}

export function kpiValue(a: AdActual, kpi: Kpi): number | null {
  return kpi === "ctr" ? a.ctr : kpi === "roas" ? a.roas : a.cpa;
}

/** Why an ad can't be scored, or null if it can. */
export function ineligibleReason(a: AdActual, kpi: Kpi, hasCreative: boolean): string | null {
  if (!hasCreative) return "no creative uploaded with this ad name";
  if (kpiValue(a, kpi) === null) return `no ${KPIS[kpi].label} in the file`;
  if (kpi === "ctr") {
    if (a.impressions < MIN_DELIVERY.impressions) return `under ${MIN_DELIVERY.impressions.toLocaleString("en-IN")} impressions`;
    if (a.clicks < MIN_DELIVERY.clicks) return `under ${MIN_DELIVERY.clicks} clicks`;
  } else if (a.results < MIN_DELIVERY.results) return `under ${MIN_DELIVERY.results} results`;
  return null;
}

/** Is the real gap between two ads bigger than noise? Returns which one really won, or null for a tie. */
export function realWinner(a: AdActual, b: AdActual, kpi: Kpi): "a" | "b" | null {
  const va = kpiValue(a, kpi);
  const vb = kpiValue(b, kpi);
  if (va === null || vb === null || va === vb) return null;
  if (kpi === "ctr" && a.impressions > 0 && b.impressions > 0) {
    const p1 = a.clicks / a.impressions;
    const p2 = b.clicks / b.impressions;
    const p = (a.clicks + b.clicks) / (a.impressions + b.impressions);
    const se = Math.sqrt(p * (1 - p) * (1 / a.impressions + 1 / b.impressions));
    if (!se || Math.abs(p1 - p2) / se < Z_MIN) return null;
    return p1 > p2 ? "a" : "b";
  }
  const hi = Math.max(va, vb);
  const lo = Math.min(va, vb);
  if (lo <= 0 ? hi <= 0 : hi / lo - 1 < REL_MIN) return null;
  const aBetter = KPIS[kpi].higherIsBetter ? va > vb : va < vb;
  return aBetter ? "a" : "b";
}

/** A predictor: for each ad, a score where higher = predicted better. null = no prediction for that ad. */
export type Predictor = Map<string, number | null>;

export type Matchup = { group: string; a: string; b: string; winner: string; loser: string; called: Record<string, "right" | "wrong" | "tie" | "none"> };

export type GroupScore = {
  group: string;
  ads: string[];
  realOrder: string[];
  pairs: number;
  ties: number;
  right: Record<string, number>;
  topPick: Record<string, { pick: string | null; hit: boolean | null; captured: number | null }>;
};

export type BacktestScore = {
  kpi: Kpi;
  groups: GroupScore[];
  matchups: Matchup[];
  totalPairs: number;
  totalTies: number;
  byPredictor: Record<string, { right: number; scored: number; pairwise: number | null; low: number | null; high: number | null; pLuck: number | null; topHits: number; topSets: number; captured: number | null }>;
  randomTop: number | null;
};

/**
 * Scores any number of predictors (PerfX, plain AI, brand pick) against the real results.
 * groups: ad set name → past-ad ids that ran together (only eligible ads).
 */
export function scoreBacktest(input: { kpi: Kpi; groups: Record<string, string[]>; actual: Map<string, AdActual>; predictors: Record<string, Predictor> }): BacktestScore {
  const { kpi, actual, predictors } = input;
  const names = Object.keys(predictors);
  const groups: GroupScore[] = [];
  const matchups: Matchup[] = [];
  for (const [group, idsRaw] of Object.entries(input.groups)) {
    const ids = idsRaw.filter((id) => actual.has(id) && kpiValue(actual.get(id)!, kpi) !== null);
    if (ids.length < 2) continue;
    const dir = KPIS[kpi].higherIsBetter ? 1 : -1;
    const realOrder = [...ids].sort((x, y) => dir * (kpiValue(actual.get(y)!, kpi)! - kpiValue(actual.get(x)!, kpi)!));
    const g: GroupScore = { group, ads: ids, realOrder, pairs: 0, ties: 0, right: Object.fromEntries(names.map((n) => [n, 0])), topPick: {} };
    for (let i = 0; i < ids.length; i++)
      for (let j = i + 1; j < ids.length; j++) {
        const w = realWinner(actual.get(ids[i])!, actual.get(ids[j])!, kpi);
        if (!w) {
          g.ties++;
          continue;
        }
        const winner = w === "a" ? ids[i] : ids[j];
        const loser = w === "a" ? ids[j] : ids[i];
        g.pairs++;
        const called: Matchup["called"] = {};
        for (const n of names) {
          const sw = predictors[n].get(winner);
          const sl = predictors[n].get(loser);
          if (sw === null || sw === undefined || sl === null || sl === undefined) called[n] = "none";
          else if (sw > sl) called[n] = "right";
          else if (sw < sl) called[n] = "wrong";
          else called[n] = "tie";
          // A predicted tie is worth half: it neither found nor missed the winner
          g.right[n] += called[n] === "right" ? 1 : called[n] === "tie" ? 0.5 : 0;
        }
        matchups.push({ group, a: ids[i], b: ids[j], winner, loser, called });
      }
    const best = kpiValue(actual.get(realOrder[0])!, kpi)!;
    for (const n of names) {
      const scored = ids.filter((id) => predictors[n].get(id) !== null && predictors[n].get(id) !== undefined);
      if (scored.length < ids.length) {
        g.topPick[n] = { pick: null, hit: null, captured: null };
        continue;
      }
      const pick = [...ids].sort((x, y) => (predictors[n].get(y) as number) - (predictors[n].get(x) as number))[0];
      const v = kpiValue(actual.get(pick)!, kpi)!;
      const captured = KPIS[kpi].higherIsBetter ? (best > 0 ? v / best : null) : v > 0 ? best / v : null;
      // "Hit" if our pick isn't really worse than the best (a noise-level gap counts as a hit)
      const hit = pick === realOrder[0] || realWinner(actual.get(realOrder[0])!, actual.get(pick)!, kpi) === null;
      g.topPick[n] = { pick, hit, captured };
    }
    groups.push(g);
  }

  return { kpi, groups, matchups, ...summarise(groups, matchups, names) };
}

function summarise(groups: GroupScore[], matchups: Matchup[], names: string[]) {
  const byPredictor: BacktestScore["byPredictor"] = {};
  for (const n of names) {
    const scoredMatchups = matchups.filter((m) => m.called[n] !== "none");
    const right = scoredMatchups.reduce((s, m) => s + (m.called[n] === "right" ? 1 : m.called[n] === "tie" ? 0.5 : 0), 0);
    const scored = scoredMatchups.length;
    const ci = bootstrapCi(groups, matchups, n);
    const tops = groups.map((g) => g.topPick[n]).filter((t) => t && t.hit !== null);
    const caps = tops.map((t) => t.captured).filter((c): c is number => c !== null);
    byPredictor[n] = {
      right,
      scored,
      pairwise: scored ? right / scored : null,
      low: ci?.[0] ?? null,
      high: ci?.[1] ?? null,
      pLuck: scored ? binomTail(Math.round(right), scored) : null,
      topHits: tops.filter((t) => t.hit).length,
      topSets: tops.length,
      captured: caps.length ? caps.reduce((a, b) => a + b, 0) / caps.length : null,
    };
  }
  return {
    byPredictor,
    totalPairs: groups.reduce((s, g) => s + g.pairs, 0),
    totalTies: groups.reduce((s, g) => s + g.ties, 0),
    randomTop: groups.length ? groups.reduce((s, g) => s + 1 / g.ads.length, 0) / groups.length : null,
  };
}

/** Pools several back-tests (any brands, any metric) into one score. Each ad set stays one unit for the range. */
export function combineScores(list: { key: string; score: BacktestScore }[]) {
  const groups: GroupScore[] = [];
  const matchups: Matchup[] = [];
  for (const { key, score } of list) {
    groups.push(...score.groups.map((g) => ({ ...g, group: `${key}|${g.group}` })));
    matchups.push(...score.matchups.map((m) => ({ ...m, group: `${key}|${m.group}` })));
  }
  return { groups, matchups, ...summarise(groups, matchups, Object.keys(PREDICTOR_LABEL)) };
}

/** Chance that a coin flip gets at least k of n matchups right: P(X ≥ k), X ~ Binomial(n, 0.5). */
export function binomTail(k: number, n: number) {
  if (n <= 0) return null;
  let logC = 0; // log C(n, 0)
  let total = 0;
  for (let i = 0; i <= n; i++) {
    if (i > 0) logC += Math.log(n - i + 1) - Math.log(i);
    if (i >= k) total += Math.exp(logC - n * Math.LN2);
  }
  return Math.min(1, total);
}

/**
 * 95% range for pairwise accuracy. Matchups from the same ad set aren't independent, so we re-draw
 * whole ad sets (with replacement) 1,000 times. Fixed seed: the same data always gives the same range.
 */
function bootstrapCi(groups: GroupScore[], matchups: Matchup[], n: string): [number, number] | null {
  const per = groups
    .map((g) => {
      const ms = matchups.filter((m) => m.group === g.group && m.called[n] !== "none");
      return { right: ms.reduce((s, m) => s + (m.called[n] === "right" ? 1 : m.called[n] === "tie" ? 0.5 : 0), 0), scored: ms.length };
    })
    .filter((x) => x.scored > 0);
  if (per.length < 2) return null;
  let seed = 20261129;
  const rand = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
  const stats: number[] = [];
  for (let b = 0; b < 1000; b++) {
    let r = 0;
    let s = 0;
    for (let i = 0; i < per.length; i++) {
      const x = per[Math.floor(rand() * per.length)];
      r += x.right;
      s += x.scored;
    }
    if (s) stats.push(r / s);
  }
  stats.sort((a, b) => a - b);
  return [stats[Math.floor(stats.length * 0.025)], stats[Math.min(stats.length - 1, Math.floor(stats.length * 0.975))]];
}

/** Plain-language verdict against the pass rule. */
export function verdict(s: BacktestScore, opts: { brands?: number } = {}) {
  const px = s.byPredictor.perfx;
  const ai = s.byPredictor.plain_ai;
  if (!px?.scored) return { tone: "gray" as const, text: "No matchups with a clear real winner yet." };
  const lines: string[] = [];
  const bigEnough = s.totalPairs >= PASS.minPairs && s.groups.length >= PASS.minSets && (opts.brands ?? 1) >= PASS.minBrands;
  const beatsCoin = px.pairwise! >= PASS.pairwise && (px.low ?? 0) > 0.5;
  const beatsAi = ai?.pairwise === null || ai?.pairwise === undefined ? null : px.pairwise! - ai.pairwise >= PASS.overPlainAi;
  if (px.pairwise! >= ACCURACY_GOAL && (px.low ?? 0) > 0.5) lines.push(`At or above the ${ACCURACY_GOAL * 100}% goal.`);
  else if (beatsCoin) lines.push(`${Math.round((ACCURACY_GOAL - px.pairwise!) * 100)} points below the ${ACCURACY_GOAL * 100}% goal.`);
  if (beatsCoin && beatsAi) lines.push("PerfX beats a coin flip and plain AI on these ads.");
  else if (beatsCoin && beatsAi === false) lines.push("PerfX beats a coin flip but not plain AI by 5+ points: the simulated audience isn't adding much yet. Fix the population and calibration before building more.");
  else if (beatsCoin) lines.push("PerfX beats a coin flip. Plain-AI baseline not run yet.");
  else if (px.pairwise! >= PASS.pairwise) lines.push("60%+ right, but with this few matchups that could still be luck.");
  else if (px.pairwise! <= 0.55) lines.push("At or near coin-flip level. Check the data first (mixed ad sets, noisy ads), then the prompts.");
  else lines.push("Above a coin flip, but below the 60% bar.");
  if (!bigEnough) lines.push(`Not proof yet: the bar is ${PASS.minPairs}+ matchups from ${PASS.minSets}+ ad sets across ${PASS.minBrands}+ brands (here: ${s.totalPairs} from ${s.groups.length}${opts.brands ? ` across ${opts.brands}` : ""}).`);
  const tone = beatsCoin && beatsAi !== false && bigEnough ? ("green" as const) : beatsCoin ? ("indigo" as const) : ("amber" as const);
  return { tone, text: lines.join(" ") };
}

/** Saved on simulations.backtest (migration 0027). */
export type BacktestMeta = {
  version: 1;
  kpi: Kpi;
  /** Missing = "adset" (back-tests before 29 Nov 2026, 10 am). */
  grouping?: Grouping;
  /** ad set → past-ad ids (eligible ads only) */
  groups: Record<string, string[]>;
  /** Real results snapshot at start (merged rows), keyed by past-ad id. Never shown to the audience. */
  actual: Record<string, AdActual>;
  /** ad set → past-ad id of the ad the brand expected to win (from the pre-launch brief / approval) */
  brand_picks?: Record<string, string>;
  excluded?: { adName: string; group: string; reason: string }[];
  /** Locked when the run starts: predictions are made before anyone looks at the scorecard. */
  locked_at: string;
  baseline?: {
    status: "running" | "done" | "failed";
    model?: string;
    runs?: number;
    /** past-ad id → average rank position within its ad set (1 = predicted best) */
    avg_rank?: Record<string, number>;
    cost_inr?: number;
    error?: string;
    finished_at?: string;
  };
};

/** Builds the scorecard for one back-test from what's saved: the snapshot, the PerfX scores and the baselines. */
export function scoreFromMeta(meta: BacktestMeta, options: { id: string; past_ad_id: string | null }[], results: { option_id: string; score: number | string }[]) {
  const actual = new Map(Object.entries(meta.actual ?? {}));
  const pastByOption = new Map(options.map((o) => [o.id, o.past_ad_id]));
  const perfx: Predictor = new Map();
  for (const r of results) {
    const pid = pastByOption.get(r.option_id);
    if (pid) perfx.set(pid, Number(r.score));
  }
  const plainAi: Predictor = new Map();
  for (const [pid, rank] of Object.entries(meta.baseline?.avg_rank ?? {})) plainAi.set(pid, -rank);
  const brand: Predictor = new Map();
  for (const [g, ids] of Object.entries(meta.groups)) {
    const pick = meta.brand_picks?.[g];
    if (pick) for (const id of ids) brand.set(id, id === pick ? 1 : 0);
  }
  return scoreBacktest({ kpi: meta.kpi, groups: meta.groups, actual, predictors: { perfx, plain_ai: plainAi, brand_pick: brand } });
}

export const PREDICTOR_LABEL: Record<string, string> = { perfx: "PerfX", plain_ai: "Plain AI (no audience)", brand_pick: "Brand's own pick" };

/**
 * B19 (29 Nov 2026): which kinds of ads PerfX misreads. For every tag value (e.g. offer = "% off"), look at the
 * matchups where only one of the two ads has it, and count how often PerfX got those right, and whether it
 * over-rated the ad with that value (said it would win, it lost) or under-rated it. Small counts are noise.
 */
export type MissPattern = { key: string; value: string; n: number; right: number; overrated: number; underrated: number; accuracy: number };

export function missPatterns(matchups: Matchup[], tagsByPast: Map<string, Record<string, unknown>>, keys: string[], minN = 3): MissPattern[] {
  const norm = (v: unknown): string[] =>
    v === null || v === undefined || v === "" || v === "unknown"
      ? []
      : (Array.isArray(v) ? v : [v]).map((x) => String(x).trim().toLowerCase()).filter((x) => x && x !== "unknown");
  const acc = new Map<string, MissPattern>();
  for (const m of matchups) {
    const c = m.called.perfx;
    if (c === "none" || c === undefined) continue;
    const tw = tagsByPast.get(m.winner) ?? {};
    const tl = tagsByPast.get(m.loser) ?? {};
    for (const key of keys) {
      const vw = new Set(norm(tw[key]));
      const vl = new Set(norm(tl[key]));
      for (const v of new Set([...vw, ...vl])) {
        if (vw.has(v) && vl.has(v)) continue; // both ads have it: this matchup says nothing about the value
        const id = `${key}␟${v}`;
        const row = acc.get(id) ?? { key, value: v, n: 0, right: 0, overrated: 0, underrated: 0, accuracy: 0 };
        row.n++;
        if (c === "right") row.right++;
        else if (c === "tie") row.right += 0.5;
        // Wrong call: if the ad with this value is the real loser, PerfX over-rated it; if it's the real winner, under-rated
        else if (vl.has(v)) row.overrated++;
        else row.underrated++;
        acc.set(id, row);
      }
    }
  }
  return [...acc.values()]
    .filter((r) => r.n >= minN)
    .map((r) => ({ ...r, accuracy: r.right / r.n }))
    .sort((a, b) => a.accuracy - b.accuracy || b.n - a.n);
}

export function groupingOf(meta: BacktestMeta | null | undefined): Grouping {
  return meta?.grouping === "campaign" ? "campaign" : "adset";
}
