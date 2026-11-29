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

export function takeaways(results: ResultRow[], labelOf: (id: string) => string, blindPickId: string | null): Takeaway[] {
  if (!results.length) return [];
  const out: Takeaway[] = [];
  const [top, second] = results;
  const last = results[results.length - 1];
  const t = counts(top);

  // 1. Winner and margin. With no firm "yes, I'd click" answers (common for B2B), the ranking comes from the
  // 0–100 chances, so say that instead of "0 of 100 would click", which reads like the test failed.
  if (second && t.clicked === 0) {
    out.push({
      tone: "good",
      text: `${labelOf(top.option_id)} won on overall score (${oneDp(Number(top.score))}/100 vs ${oneDp(Number(second.score))}). Nobody gave a firm yes to clicking any ad, so the ranking comes from how likely people said they were to stop, keep watching and click.`,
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

  // 4. Best and worst segment for the winner (groups of 20+)
  const segs: { name: string; n: number; rate: number }[] = [];
  for (const [key, vals] of Object.entries(top.segments ?? {}))
    for (const [v, s] of Object.entries(vals ?? {})) if (Number(s.n) >= 20 && v !== "unknown") segs.push({ name: segName(key, v), n: Number(s.n), rate: Number(s.click_rate) });
  if (segs.length >= 2) {
    segs.sort((a, b) => b.rate - a.rate);
    const hi = segs[0], lo = segs[segs.length - 1];
    if (hi.rate > lo.rate) out.push({ tone: "info", text: `Winner works best with ${hi.name} (${Math.round(hi.rate * hi.n)} of ${hi.n} would click, ${p(hi.rate)}) and least with ${lo.name} (${p(lo.rate)}).` });
  }

  // 5. Brand relationship
  const bs = top.by_brand_state ?? {};
  const cold = bs.cold, past = bs.past_buyer ?? bs.warm;
  if (cold && past && Number(cold.n) >= 20 && Number(past.n) >= 10) {
    const pastKey = bs.past_buyer ? "past_buyer" : "warm";
    out.push({ tone: "info", text: `People ${STATE_LABEL[pastKey]} clicked ${p(Number(past.click_rate))} vs ${p(Number(cold.click_rate))} for people ${STATE_LABEL.cold}.` });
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

/** Same rule as the results page: one decimal below 20. */
function oneDp(v: number) {
  return v < 20 ? (Math.round(v * 10) / 10).toFixed(1) : String(Math.round(v));
}
