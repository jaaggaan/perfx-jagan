import { Thumb } from "@/components/thumb";
import { Badge, pct } from "@/components/ui";
import { weightsFor, type StageKey } from "@/lib/engine/scoring";
import { describeTarget, type Target } from "@/lib/engine/audience";
import { SECTORS, isSector } from "@/lib/personas/sectors";
import { CAMPAIGN_TYPES } from "@/lib/config";
import { hasSignal } from "@/lib/signal";

/** 🔴 Segment splits smaller than this are noise; hidden (industry norm ~100 per group for B2C). */
const MIN_SEGMENT_N = 100;

export type ResultRow = {
  id: string;
  option_id: string;
  rank: number;
  n: number;
  score: number;
  score_low: number | null;
  score_high: number | null;
  win_chance: number | null;
  confidence: "high" | "medium" | "low" | null;
  stage_scores: Record<StageKey, number> | null;
  buy_source: "ssr" | "chance" | "ladder" | null;
  intent_dist: number[] | null;
  stop_rate: number;
  watch_rate: number;
  click_rate: number;
  click_low: number;
  click_high: number;
  cart_rate: number;
  buy_rate: number;
  top_reasons: { kind: string; text: string }[];
  segments: Record<string, Record<string, { n: number; click_rate: number }>>;
  diagnosis: { verdict?: string; won_because?: string[]; lost_because?: string[]; weakest_stage?: StageKey; fix?: string } | null;
  diagnosis_status: string | null;
  delivered_score?: number | null;
  by_brand_state?: Record<string, { n: number; click_rate: number }> | null;
  first_impression?: { n: number; buckets: { key: string; share: number }[]; examples: string[] } | null;
  understood_rate?: number | null;
  /** 90% range per stage (migration 0028). Missing on older runs. */
  stage_ranges?: Record<StageKey, { low: number; high: number }> | null;
};

/** 🔴 #1 must come out on top in at least this share of the 400 audience re-draws to be called a winner. */
export const WIN_CALL = 0.8;
/** Same as MIN_WIN_CHANCE in config.ts (kept here so this client file doesn't import server settings). */
const MIN_WIN_CHANCE = 0.5;

/**
 * Could the order between #1 and #2 flip with a different group of people?
 * 29 Nov 2026: decided by how often #1 wins the re-draws (a head-to-head test), not by whether the two ads'
 * own ranges touch. Touching ranges are too strict: #1 can win 96% of re-draws while its range still meets #2's.
 * Range overlap is only the fallback for older runs without a win chance.
 */
export function tooCloseToCall(results: ResultRow[]) {
  const [a, b] = results;
  if (!a || !b) return false;
  if (a.win_chance !== null && a.win_chance !== undefined) return Number(a.win_chance) < WIN_CALL;
  if (a.score_low === null || b.score_high === null) return false;
  return Number(b.score_high) >= Number(a.score_low);
}

const CONF_HELP =
  "Confidence = would this score hold with a different group of simulated people (from re-drawing the audience 400 times). High: range of 8 points or less; medium: 16 or less. It is not proof the ad will win on Meta; the back-test and ledger show that.";

export type ThumbInfo = { url?: string; kind: string; name: string };

const STAGES: { key: StageKey; label: string; hint: string }[] = [
  { key: "stop", label: "Stop", hint: "% who stopped scrolling" },
  { key: "hold", label: "Hold", hint: "% of stoppers who kept watching" },
  { key: "click", label: "Click", hint: "% of watchers who clicked" },
  { key: "buy", label: "Buy intent", hint: "How much watchers want to buy, from their own words" },
];

