/**
 * PerfX scoring v0.3 — pure functions, no database or network.
 *
 * v0.3 (18 Nov 2026): each viewer also gives a 0–100 chance for stop, keep watching and tap. Stage scores use
 * those chances when present (a 45-vs-55 person no longer flips between yes and no on a re-run), and fall back to
 * the yes/no answers for older runs. Research on LLM survey simulation finds lowering randomness (temperature)
 * makes answers LESS realistic, so we remove coin-flip noise this way instead.
 *
 * How an option is scored (all stage scores 0–100):
 *   Stop  = % of people who stopped scrolling          (like "thumb-stop rate")
 *   Hold  = % of stoppers who kept watching            (like "hold rate")
 *   Click = % of watchers who clicked                  (like CTR on engaged views)
 *   Buy   = purchase intent of watchers, from their own words (SSR-style, see ssrDistribution)
 * Overall = weighted geometric mean of the four, weights set by the campaign goal.
 * With equal weights the order is exactly the full funnel (stop × hold × click × buy),
 * i.e. "expected buyers per view" — the way a real funnel multiplies.
 */

export type StageKey = "stop" | "hold" | "click" | "buy";
export type StageScores = Record<StageKey, number>; // 0..100
export const STAGE_KEYS: StageKey[] = ["stop", "hold", "click", "buy"];

export const SCORING_VERSION = "score-0.4"; // 0.4 (8 Dec 2026): buy stage falls back to the 0–100 buy chance before yes/no answers

/** DRAFT goal weights (🔴 Claude's proposal, 15 Nov 2026 — for founder review). Each row sums to 1. */
export const GOAL_WEIGHTS: Record<string, Record<StageKey, number>> = {
  // Full funnel: rank = expected buyers per view.
  pick_winner: { stop: 0.25, hold: 0.25, click: 0.25, buy: 0.25 },
  // Testing a message/angle: does it grab, hold and pull a click? Buying depends more on product/price.
  test_angle: { stop: 0.3, hold: 0.3, click: 0.3, buy: 0.1 },
  // Testing an offer: the offer mainly moves click and buy.
  test_offer: { stop: 0.15, hold: 0.15, click: 0.3, buy: 0.4 },
  // Lead ads (16 Nov 2026, founder: form-fill replaces buy). Last stage = would submit the lead form. 🔴 weights for review.
  get_leads: { stop: 0.2, hold: 0.15, click: 0.25, buy: 0.4 },
  // Back-tests compare with real CTR (clicks / impressions = stop × hold × click), so buy is left out.
  backtest: { stop: 1 / 3, hold: 1 / 3, click: 1 / 3, buy: 0 },
};

export function weightsFor(goal: string) {
  return GOAL_WEIGHTS[goal] ?? GOAL_WEIGHTS.pick_winner;
}

/** A stage at 0 would zero the whole score; floor it so options can still be ordered. */
const FLOOR = 0.005;

export function overallScore(s: StageScores, w: Record<StageKey, number>) {
  let logSum = 0;
  for (const k of ["stop", "hold", "click", "buy"] as StageKey[]) {
    if (!w[k]) continue;
    logSum += w[k] * Math.log(Math.max(s[k] / 100, FLOOR));
  }
  return 100 * Math.exp(logSum);
}

// ───────────────────────── SSR-style purchase intent ─────────────────────────
// Method: Maier et al. 2025, "LLMs reproduce human purchase intent via semantic similarity
// elicitation of Likert ratings" (arXiv 2510.08338). The persona answers in free text; we compare
// that text with reference answers for each point of a 1–5 scale and turn the similarities into
// a probability spread over 1–5. Several reference sets are averaged.

export const SSR_ANCHOR_SETS: string[][] = [
  [
    "I definitely won't buy this. Not interested at all.",
    "I probably won't buy this. It doesn't really appeal to me.",
    "I'm not sure. I might or might not buy this.",
    "I'll probably buy this. It looks good to me.",
    "I'm definitely going to buy this. I want it.",
  ],
  [
    "No way, this is not for me.",
    "Unlikely. I'd skip it.",
    "Maybe. I'd have to think about it or check more.",
    "Quite likely. I'd seriously consider ordering it.",
    "Yes, I'd order it right away.",
  ],
  [
    "Zero chance I'd spend money on this.",
    "Low chance, it doesn't convince me.",
    "Fifty-fifty, depends on price and reviews.",
    "Good chance I'd buy it soon.",
    "I'm buying it, no doubt.",
  ],
];

/** Reference answers for lead ads: would they share name + phone in an instant form? */
export const SSR_LEAD_ANCHOR_SETS: string[][] = [
  [
    "I definitely won't share my number for this. Not interested.",
    "I probably won't fill the form. It doesn't really appeal to me.",
    "I'm not sure. I might fill it or might not.",
    "I'll probably fill in my details to know more.",
    "I'm definitely filling the form right now.",
  ],
  [
    "No way I'm giving my phone number for this.",
    "Unlikely. I'd skip the form.",
    "Maybe, if they don't spam me with calls.",
    "Quite likely. I'd leave my details for a callback.",
    "Yes, I'd sign up straight away.",
  ],
  [
    "Zero chance I'd sign up.",
    "Low chance, it doesn't convince me to share details.",
    "Fifty-fifty, depends on what they offer and if it's genuine.",
    "Good chance I'd submit the form today.",
    "Signing up for sure, no doubt.",
  ],
];

