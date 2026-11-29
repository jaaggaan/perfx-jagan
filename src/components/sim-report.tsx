import type { ResultRow } from "@/components/results-view";
import { counts, takeaways, FUNNEL } from "@/lib/report";

const DOT = { good: "bg-emerald-400", bad: "bg-rose-400", info: "bg-sky-400" } as const;

/** The plain-numbers report at the top of a finished simulation. */
export function SimReport({ results, labelOf, blindPickId, people, optionsCount }: { results: ResultRow[]; labelOf: (id: string) => string; blindPickId: string | null; people: number; optionsCount: number }) {
  if (!results.length) return null;
  const rows = results.map((r) => ({ r, c: counts(r) }));
  const top = rows[0];
  const reactions = rows.reduce((s, x) => s + x.c.n, 0);
  const minN = Math.min(...rows.map((x) => x.c.n)), maxN = Math.max(...rows.map((x) => x.c.n));
  const notes = takeaways(results, labelOf, blindPickId);
  const keys = ["n", "stopped", "watched", "clicked", "carted", "bought"] as const;
  // Under 3 people at a step across every ad, the step can't separate the ads: say so instead of a row of zeros
  const tooFew = (k: (typeof keys)[number]) => (k === "carted" || k === "bought") && rows.every(({ c }) => c[k] < 3);
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Tile label="People in the test" value={people.toLocaleString("en-IN")} hint={minN === maxN ? `${minN} reacted to each of ${optionsCount} ads` : `${minN}–${maxN} reacted per ad (some answers failed)`} />
        <Tile label="Reactions collected" value={reactions.toLocaleString("en-IN")} hint="one per person per ad" />
        <Tile label="Firm yes to clicking (winner)" value={`${top.c.clicked} of ${top.c.n}`} hint={labelOf(top.r.option_id)} />
        <Tile label="Sure of the winner" value={top.r.win_chance === null || top.r.win_chance === undefined ? "Not enough" : `${Math.round(Number(top.r.win_chance) * 100)}%`} hint="the winner wins this share of 400 re-runs" />
      </div>

      <div>
        <div className="eyebrow mb-2">Key takeaways</div>
        <ul className="space-y-2">
          {notes.map((n, i) => (
            <li key={i} className="flex gap-3 text-[15px] leading-relaxed">
              <span className={`mt-2 h-2 w-2 shrink-0 rounded-full ${DOT[n.tone]}`} />
              <span>{n.text}</span>
            </li>
          ))}
        </ul>
      </div>

      <div>
        <div className="eyebrow mb-2">How many people did what</div>
        <div className="overflow-x-auto">
          <table className="table min-w-[720px]">
            <thead>
              <tr>
                <th>#</th><th>Ad</th>
                {FUNNEL.map((f) => <th key={f.key} className="text-right">{f.label}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.map(({ r, c }) => (
                <tr key={r.option_id}>
                  <td className="font-mono">{r.rank}</td>
                  <td className="max-w-[16rem] truncate font-medium" title={labelOf(r.option_id)}>{labelOf(r.option_id)}</td>
                  {keys.map((k) => (
                    <td key={k} className="whitespace-nowrap text-right tabular-nums">
                      {tooFew(k) ? <span className="text-xs text-faint" title="Too few people reached this step to compare the ads">too few ({c[k]})</span> : <>
                      {c[k]}
                      {k !== "n" && c.n ? <span className="ml-1 text-xs text-faint">{Math.round((c[k] / c.n) * 100)}%</span> : null}
                      </>}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-faint">Counts of simulated people, not live results. Each later step only counts people who did the step before.</p>
      </div>
    </div>
  );
}

function Tile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-2xl border border-line p-4">
      <div className="text-xs text-muted">{label}</div>
      <div className="mt-1 text-2xl font-semibold tabular-nums">{value}</div>
      {hint ? <div className="mt-1 truncate text-xs text-faint" title={hint}>{hint}</div> : null}
    </div>
  );
}