const CONF_TONE = { high: "green", medium: "amber", low: "red" } as const;
const STAGE_COLOR: Record<StageKey, string> = { stop: "bg-cyan", hold: "bg-gradient-to-r from-cyan to-violet", click: "bg-violet", buy: "bg-lime" };
/** Scores 0–100. Below 20, one decimal (29 Nov 2026): low scores were all showing as "7", hiding real gaps. */
export function scoreText(x: number | null | undefined) {
  if (x === null || x === undefined || !Number.isFinite(Number(x))) return "–";
  const v = Number(x);
  return v < 20 ? (Math.round(v * 10) / 10).toFixed(1) : Math.round(v).toString();
}
const n0 = scoreText;
/** A neighbouring ad shows the same score ("12.8" and "12.8")? Then show two decimals so the order is visible. */
function tieAwareScore(x: number | null | undefined, neighbours: (number | null | undefined)[]) {
  const s = scoreText(x);
  if (s === "–" || !neighbours.some((n) => n !== null && n !== undefined && scoreText(n) === s)) return s;
  return Number(x).toFixed(2);
}

export function ScoringNote({ goal, internal = false }: { goal: string; internal?: boolean }) {
  const w = weightsFor(goal);
  return (
    <p className="text-xs leading-relaxed text-stone-500">
      <strong className="text-stone-700">How to read this.</strong> Each ad gets four stage scores (0–100): Stop, Hold, Click and Buy intent. Buy intent
      comes from what each simulated viewer said, in their own words, about buying. The overall score combines the stages the way a real funnel does,
      tuned to this goal. Every ad is shown to the same people from your target audience, and everyone counts equally. Range shows how much the score
      moves if we re-draw the audience; confidence comes from how tight that range is (it tells you the result is steady, not that it will
      come true on Meta). If the top ad comes out first in fewer than 80% of 400 re-draws of the audience, we say it is too close to call. Stage scores are average chances (e.g. Click 9 = people put their chance of clicking at about 9 in 100), so they can be above zero even when nobody gave a firm yes. &ldquo;First impression&rdquo; is what simulated viewers say
      caught their eye first: a guide, not eye-tracking. These are simulated rankings, not live results.
      {internal ? (
        <span className="mt-1 block font-mono text-[11px] text-stone-400">
          Team only · weights stop {Math.round(w.stop * 100)} / hold {Math.round(w.hold * 100)} / click {Math.round(w.click * 100)} / buy {Math.round(w.buy * 100)} · buy = SSR
        </span>
      ) : null}
    </p>
  );
}

function StageBars({ s, goal, buySource }: { s: Record<StageKey, number> | null; goal: string; buySource: string | null }) {
  const stages = goal === "get_leads" ? STAGES.map((x) => (x.key === "buy" ? { ...x, label: "Form fill", hint: "How likely watchers are to submit the lead form" } : x)) : STAGES;
  const w = weightsFor(goal);
  if (!s) return null;
  return (
    <div className="space-y-1.5">
      {stages.map((st) => {
        const used = w[st.key] > 0;
        const v = Math.max(0, Math.min(100, Number(s[st.key] ?? 0)));
        return (
          <div key={st.key} className="flex items-center gap-2 text-xs" title={st.hint}>
            <span className={`w-16 shrink-0 ${used ? "text-stone-600" : "text-faint"}`}>{st.label}</span>
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-stone-200">
              <div className={`h-full rounded-full ${used ? STAGE_COLOR[st.key] : "bg-stone-300"}`} style={{ width: `${v}%` }} />
            </div>
            {st.key === "buy" && v < 1 ? (
              <span className="whitespace-nowrap text-right text-[10px] text-faint" title="Almost nobody said they would buy, so there is too little to compare">too few to call</span>
            ) : (
              <span className={`w-7 text-right font-mono tabular-nums ${used ? "" : "text-faint"}`}>{n0(v)}</span>
            )}
          </div>
        );
      })}
      {buySource === "ladder" ? <p className="text-[10px] text-amber-700">Buy intent estimated from yes/no answers for this run.</p> : null}
      {buySource === "chance" ? <p className="text-[10px] text-amber-700">Buy intent estimated from each viewer&apos;s stated chance to buy, not their own words.</p> : null}
    </div>
  );
}