export function cosine(a: number[], b: number[]) {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
}

const SSR_EPSILON = 0.01;

/** One reference set: p_k ∝ sim_k − min(sim) (+ε on the minimum so it isn't exactly 0). */
function distFromSims(sims: number[]) {
  const min = Math.min(...sims);
  const raw = sims.map((s) => s - min);
  const iMin = sims.indexOf(min);
  raw[iMin] += SSR_EPSILON;
  const total = raw.reduce((a, b) => a + b, 0);
  return raw.map((r) => r / total);
}

/** Averaged distribution over 1..5 for one response embedding. anchorEmb[set][point] */
export function ssrDistribution(response: number[], anchorEmb: number[][][]) {
  const acc = [0, 0, 0, 0, 0];
  for (const set of anchorEmb) {
    const d = distFromSims(set.map((a) => cosine(response, a)));
    for (let k = 0; k < 5; k++) acc[k] += d[k] / anchorEmb.length;
  }
  return acc;
}

/** Expected value on 1..5 mapped to 0..1. */
export function intentScore(dist: number[]) {
  const ev = dist.reduce((s, p, k) => s + p * (k + 1), 0);
  return (ev - 1) / 4;
}

// ───────────────────────── Per-option stats ─────────────────────────

export type ScoredReaction = {
  stopped: boolean;
  watched: boolean;
  clicked: boolean;
  carted: boolean;
  bought: boolean;
  intent_score: number | null;
  /** Meta-style delivery weight; 1 (or missing) = everyone counts the same. */
  w?: number | null;
  /** 0..1 chances (scoring v0.3): stop; keep watching if stopped; tap if watching. Null on older runs. */
  p_stop?: number | null;
  p_hold?: number | null;
  p_click?: number | null;
  /** 0..1 chance to buy (or submit the lead form) IF they tapped (react-0.8). Null on older runs. */
  p_buy?: number | null;
};

const isNum = (x: unknown) => x !== null && x !== undefined && Number.isFinite(Number(x));
const hasChances = (r: ScoredReaction) => [r.p_stop, r.p_hold, r.p_click].every(isNum);

/** Where the buy stage came from: SSR text matching, the 0–100 buy chance (score-0.4), or yes/no answers. */
export type BuySource = "ssr" | "chance" | "ladder";

export function stageScores(rs: ScoredReaction[], weighted = false): { scores: StageScores; buySource: BuySource } {
  const wt = (r: ScoredReaction) => (weighted ? Math.max(0, Number(r.w ?? 1)) : 1);
  const sum = (xs: ScoredReaction[]) => xs.reduce((s, r) => s + wt(r), 0);
  const all = sum(rs);
  const stopped = rs.filter((r) => r.stopped);
  const watched = rs.filter((r) => r.watched);
  const clicked = rs.filter((r) => r.clicked);
  const withIntent = watched.filter((r) => r.intent_score !== null && r.intent_score !== undefined);

  let buy: number;
  let buySource: BuySource;
  if (withIntent.length) {
    const den = sum(withIntent);
    buy = den ? withIntent.reduce((s, r) => s + wt(r) * Number(r.intent_score), 0) / den : 0;
    buySource = "ssr";
  } else if (rs.some((r) => hasChances(r) && isNum(r.p_buy))) {
    // score-0.4 fallback when SSR is unavailable: expected buyers per expected clicker, from people's chances
    // (the yes/no ladder below gave ~0 because almost nobody "bought" outright; sensitivity test, 29 Nov 2026).
    // Uses the reactions that carry a buy chance (a run can mix replies with and without one).
    let eClick = 0, eBuy = 0;
    for (const r of rs) {
      if (!hasChances(r) || !isNum(r.p_buy)) continue;
      const c = wt(r) * Number(r.p_stop) * Number(r.p_hold) * Number(r.p_click);
      eClick += c;
      eBuy += c * Number(r.p_buy);
    }
    buy = eClick ? eBuy / eClick : 0;
    buySource = "chance";
  } else {
    // Fallback when the text-similarity step was unavailable: share of clickers who bought.
    const den = sum(clicked);
    buy = den ? sum(clicked.filter((r) => r.bought)) / den : 0;
    buySource = "ladder";
  }
  // Scoring v0.3: use the 0–100 chances when every reaction has them (expected funnel instead of yes/no counts)
  if (rs.length && rs.every(hasChances)) {
    let eStop = 0, eWatch = 0, eClick = 0;
    for (const r of rs) {
      const a = wt(r) * Number(r.p_stop);
      eStop += a;
      eWatch += a * Number(r.p_hold);
      eClick += a * Number(r.p_hold) * Number(r.p_click);
    }
    return {
      scores: {
        stop: all ? (100 * eStop) / all : 0,
        hold: eStop ? (100 * eWatch) / eStop : 0,
        click: eWatch ? (100 * eClick) / eWatch : 0,
        buy: 100 * buy,
      },
      buySource,
    };
  }
  const sStop = sum(stopped);
  const sWatch = sum(watched);
  return {
    scores: {
      stop: all ? (100 * sStop) / all : 0,
      hold: sStop ? (100 * sWatch) / sStop : 0,
      click: sWatch ? (100 * sum(clicked)) / sWatch : 0,
      buy: 100 * buy,
    },
    buySource,
  };
}

