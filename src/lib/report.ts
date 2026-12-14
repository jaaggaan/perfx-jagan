import type { ResultRow } from "@/components/results-view";

/** Plain-number report for one simulation: counts of people at each step, plus takeaways with numbers. */

export const FUNNEL = [
  { key: "n", label: "Saw the ad" },
  { key: "stop_rate", label: "Stopped scrolling" },
  { key: "watch_rate", label: "Watched / read" },
  { key: "click_rate", label: "Would click" },
  { key: "cart_rate", label: "Would add to cart" },
  { key: "buy_rate", label: "Would buy" },
] as const;

export type FunnelCounts = { n: number; stopped: number; watched: number; clicked: number; carted: number; bought: number };

export function counts(r: Pick<ResultRow, "n" | "stop_rate" | "watch_rate" | "click_rate" | "cart_rate" | "buy_rate">): FunnelCounts {
  const n = Number(r.n);
  const c = (x: number) => Math.round(Number(x) * n);
  return { n, stopped: c(r.stop_rate), watched: c(r.watch_rate), clicked: c(r.click_rate), carted: c(r.cart_rate), bought: c(r.buy_rate) };
}

const p = (x: number) => `${Math.round(x * 100)}%`;
const p1 = (x: number) => `${(x * 100).toFixed(1)}%`;

const SEG_LABEL: Record<string, string> = {
  female: "women", male: "men", tier1: "Tier 1 cities", tier2: "Tier 2 cities", tier3: "Tier 3 towns", rural: "rural areas",
  metro: "metros", low: "price-sensitive buyers", medium: "mid price-sensitivity buyers", high: "very price-sensitive buyers",
};
const segName = (key: string, v: string) => {
  if (key === "price_sensitivity") return SEG_LABEL[v] ?? `${v} price sensitivity`;
  const k = v.toLowerCase().replace(/[\s_-]/g, "");
  if (/^tier[123]$/.test(k)) return SEG_LABEL[k];
  return SEG_LABEL[k] ?? v.replace(/_/g, " ");
};
const clicks = (n: number) => `${n} click${n === 1 ? "" : "s"}`;
const STATE_LABEL: Record<string, string> = { cold: "new to the brand", warm: "know the brand", past_buyer: "past buyers" };

export type Takeaway = { tone: "good" | "bad" | "info"; text: string };

/** Smallest group a group-vs-group takeaway may rest on. 🔴 (8 Dec 2026) */
const MIN_GROUP = 30;
/** Fewest clicks across both groups before a click-rate gap is worth saying. 🔴 */
const MIN_CLICKS = 5;

/**
 * Is the click-rate gap between two groups more than noise? Needs enough clicks in total and a two-proportion
 * z-test at 95% (|z| ≥ 1.96). Example it blocks (8 Dec 2026 test): 3 of 88 vs 0 of 50 (z ≈ 1.3).
 */
function realGap(a: { n: number; rate: number }, b: { n: number; rate: number }) {
  const ca = a.rate * a.n, cb = b.rate * b.n;
  if (ca + cb < MIN_CLICKS || a.n <= 0 || b.n <= 0) return false;
  const pooled = (ca + cb) / (a.n + b.n);
  const se = Math.sqrt(pooled * (1 - pooled) * (1 / a.n + 1 / b.n));
  return se > 0 && Math.abs(a.rate - b.rate) / se >= 1.96;
}