function IntentSpread({ dist }: { dist: number[] | null }) {
  if (!dist) return null;
  const labels = ["Definitely not", "Probably not", "Not sure", "Probably", "Definitely"];
  return (
    <div className="mt-2">
      <div className="text-[11px] font-medium text-stone-600">Would they buy? (watchers)</div>
      <div className="mt-1 flex h-2 overflow-hidden rounded">
        {dist.map((p, i) => (
          <div key={i} title={`${labels[i]}: ${pct(p, 0)}`} style={{ width: `${p * 100}%` }} className={["bg-red-400", "bg-orange-300", "bg-stone-300", "bg-emerald-300", "bg-emerald-500"][i]} />
        ))}
      </div>
      <div className="mt-0.5 flex justify-between text-[10px] text-stone-400"><span>Definitely not</span><span>Definitely</span></div>
    </div>
  );
}

const FI_LABEL: Record<string, string> = { "price / offer": "Price / offer", "face / person": "Face / person", "text / headline": "Text", "logo / brand": "Logo", product: "Product", "colour / visual": "Colour / visual", nothing: "Nothing", other: "Other" };

function FirstImpression({ r }: { r: ResultRow }) {
  const fi = r.first_impression;
  if (!fi?.buckets?.length && (r.understood_rate === null || r.understood_rate === undefined)) return null;
  return (
    <div className="mt-2 space-y-1 text-[11px]">
      {fi?.buckets?.length ? (
        <div title="What simulated viewers say caught their eye first. A guide, not eye-tracking.">
          <span className="font-medium text-stone-600">First impression: </span>
          <span className="text-stone-500">{fi.buckets.filter((b) => b.share >= 0.08).slice(0, 3).map((b) => `${FI_LABEL[b.key] ?? b.key} ${pct(b.share, 0)}`).join(" · ")}</span>
          {fi.examples?.length ? <span className="block text-faint">e.g. “{fi.examples[0]}”</span> : null}
        </div>
      ) : null}
      {r.understood_rate !== null && r.understood_rate !== undefined ? (
        <div title="Of the people who stopped: did they get what is being sold and the offer?">
          <span className="font-medium text-stone-600">Got the message: </span>
          <span className={Number(r.understood_rate) < 0.5 ? "text-amber-700" : "text-stone-500"}>{pct(Number(r.understood_rate), 0)} of those who stopped</span>
        </div>
      ) : null}
    </div>
  );
}

function WhyFix({ r }: { r: ResultRow }) {
  const d = r.diagnosis;
  return (
    <details className="mt-2 text-xs">
      <summary className="cursor-pointer font-medium text-indigo-700 print:hidden">Why it scored this way + fix</summary>
      <div className="mt-2 space-y-2 text-stone-700">
        {d ? (
          <>
            {d.verdict ? <p className="font-medium">{d.verdict}</p> : null}
            {d.won_because?.length ? (
              <div><Badge tone="green">worked</Badge><ul className="mt-1 list-disc pl-4">{d.won_because.map((x, i) => <li key={i}>{x}</li>)}</ul></div>
            ) : null}
            {d.lost_because?.length ? (
              <div><Badge tone="red">held it back</Badge><ul className="mt-1 list-disc pl-4">{d.lost_because.map((x, i) => <li key={i}>{x}</li>)}</ul></div>
            ) : null}
            {d.fix ? (
              <p className="rounded-lg bg-indigo-50 px-3 py-2 text-indigo-900"><strong>Fix{d.weakest_stage ? ` (${d.weakest_stage})` : ""}:</strong> {d.fix}</p>
            ) : null}
          </>
        ) : (
          <>
            <p className="text-stone-500">{r.diagnosis_status === "skipped" ? "No written note for this run." : r.diagnosis_status === "failed" ? "The note couldn't be written; here is what viewers said." : "Note is being written…"}</p>
            <ul className="space-y-1">
              {r.top_reasons.map((x, i) => <li key={i}><Badge tone={x.kind === "for" ? "green" : "red"}>{x.kind === "for" ? "clicked" : "skipped"}</Badge> “{x.text}”</li>)}
            </ul>
          </>
        )}
        <div className="grid grid-cols-3 gap-2 border-t border-stone-100 pt-2">
          {(["tier", "gender", "price_sensitivity"] as const).map((k) => (
            <div key={k}>
              <div className="font-medium capitalize">{k.replace("_", " ")} · click</div>
              {Object.entries(r.segments?.[k] ?? {}).filter(([, v]) => v.n >= MIN_SEGMENT_N).map(([seg, v]) => <div key={seg}>{seg}: {pct(v.click_rate, 0)} <span className="text-stone-400">(n={v.n})</span></div>)}
            </div>
          ))}
        </div>
      </div>
    </details>
  );
}

