import type { ResultRow } from "@/components/results-view";
import type { StageKey } from "@/lib/engine/scoring";

const STAGE_LABEL: Record<StageKey, string> = { stop: "Stop", hold: "Hold", click: "Click", buy: "Buy intent" };
const STAGE_KEYS: StageKey[] = ["stop", "hold", "click", "buy"];

type Tags = Record<string, unknown>;

/**
 * "You vs them" (competitor benchmark, 18 Nov 2026): your best ad against each competitor's best ad,
 * stage by stage, with why theirs works and what to borrow. Only shown when a test included competitor ads.
 */
export function BenchmarkView({
  results,
  tagsOf,
  labelOf,
  mode,
}: {
  results: ResultRow[];
  tagsOf: (optionId: string) => Tags;
  labelOf: (optionId: string) => string;
  mode?: string | null;
}) {
  const isComp = (r: ResultRow) => tagsOf(r.option_id).competitor === true;
  const own = results.filter((r) => !isComp(r)).sort((a, b) => a.rank - b.rank);
  const comps = results.filter(isComp);
  if (!own.length || !comps.length) return null;
  const bestOwn = own[0];
  const brands = [...new Set(comps.map((r) => String(tagsOf(r.option_id).competitor_brand || "Competitor")))];

  return (
    <div className="space-y-6">
      <p className="text-sm text-muted">
        {mode === "fair"
          ? "Fair comparison: everyone in this test was new to both brands."
          : "Your warm and past-buyer viewers were kept, so your ads had a head start with people who already know you."}{" "}
        Your ads placed {own.map((r) => `#${r.rank}`).join(", ")} of {results.length}. This compares how appealing the ads are to the same simulated
        people, not how the competitor&apos;s ads actually performed.
      </p>
      {brands.map((brand) => {
        const theirs = comps.filter((r) => String(tagsOf(r.option_id).competitor_brand || "Competitor") === brand).sort((a, b) => a.rank - b.rank);
        const best = theirs[0];
        const gap = Number(bestOwn.score) - Number(best.score);
        const overlap =
          bestOwn.score_low !== null && bestOwn.score_high !== null && best.score_low !== null && best.score_high !== null &&
          Number(bestOwn.score_low) <= Number(best.score_high) && Number(best.score_low) <= Number(bestOwn.score_high);
        const verdict = overlap
          ? `Too close to call: your best and ${brand}'s best are within each other's range.`
          : gap > 0
            ? `Your best ad beats ${brand}'s best by ${gap.toFixed(1)} points.`
            : `${brand}'s best ad beats yours by ${Math.abs(gap).toFixed(1)} points.`;
        const tone = overlap ? "border-amber-300 bg-amber-50 text-amber-900" : gap > 0 ? "border-emerald-300 bg-emerald-50 text-emerald-900" : "border-red-200 bg-red-50 text-red-800";
        const so = bestOwn.stage_scores;
        const st = best.stage_scores;
        const behind = so && st ? STAGE_KEYS.filter((k) => st[k] - so[k] >= 3) : [];
        return (
          <section key={brand} className="space-y-3">
            <h3 className="text-[15px] font-semibold">You vs {brand}</h3>
            <p className={`rounded-xl border px-4 py-3 text-sm font-medium ${tone}`}>{verdict}</p>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-faint">
                    <th className="py-1.5 pr-3 font-medium">Stage</th>
                    <th className="py-1.5 pr-3 font-medium">Your best · #{bestOwn.rank} {labelOf(bestOwn.option_id)}</th>
                    <th className="py-1.5 pr-3 font-medium">{brand}&apos;s best · #{best.rank}</th>
                    <th className="py-1.5 font-medium">Gap</th>
                  </tr>
                </thead>
                <tbody className="font-mono">
                  {STAGE_KEYS.map((k) => {
                    const a = so?.[k];
                    const b = st?.[k];
                    const d = a !== undefined && b !== undefined ? a - b : null;
                    return (
                      <tr key={k} className="border-t border-line">
                        <td className="py-1.5 pr-3 font-sans">{STAGE_LABEL[k]}</td>
                        <td className="py-1.5 pr-3">{a === undefined ? "–" : a.toFixed(1)}</td>
                        <td className="py-1.5 pr-3">{b === undefined ? "–" : b.toFixed(1)}</td>
                        <td className={`py-1.5 ${d === null ? "" : d >= 3 ? "text-emerald-700" : d <= -3 ? "text-red-600" : "text-faint"}`}>
                          {d === null ? "–" : `${d > 0 ? "+" : ""}${d.toFixed(1)}`}
                        </td>
                      </tr>
                    );
                  })}
                  <tr className="border-t border-line-strong font-semibold">
                    <td className="py-1.5 pr-3 font-sans">Overall</td>
                    <td className="py-1.5 pr-3">{Number(bestOwn.score).toFixed(1)}</td>
                    <td className="py-1.5 pr-3">{Number(best.score).toFixed(1)}</td>
                    <td className={`py-1.5 ${gap >= 0 ? "text-emerald-700" : "text-red-600"}`}>{`${gap > 0 ? "+" : ""}${gap.toFixed(1)}`}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div className="grid gap-3 md:grid-cols-3">
              <div className="rounded-xl border border-line p-3 text-sm">
                <div className="eyebrow mb-1.5">Why theirs works</div>
                {best.diagnosis?.won_because?.length ? (
                  <ul className="list-disc space-y-1 pl-4 text-muted">{best.diagnosis.won_because.map((x, i) => <li key={i}>{x}</li>)}</ul>
                ) : <p className="text-faint">Not written for this run.</p>}
              </div>
              <div className="rounded-xl border border-line p-3 text-sm">
                <div className="eyebrow mb-1.5">Where yours falls short</div>
                {behind.length ? <p className="mb-1 text-muted">Behind on {behind.map((k) => STAGE_LABEL[k].toLowerCase()).join(", ")}.</p> : null}
                {bestOwn.diagnosis?.lost_because?.length ? (
                  <ul className="list-disc space-y-1 pl-4 text-muted">{bestOwn.diagnosis.lost_because.map((x, i) => <li key={i}>{x}</li>)}</ul>
                ) : !behind.length ? <p className="text-faint">Nothing clearly behind.</p> : null}
              </div>
              <div className="rounded-xl border border-lime/40 bg-lime/5 p-3 text-sm">
                <div className="eyebrow mb-1.5">What to borrow</div>
                {behind.length && best.diagnosis?.won_because?.length ? (
                  <p className="text-muted">
                    Take what makes {brand}&apos;s ad work on {behind.map((k) => STAGE_LABEL[k].toLowerCase()).join(" and ")} into your next version:{" "}
                    {best.diagnosis.won_because[0]}
                  </p>
                ) : null}
                {bestOwn.diagnosis?.fix ? <p className="mt-1 text-muted"><span className="font-medium text-fg">Your fix: </span>{bestOwn.diagnosis.fix}</p> : null}
                {!bestOwn.diagnosis?.fix && !(behind.length && best.diagnosis?.won_because?.length) ? <p className="text-faint">Nothing to borrow: your ad leads on every stage.</p> : null}
              </div>
            </div>
          </section>
        );
      })}
    </div>
  );
}
