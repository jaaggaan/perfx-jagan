"use client";
import { useEffect, useRef, useState } from "react";

export type LiveRow = { option_id: string; n: number; stop: number; hold: number; click: number; buy: number; overall: number };
export type LiveOption = { id: string; label: string; thumb?: string; kind?: string };

/** Below this many people per ad, the order is shown but marked as too early to read. 🔴 */
const MIN_PER_AD = 30;

const n0 = (x: number) => Math.round(Math.max(0, x));

/**
 * Provisional ranking while a run is going. Same maths as the final ranking on the reactions collected so far;
 * the final results (with ranges and confidence) replace it when the run ends.
 */
export function LiveLeaderboard({ rows, options, goal }: { rows: LiveRow[]; options: LiveOption[]; goal?: string }) {
  const optionById = new Map(options.map((o) => [o.id, o]));
  const buyLabel = goal === "get_leads" ? "Form" : "Buy";
  // Rank moves since the last update
  const prevRank = useRef(new Map<string, number>());
  const [moves, setMoves] = useState(new Map<string, number>());
  const order = rows.map((r) => r.option_id).join(",");
  useEffect(() => {
    const next = new Map<string, number>();
    const m = new Map<string, number>();
    order.split(",").forEach((id, i) => {
      if (!id) return;
      next.set(id, i);
      const before = prevRank.current.get(id);
      if (before !== undefined && before !== i) m.set(id, before - i);
    });
    prevRank.current = next;
    setMoves(m);
  }, [order]);

  const minN = rows.length ? Math.min(...rows.map((r) => r.n)) : 0;
  const early = minN < MIN_PER_AD;
  const top = Math.max(1, ...rows.map((r) => r.overall));

  return (
    <article className="flex flex-col gap-4 rounded-xl border border-line-strong bg-white p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-[22px] font-semibold leading-7 tracking-[-0.15px] text-fg">Live leaderboard</h2>
          <p className="text-xs text-muted">Provisional · {minN.toLocaleString("en-IN")}+ people per ad so far</p>
        </div>
        {early ? <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900">Too early to call</span> : null}
      </div>
      <ol className="flex flex-col divide-y divide-line-strong">
        {rows.map((r, i) => {
          const o = optionById.get(r.option_id);
          const mv = moves.get(r.option_id) ?? 0;
          const lead = i === 0;
          return (
            <li key={r.option_id} className="flex items-center justify-between gap-4 py-3 transition-all duration-500">
              <div className="flex min-w-0 items-center gap-3">
                <span className={`w-7 font-mono text-sm font-bold ${lead ? "text-indigo-600" : "text-muted"}`}>#{i + 1}</span>
                {o?.thumb && o.kind !== "video" ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={o.thumb} alt="" className="h-11 w-11 shrink-0 rounded-lg object-cover" />
                ) : (
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-stone-200 text-xs text-faint" aria-hidden="true">
                    {o?.kind === "video" ? "▶" : "Ad"}
                  </span>
                )}
                <div className="min-w-0">
                  <p className="truncate font-display text-base font-semibold text-fg">
                    {o?.label ?? "Ad"}
                    {mv ? (
                      <span className={`ml-1.5 font-mono text-xs ${mv > 0 ? "text-indigo-600" : "text-red-600"}`} aria-label={mv > 0 ? `up ${mv}` : `down ${-mv}`}>
                        {mv > 0 ? `▲${mv}` : `▼${-mv}`}
                      </span>
                    ) : null}
                  </p>
                  <p className="font-mono text-xs tabular-nums text-muted">
                    Stop {n0(r.stop)} · Hold {n0(r.hold)} · Click {n0(r.click)} · {buyLabel} {n0(r.buy)} · {r.n} people
                  </p>
                </div>
              </div>
              <div className="shrink-0 text-right">
                <span className={`font-mono text-2xl font-semibold tabular-nums ${lead ? "text-indigo-600" : "text-fg"}`}>{n0(r.overall)}</span>
                <div className="mt-1 h-1.5 w-24 rounded-full bg-stone-200">
                  <div className={`h-full rounded-full transition-all duration-700 ${lead ? "bg-indigo-600" : "bg-stone-500"}`} style={{ width: `${(100 * r.overall) / top}%` }} />
                </div>
              </div>
            </li>
          );
        })}
      </ol>
      <p className="border-t border-line-strong pt-3 text-xs text-faint">Order can still change. Final results add ranges and confidence.</p>
    </article>
  );
}