const STAGE_WIN: Record<StageKey, { title: string; use: string }> = {
  stop: { title: "Best hook", use: "Stops the scroll best. Strong for prospecting: cold audiences who don't know you yet." },
  hold: { title: "Best hold", use: "Keeps people watching. Use its opening and pacing as the template for longer cuts." },
  click: { title: "Best click", use: "Turns viewers into visitors. Good for traffic or landing-page tests." },
  buy: { title: "Best converter", use: "Makes watchers want to buy. Strong for retargeting people who already know you." },
};

/**
 * B15 (29 Nov 2026): the winner of each stage next to the overall winner. A stage winner is crowned only if its
 * 90% range doesn't overlap the #2 ad on that stage; otherwise it's a tie. The overall rank stays the main answer.
 */
export function StageWinners({ results, labelOf, framed = false }: { results: ResultRow[]; labelOf: (id: string) => string; framed?: boolean }) {
  if (results.length < 2 || !hasSignal(results) || !results.every((r) => r.stage_scores)) return null;
  const overall = results[0];
  const median = (k: StageKey) => {
    const xs = results.map((r) => Number(r.stage_scores![k])).sort((a, b) => a - b);
    return xs[Math.floor(xs.length / 2)];
  };
  const cards = STAGES.map((st) => {
    const sorted = [...results].sort((a, b) => Number(b.stage_scores![st.key]) - Number(a.stage_scores![st.key]));
    const [a, b] = sorted;
    const ra = a.stage_ranges?.[st.key];
    const rb = b.stage_ranges?.[st.key];
    const state: "won" | "tie" | "leads" = ra && rb ? (ra.low > rb.high ? "won" : "tie") : "leads";
    // When the stage winner isn't the overall winner, say what it's good for
    let note: string | null = null;
    if (state === "won" && a.option_id !== overall.option_id) {
      note = STAGE_WIN[st.key].use;
      if (st.key === "stop" && Number(a.stage_scores!.buy) < median("buy")) note = "Strong hook but weak buy intent: use it for prospecting, or put this opening on the overall winner.";
      if (st.key === "buy" && Number(a.stage_scores!.stop) < median("stop")) note = "Converts well but doesn't stop the scroll: use it for retargeting, or give it a stronger first 2 seconds.";
    }
    return { st, a, b, state, note };
  });
  return (
    <div className={framed ? "glass rounded-2xl p-5" : ""}>
      {framed ? <h2 className="mb-4 text-[15px] font-semibold tracking-[-0.01em] text-stone-900">Stage winners</h2> : null}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map(({ st, a, b, state, note }) => (
          <div key={st.key} className="rounded-2xl border border-line p-4">
            <div className="eyebrow">{STAGE_WIN[st.key].title}</div>
            <div className="mt-1 truncate text-[15px] font-semibold" title={labelOf(a.option_id)}>
              {state === "tie" ? `Tie: ${labelOf(a.option_id)} / ${labelOf(b.option_id)}` : labelOf(a.option_id)}
            </div>
            <div className="mt-0.5 text-xs text-faint">
              {st.label} {n0(a.stage_scores![st.key])} vs {n0(b.stage_scores![st.key])}
              {state === "won" ? " · clear lead" : state === "tie" ? " · ranges overlap" : " · run again to confirm"}
              {a.option_id === overall.option_id && state !== "tie" ? " · also the overall winner" : ""}
            </div>
            {note ? <p className="mt-2 text-xs leading-relaxed text-muted">{note}</p> : null}
          </div>
        ))}
      </div>
      <p className="mt-2 text-xs text-faint">The overall ranking is still the main answer. A stage winner is shown only when it clearly beats the #2 ad on that stage across 400 re-draws of the audience.</p>
    </div>
  );
}