export function takeaways(results: ResultRow[], labelOf: (id: string) => string, blindPickId: string | null): Takeaway[] {
  if (!results.length) return [];
  const out: Takeaway[] = [];
  const [top, second] = results;
  const last = results[results.length - 1];
  const t = counts(top);

  // 1. Winner and margin. With no firm "yes, I'd click" answers (common for B2B), the ranking comes from the
  // 0–100 chances, so say that instead of "0 of 100 would click", which reads like the test failed.
  if (second && t.clicked === 0) {
    const [a, b, level] = scorePair(Number(top.score), Number(second.score));
    const lead = level
      ? `${labelOf(top.option_id)} and ${labelOf(second.option_id)} are level on overall score (${a}/100 each)`
      : `${labelOf(top.option_id)} won on overall score (${a}/100 vs ${b} for ${labelOf(second.option_id)})`;
    out.push({
      tone: "good",
      text: `${lead}. Nobody gave a firm yes to clicking any ad, so the ranking comes from how likely people said they were to stop, keep watching and click.`,
    });
  } else if (second) {
    const s = counts(second);
    const ratio = s.clicked ? t.clicked / s.clicked : null;
    out.push({
      tone: "good",
      text: `${labelOf(top.option_id)} won: ${t.clicked} of ${t.n} people would click (${p1(top.click_rate)}), vs ${s.clicked} for ${labelOf(second.option_id)}${ratio && ratio >= 1.2 ? `, about ${ratio.toFixed(1)}× more` : ratio === null && t.clicked ? ", which got no clicks" : ""}.`,
    });
  } else out.push({ tone: "good", text: `${labelOf(top.option_id)}: ${t.clicked} of ${t.n} people would click (${p1(top.click_rate)}).` });

  // 2. How sure
  if (top.win_chance !== null && top.win_chance !== undefined) {
    const w = Number(top.win_chance);
    out.push({
      tone: w >= 0.8 ? "good" : "info",
      text: w >= 0.95 ? `Clear winner: it came first in ${p(w)} of 400 re-draws of the audience.` : w >= 0.8 ? `Likely winner: first in ${p(w)} of 400 re-draws. A close #2 could still win live.` : `Close race: the winner came first in only ${p(w)} of re-draws. Test the top ${Math.min(3, results.length)} live before choosing.`,
    });
  } else out.push({ tone: "bad", text: "Too few people reacted to call a winner. The ads may not suit this audience." });

  // 3. Where the winner loses people
  const steps = [
    { from: "saw it", to: "stopped scrolling", a: t.n, b: t.stopped },
    { from: "stopped", to: "kept watching", a: t.stopped, b: t.watched },
    { from: "watched", to: "would click", a: t.watched, b: t.clicked },
  ].filter((x) => x.a > 0);
  const worst = steps.sort((x, y) => x.b / x.a - y.b / y.a)[0];
  if (worst) out.push({ tone: "info", text: `Biggest drop for the winner: of ${worst.a} who ${worst.from}, only ${worst.b} ${worst.to} (${p(worst.b / worst.a)}). Fix this step first.` });

  // 4. Best and worst segment for the winner. Shown only when the gap is real (see realGap), so a few clicks
  // in one group of 88 don't turn into a finding.
  const segs: { name: string; n: number; rate: number }[] = [];
  for (const [key, vals] of Object.entries(top.segments ?? {}))
    for (const [v, s] of Object.entries(vals ?? {})) if (Number(s.n) >= MIN_GROUP && v !== "unknown") segs.push({ name: segName(key, v), n: Number(s.n), rate: Number(s.click_rate) });
  if (segs.length >= 2) {
    segs.sort((a, b) => b.rate - a.rate);
    const hi = segs[0], lo = segs[segs.length - 1];
    if (realGap(hi, lo)) out.push({ tone: "info", text: `Winner works best with ${hi.name} (${Math.round(hi.rate * hi.n)} of ${hi.n} would click, ${p(hi.rate)}) and least with ${lo.name} (${p(lo.rate)}).` });
  }

  // 5. Brand relationship (same rule: both groups big enough and a real gap)
  const bs = top.by_brand_state ?? {};
  const cold = bs.cold, past = bs.past_buyer ?? bs.warm;
  if (cold && past) {
    const c = { n: Number(cold.n), rate: Number(cold.click_rate) };
    const w = { n: Number(past.n), rate: Number(past.click_rate) };
    if (c.n >= MIN_GROUP && w.n >= MIN_GROUP && realGap(c, w)) {
      const pastKey = bs.past_buyer ? "past_buyer" : "warm";
      out.push({ tone: "info", text: `People ${STATE_LABEL[pastKey]} clicked ${p(w.rate)} vs ${p(c.rate)} for people ${STATE_LABEL.cold}.` });
    }
  }

  // 6. Weakest ad
  if (results.length > 1) {
    const l = counts(last);
    out.push({ tone: "bad", text: `${labelOf(last.option_id)} came last: ${l.stopped} of ${l.n} stopped scrolling and ${l.clicked} would click. Drop it or rework the opening.` });
  }

  // 7. Your pick
  if (blindPickId) {
    const mine = results.find((r) => r.option_id === blindPickId);
    if (mine) out.push({ tone: mine.rank === 1 ? "good" : "info", text: mine.rank === 1 ? "Your pick matched the audience's winner." : `Your pick, ${labelOf(mine.option_id)}, came #${mine.rank} of ${results.length} (${clicks(counts(mine).clicked)} vs ${t.clicked} for the winner).` });
  }
  return out;
}

/** One line for the brand-level report table. */
export function headline(results: ResultRow[], labelOf: (id: string) => string) {
  const [top, second] = results;
  if (!top) return null;
  const t = counts(top);
  const s = second ? counts(second) : null;
  return {
    winner: labelOf(top.option_id),
    clicks: t.clicked,
    n: t.n,
    clickRate: Number(top.click_rate),
    lead: s && s.clicked ? t.clicked / s.clicked : null,
    winChance: top.win_chance === null || top.win_chance === undefined ? null : Number(top.win_chance),
  };
}

/**
 * Two scores for side-by-side text. If they look the same at the normal precision ("12.8 vs 12.8"), show two
 * decimals; if they are still equal, the third value says they are level.
 */
function scorePair(a: number, b: number): [string, string, boolean] {
  const sa = oneDp(a);
  const sb = oneDp(b);
  if (sa !== sb) return [sa, sb, false];
  const ta = a.toFixed(2);
  const tb = b.toFixed(2);
  return ta === tb ? [sa, sb, true] : [ta, tb, false];
}

/** Same rule as the results page: one decimal below 20. */
function oneDp(v: number) {
  return v < 20 ? (Math.round(v * 10) / 10).toFixed(1) : String(Math.round(v));
}