/** Deterministic random numbers, so re-aggregating gives the same ranges. */
export function makeRng(seed = 7) {
  let s = seed;
  return () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
}

export type StageRange = { low: number; high: number };
/** stages (B15, 29 Nov 2026): 90% range per stage from the same re-draws, used to crown stage winners. */
export type BootstrapOut = { low: number; high: number; winChance: number; stages: Record<StageKey, StageRange> };

/**
 * Re-samples each option's reactions (with replacement) many times.
 * Gives a 90% range for each option's overall score and how often each option comes out #1.
 */
export function bootstrapOverall(groups: ScoredReaction[][], w: Record<StageKey, number>, iterations = 400, weighted = false): BootstrapOut[] {
  const rnd = makeRng(11);
  const samples: number[][] = groups.map(() => []);
  const stageSamples: Record<StageKey, number[]>[] = groups.map(() => ({ stop: [], hold: [], click: [], buy: [] }));
  const wins = groups.map(() => 0);
  for (let b = 0; b < iterations; b++) {
    let best = -1;
    let bestIdx = -1;
    groups.forEach((rs, i) => {
      if (!rs.length) {
        samples[i].push(0);
        return;
      }
      const draw: ScoredReaction[] = new Array(rs.length);
      for (let j = 0; j < rs.length; j++) draw[j] = rs[Math.floor(rnd() * rs.length)];
      const st = stageScores(draw, weighted).scores;
      const v = overallScore(st, w);
      samples[i].push(v);
      for (const k of STAGE_KEYS) stageSamples[i][k].push(st[k]);
      if (v > best) {
        best = v;
        bestIdx = i;
      }
    });
    if (bestIdx >= 0) wins[bestIdx]++;
  }
  const range = (xs: number[]): StageRange => {
    const s = [...xs].sort((a, b) => a - b);
    return { low: s.length ? s[Math.floor(0.05 * s.length)] : 0, high: s.length ? s[Math.min(s.length - 1, Math.floor(0.95 * s.length))] : 0 };
  };
  return samples.map((xs, i) => ({
    ...range(xs),
    winChance: wins[i] / iterations,
    stages: Object.fromEntries(STAGE_KEYS.map((k) => [k, range(stageSamples[i][k])])) as Record<StageKey, StageRange>,
  }));
}

/**
 * 🔴 Draft thresholds. Confidence needs BOTH a narrow range and a clear lead:
 * a tiny range on near-zero scores is not confidence.
 */
export function confidenceLabel(low: number, high: number, winChance = 1): "high" | "medium" | "low" {
  const width = high - low;
  if (width <= 8 && winChance >= 0.8) return "high";
  if (width <= 16 && winChance >= 0.6) return "medium";
  return "low";
}

export function meanDist(dists: number[][]) {
  if (!dists.length) return null;
  const acc = [0, 0, 0, 0, 0];
  for (const d of dists) for (let k = 0; k < 5; k++) acc[k] += d[k] / dists.length;
  return acc;
}

/**
 * When a person reacted to the same ad more than once (Deep: 2 answers each), average them into one reaction,
 * so re-sampling treats people (not answers) as the unit and ranges aren't falsely narrow.
 */
export function collapseByPerson<T extends ScoredReaction & { persona_id: string }>(rs: T[]): T[] {
  const by = new Map<string, T[]>();
  for (const r of rs) (by.get(r.persona_id) ?? by.set(r.persona_id, []).get(r.persona_id)!).push(r);
  const out: T[] = [];
  for (const xs of by.values()) {
    if (xs.length === 1) {
      out.push(xs[0]);
      continue;
    }
    const mean = (f: (r: T) => number | null | undefined) => {
      const v = xs.map(f).filter((x): x is number => x !== null && x !== undefined && Number.isFinite(Number(x))).map(Number);
      return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
    };
    const share = (f: (r: T) => boolean) => xs.filter(f).length / xs.length >= 0.5;
    out.push({
      ...xs[0],
      stopped: share((r) => r.stopped),
      watched: share((r) => r.watched),
      clicked: share((r) => r.clicked),
      carted: share((r) => r.carted),
      bought: share((r) => r.bought),
      intent_score: mean((r) => r.intent_score),
      p_stop: mean((r) => r.p_stop),
      p_hold: mean((r) => r.p_hold),
      p_click: mean((r) => r.p_click),
      p_buy: mean((r) => r.p_buy),
    });
  }
  return out;
}