export function PickComparison({ results, labelOf, blindPickId, blindPickSkipped }: { results: ResultRow[]; labelOf: (id: string) => string; blindPickId: string | null; blindPickSkipped: boolean }) {
  const top = results[0];
  if (!top) return null;
  const mine = blindPickId ? results.find((r) => r.option_id === blindPickId) : null;
  return (
    <div className="flex flex-wrap items-center gap-6">
      <div className="min-w-0">
        <div className="eyebrow">Your blind pick</div>
        <div className="mt-1 text-[15px] font-medium">{mine ? labelOf(mine.option_id) : blindPickSkipped ? "Skipped" : "No pick"}</div>
        {mine ? <div className="mt-0.5 text-xs text-faint">Ranked #{mine.rank} of {results.length} · score {n0(mine.score)}</div> : null}
      </div>
      <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" className="text-faint" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
      <div className="min-w-0">
        <div className="eyebrow">The audience&apos;s pick</div>
        <div className="mt-1 text-[15px] font-semibold text-lime-ink">{!hasSignal(results) ? "No clear winner" : tooCloseToCall(results) ? `Too close to call: ${labelOf(top.option_id)} or ${labelOf(results[1].option_id)}` : labelOf(top.option_id)}</div>
        <div className="mt-0.5 text-xs text-faint">
          Overall score {n0(top.score)}/100 ({n0(top.score_low)}–{n0(top.score_high)}){top.win_chance !== null ? ` · wins ${pct(top.win_chance, 0)} of re-runs` : ""}
        </div>
      </div>
      <p className="ml-auto max-w-md text-[13px] leading-relaxed text-muted">
        {mine ? (mine.rank === 1 ? "Same pick. Your instinct and the audience agree; the micro-test will confirm it with real money." : `Different picks. Your choice came #${mine.rank}, ${n0(Number(top.score) - Number(mine.score))} points behind. A small live test settles it.`) : "Make a blind pick on your next run to compare your instinct with the audience."}
      </p>
    </div>
  );
}

/** One-line verdict on who's ahead — shown above the findings list and anywhere else a quick summary helps. */
export function pickSummaryText(results: ResultRow[], labelOf: (id: string) => string): string {
  const top = results[0];
  if (!top) return "No results yet.";
  if (!hasSignal(results)) return "No clear winner yet — too few people reacted to call it.";
  if (tooCloseToCall(results)) return results[1] ? `Too close to call between ${labelOf(top.option_id)} and ${labelOf(results[1].option_id)}.` : "Too close to call.";
  const gap = results[1] ? Math.round(Number(top.score) - Number(results[1].score)) : null;
  const winShare = top.win_chance !== null && top.win_chance !== undefined ? Math.round(Number(top.win_chance) * 100) : null;
  return `${labelOf(top.option_id)} leads${gap !== null ? `, ${gap} points ahead of #2` : ""}${winShare !== null ? ` — wins ${winShare}% of re-runs` : ""}.`;
}

/** A single finding: which ad, the one-line verdict, and its stage bars. The Aaru-style summary unit — RankedGrid below it has the full detail. */
export function FindingCard({ r, goal, labelOf }: { r: ResultRow; goal: string; labelOf: (id: string) => string }) {
  const title = r.diagnosis?.verdict || r.top_reasons?.[0]?.text || `Ranked #${r.rank} of this run.`;
  return (
    <div className="rounded-xl border border-line bg-white p-4">
      <div className="mb-2 flex items-center gap-2">
        <span className="font-mono text-xs text-faint">#{r.rank}</span>
        <span className="text-sm font-semibold text-fg">{labelOf(r.option_id)}</span>
      </div>
      <p className="mb-3 text-sm leading-snug text-muted">{title}</p>
      <StageBars s={r.stage_scores} goal={goal} buySource={r.buy_source} />
    </div>
  );
}

export function RankedGrid({ results, goal, labelOf, thumbOf, blindPickId }: { results: ResultRow[]; goal: string; labelOf: (id: string) => string; thumbOf: (id: string) => ThumbInfo; blindPickId: string | null }) {
  const close = tooCloseToCall(results);
  // Certainty floor (9 Dec 2026): runs add people until #1 wins at least half the re-draws. Still below that
  // means the ads genuinely perform about the same for this audience: say so instead of crowning a winner.
  const level = close && results[0]?.win_chance !== null && results[0]?.win_chance !== undefined && Number(results[0].win_chance) < MIN_WIN_CHANCE;
  return (
    <div className="space-y-4">
    {level ? (
      <p role="status" className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
        <strong>These ads perform about the same for this audience.</strong> Even after adding people, #1 came out on top in only {Math.round(Number(results[0].win_chance) * 100)}% of re-draws. Pick on other grounds (cost, brand fit), or test the top ads live.
      </p>
    ) : close ? (
      <p role="status" className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
        <strong>Too close to call between #1 and #2.</strong> #1 came out on top in fewer than {Math.round(WIN_CALL * 100)}% of re-draws of the audience, so a different group of people could flip the order. Test both live,
        or re-run with more people.
      </p>
    ) : null}
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 print:grid-cols-3">
      {results.map((r, i) => {
        const t = thumbOf(r.option_id);
        const shown = tieAwareScore(r.score, [results[i - 1]?.score, results[i + 1]?.score]);
        return (
          <div key={r.id} className={`break-inside-avoid rounded-2xl border p-4 ${r.rank === 1 ? "border-indigo-400 bg-indigo-50 shadow-[0_12px_40px_-18px_rgba(123,104,245,0.7)]" : "border-line bg-white"}`}>
            <div className="mb-3 flex items-center justify-between">
              <span className="flex items-center gap-2 text-sm font-semibold">
                <span className="font-mono text-xs text-faint">#{r.rank}</span>
                {r.rank === 1 && !close ? <span className="rounded-full bg-lime px-2 py-0.5 text-[11px] font-semibold text-[#0b1a05]">Winner</span> : null}
                {close && r.rank <= 2 ? <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">Too close to call</span> : null}
              </span>
              <div className="flex items-center gap-1">
                {r.option_id === blindPickId ? <Badge tone="indigo">your pick</Badge> : null}
                {r.confidence ? <span title={CONF_HELP}><Badge tone={CONF_TONE[r.confidence]}>{r.confidence} confidence</Badge></span> : null}
              </div>
            </div>
            <div className="relative">
              <Thumb url={t.url} kind={t.kind} name={t.name} />
              <div className="absolute right-2 top-2 rounded-full bg-ground/80 px-2.5 py-1 text-sm font-semibold tabular-nums shadow backdrop-blur" title="Overall score (0–100)">
                {shown}
              </div>
            </div>
            <div className="mt-3 line-clamp-2 text-sm font-medium">{labelOf(r.option_id)}</div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-3xl font-semibold tracking-[-0.03em]">{shown}</span>
              <span className="text-xs text-faint" title="Overall score from 0 to 100: stopping, watching, clicking and buying, weighted by the test's goal">/100 · range {n0(r.score_low)}–{n0(r.score_high)}</span>
              {r.win_chance ? <span className="ml-auto whitespace-nowrap text-xs text-indigo-700" title="How often this ad came first when we re-ran the result 400 times">wins {pct(r.win_chance, 0)} of re-runs</span> : null}
            </div>
            <div className="relative mb-3 mt-2 h-1.5 rounded-full bg-stone-200" aria-hidden="true">
              <div className="absolute inset-y-0 rounded-full bg-indigo-200" style={{ left: `${Number(r.score_low ?? r.score)}%`, width: `${Math.max(1, Number(r.score_high ?? r.score) - Number(r.score_low ?? r.score))}%` }} />
              <div className="absolute -top-1 h-3.5 w-0.5 bg-fg" style={{ left: `${Number(r.score)}%` }} />
            </div>
            <StageBars s={r.stage_scores} goal={goal} buySource={r.buy_source} />
            <FirstImpression r={r} />
            <IntentSpread dist={r.intent_dist} />
            <WhyFix r={r} />
          </div>
        );
      })}
    </div>
    </div>
  );
}

export function DetailTable({ results, labelOf, internal = false }: { results: ResultRow[]; labelOf: (id: string) => string; internal?: boolean }) {
  return (
    <details className="text-sm">
      <summary className="cursor-pointer text-indigo-700 print:hidden">Detailed numbers</summary>
      <table className="table mt-3">
        <thead>
          <tr><th>#</th><th>Option</th><th>Score (range)</th>{internal ? <th title="Team only. Experimental: reactions weighted by a guess of who Meta would deliver each ad to. Not used for ranking.">Meta-delivery (exp.)</th> : null}<th>Cold / warm / past buyers · click</th><th>Stop</th><th>Watch</th><th>Click (range)</th><th>Cart</th><th>Buy</th><th>n</th></tr>
        </thead>
        <tbody>
          {results.map((r) => (
            <tr key={r.id}>
              <td className="font-semibold">{r.rank}</td>
              <td className="max-w-64">{labelOf(r.option_id)}</td>
              <td className="tabular-nums">{n0(r.score)} <span className="text-xs text-stone-400">{n0(r.score_low)}–{n0(r.score_high)}</span></td>
              {internal ? <td className="tabular-nums text-stone-400">{n0(r.delivered_score)}</td> : null}
              <td className="text-xs">
                {(["cold", "warm", "past_buyer"] as const).map((k) => (r.by_brand_state?.[k] ? `${pct(r.by_brand_state[k].click_rate, 0)} (n=${r.by_brand_state[k].n})` : "–")).join(" / ")}
              </td>
              <td>{pct(r.stop_rate, 0)}</td>
              <td>{pct(r.watch_rate, 0)}</td>
              <td>{pct(r.click_rate)} <span className="text-xs text-stone-400">{pct(r.click_low, 0)}–{pct(r.click_high, 0)}</span></td>
              <td>{pct(r.cart_rate)}</td>
              <td>{pct(r.buy_rate)}</td>
              <td>{r.n}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-xs text-stone-500">Rates are shares of all simulated viewers (Watch, Click, Cart, Buy are cumulative). Click range = 90% range on the simulated click rate.</p>
    </details>
  );
}

export type QuestionRow = {
  id: string;
  question: string;
  option_id: string | null;
  answers: { tier: string | null; gender: string | null; age: number | null; answer: string }[];
  summary: { one_line?: string; themes?: { theme: string; share: number; quote: string }[] } | null;
  created_at: string;
};

export function QuestionList({ questions, labelOf }: { questions: QuestionRow[]; labelOf: (id: string) => string }) {
  if (!questions.length) return null;
  return (
    <div className="space-y-4">
      {questions.map((q) => (
        <div key={q.id} className="break-inside-avoid rounded-2xl border border-line p-4 text-sm">
          <div className="font-medium">“{q.question}”</div>
          <div className="text-xs text-stone-500">About: {q.option_id ? labelOf(q.option_id) : "–"} · {q.answers.length} answers</div>
          {q.summary?.one_line ? <p className="mt-2">{q.summary.one_line}</p> : null}
          {q.summary?.themes?.length ? (
            <ul className="mt-2 space-y-1">
              {q.summary.themes.map((t, i) => (
                <li key={i} className="flex gap-2">
                  <span className="w-10 shrink-0 tabular-nums text-stone-500">{Math.round(t.share)}%</span>
                  <span><strong>{t.theme}</strong> — <span className="text-stone-600">“{t.quote}”</span></span>
                </li>
              ))}
            </ul>
          ) : null}
          <details className="mt-2 text-xs">
            <summary className="cursor-pointer text-indigo-700 print:hidden">All answers</summary>
            <ul className="mt-1 space-y-1 text-stone-600">
              {q.answers.map((a, i) => <li key={i}><span className="text-stone-400">{[a.age, a.gender, a.tier].filter(Boolean).join(" · ")}:</span> {a.answer}</li>)}
            </ul>
          </details>
        </div>
      ))}
    </div>
  );
}

const QUALITY: Record<string, { label: string; note: string }> = {
  ready: { label: "Ready audience", note: "Enough people like your customer were already in our population." },
  topped_up: { label: "Topped up", note: "We added new people like your customer, built from Indian population data, before the run." },
  new_audience: { label: "New audience · directional", note: "This audience was built mostly for this run. Treat results as directional until checked against real results." },
};

export function AudienceSummary({ sim, internal = false }: { internal?: boolean; sim: { campaign_type: string | null; target: Record<string, unknown> | null; audience_mix: Record<string, number> | null; agents_per_run: number; sample_size: number | null; matched_count: number | null; generated_count: number | null; audience_quality?: string | null; context?: { sector_mix?: { sector: string; relevant: number; total: number }; card_drift?: { tolerance: number; anchor_n: number; card_n: number; same_top: boolean | null; per_ad: { option_id: string; gap: number; flagged: boolean }[] } } | null } }) {
  // Everyone is simulated, so brands don't see a matched-vs-newly-built split (founder, 18 Nov 2026). Team only.
  const q = internal && sim.audience_quality ? QUALITY[sim.audience_quality] : null;
  const mix = sim.audience_mix ?? {};
  const label = sim.campaign_type ? (CAMPAIGN_TYPES as Record<string, { label: string }>)[sim.campaign_type]?.label : null;
  return (
    <div className="grid gap-3 text-sm md:grid-cols-4">
      <div><div className="text-xs text-stone-500">Campaign type</div><div className="font-medium">{label ?? "Prospecting"}</div></div>
      <div><div className="text-xs text-stone-500">Target</div><div>{describeTarget((sim.target ?? {}) as Target)}</div></div>
      <div>
        <div className="text-xs text-stone-500">Mix</div>
        <div>{Math.round((mix.cold ?? 1) * 100)}% cold · {Math.round((mix.warm ?? 0) * 100)}% warm · {Math.round((mix.past_buyer ?? 0) * 100)}% past buyers</div>
      </div>
      <div>
        <div className="text-xs text-stone-500">Audience</div>
        <div className="font-medium">{q?.label ?? "Your customer"}</div>
        <details className="mt-1 text-xs text-faint">
          <summary className="cursor-pointer select-none hover:text-fg">Details</summary>
          {q ? <p className="mt-1">{q.note}</p> : <p className="mt-1">Simulated people built from Indian population data to match your target.</p>}
          <p className="mt-1 font-mono">{sim.agents_per_run} people{internal ? ` · ${sim.generated_count ?? 0} built during this run · ${sim.matched_count ?? "–"} matched before` : ""}</p>
          {sim.context?.sector_mix && isSector(sim.context.sector_mix.sector) ? (
            <p className="mt-1">
              {sim.context.sector_mix.relevant} of {sim.context.sector_mix.total} are {SECTORS[sim.context.sector_mix.sector].label.toLowerCase()} shoppers; the rest are from your wider target, as Meta also shows ads outside the category.
            </p>
          ) : null}
          {internal && sim.context?.card_drift ? (
            <p className="mt-1">
              Team only · ad card check: {sim.context.card_drift.anchor_n}+ people saw the image, {sim.context.card_drift.card_n}+ read the card per ad.{" "}
              {sim.context.card_drift.same_top === false ? "The two groups picked different top ads. " : sim.context.card_drift.same_top ? "Both groups picked the same top ad. " : ""}
              {sim.context.card_drift.per_ad.filter((x) => x.flagged).length
                ? `${sim.context.card_drift.per_ad.filter((x) => x.flagged).length} ad(s) differ by more than ${Math.round(sim.context.card_drift.tolerance * 100)}%: check their ad cards.`
                : "No ad differs by more than the tolerance."}
            </p>
          ) : null}
        </details>
      </div>
    </div>
  );
}
