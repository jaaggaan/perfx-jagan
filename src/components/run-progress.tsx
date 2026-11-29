"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { PersonaSwarm, SWARM_LEGEND, type SwarmCounts } from "@/components/persona-swarm";

type Progress = { status: string; totalCalls: number; doneCalls: number; costInr?: number; costCapInr?: number; error: string | null };
type Live = SwarmCounts & { feed: { who: string; state: string; quote: string }[] };

const ACTIVE = ["preparing", "running", "aggregating", "diagnosing"];
const STATE_LABEL: Record<string, { label: string; color: string }> = {
  buy: { label: "would buy", color: "var(--c-lime-ink)" },
  click: { label: "clicked", color: "var(--c-violet-ink)" },
  stop: { label: "stopped", color: "var(--c-cyan-ink)" },
  past: { label: "scrolled past", color: "var(--c-muted)" },
};

/**
 * The live run screen. Drives the simulation (calls /step while open; the background timer
 * keeps it going if the page is closed) and shows the persona swarm reacting in real time.
 * `internal` (PerfX team only) also shows AI cost against the run's cap.
 */
export function RunProgress({ simulationId, initial, internal = false, goal }: { simulationId: string; initial: Progress; internal?: boolean; goal?: string }) {
  const buyWord = goal === "get_leads" ? "Would sign up" : "Would buy";
  const router = useRouter();
  const [p, setP] = useState(initial);
  const [live, setLive] = useState<Live | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const running = useRef(false);

  useEffect(() => {
    let stop = false;
    async function loop() {
      if (running.current) return;
      running.current = true;
      let failures = 0;
      while (!stop) {
        try {
          const res = await fetch(`/api/simulations/${simulationId}/step`, { method: "POST" });
          const json = await res.json();
          if (!res.ok) throw new Error(json.error ?? "Something went wrong");
          setP(json);
          setErr(null);
          failures = 0;
          if (!ACTIVE.includes(json.status)) {
            router.refresh();
            break;
          }
        } catch (e) {
          failures++;
          setErr(e instanceof Error ? e.message : String(e));
          if (failures >= 5) break;
          await new Promise((r) => setTimeout(r, 3000));
        }
      }
      running.current = false;
    }
    loop();
    return () => {
      stop = true;
    };
  }, [simulationId, router]);

  useEffect(() => {
    let alive = true;
    async function poll() {
      while (alive) {
        try {
          const res = await fetch(`/api/simulations/${simulationId}/live`, { cache: "no-store" });
          if (res.ok) setLive(await res.json());
        } catch {
          /* keep showing the last state */
        }
        await new Promise((r) => setTimeout(r, 2500));
      }
    }
    poll();
    return () => {
      alive = false;
    };
  }, [simulationId]);

  // Auto runs add people mid-run, so the total can move: never show more than 100%
  const pctDone = p.totalCalls ? Math.min(100, Math.round((p.doneCalls / Math.max(p.totalCalls, p.doneCalls)) * 100)) : 0;
  const stages = [
    { key: "preparing", label: "Building your audience" },
    { key: "running", label: "People reacting to ads" },
    { key: "diagnosing", label: "Finding why + fixes" },
    { key: "done", label: "Report" },
  ];
  const at = p.status === "aggregating" ? 1 : Math.max(0, stages.findIndex((s) => s.key === p.status));
  const counts: SwarmCounts = live ?? { total: 0, seen: 0, stopped: 0, clicked: 0, wouldBuy: 0 };
  const total = counts.total || 0;

  return (
    <section className="space-y-5" aria-live="polite">
      <ol aria-label="Run stages" className="flex flex-wrap gap-2">
        {stages.map((s, i) => (
          <li
            key={s.key}
            className={`flex h-8 items-center gap-2 rounded-full border px-3 text-[13px] ${
              i < at
                ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                : i === at
                  ? "border-cyan/40 bg-cyan/10 text-stone-900"
                  : "border-line text-stone-400"
            }`}
          >
            {i < at ? "✓" : i === at ? <span className="h-3 w-3 animate-spin rounded-full border-2 border-cyan/30 border-t-cyan" aria-hidden="true" /> : null}
            {s.label}
          </li>
        ))}
      </ol>

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="glass relative overflow-hidden rounded-2xl p-5 lg:col-span-2">
          <div className="flex flex-wrap items-center gap-3">
            <span className="h-2 w-2 animate-pulse rounded-full bg-cyan shadow-[0_0_10px_var(--c-cyan)]" aria-hidden="true" />
            <span className="text-[15px] font-semibold">{total ? "People like your customer are seeing your ads" : "Building an audience like your customer"}</span>
            <span className="text-[13px] text-stone-500">each sees every ad in a feed, sound off</span>
            <span className="ml-auto font-mono text-[13px]">{pctDone}%</span>
          </div>
          <div className="relative mt-4 h-[460px] rounded-xl border border-line bg-[radial-gradient(circle_at_50%_50%,rgba(139,123,255,0.07),transparent_70%)]">
            <PersonaSwarm counts={total ? counts : undefined} size={300} className="absolute inset-4" />
            <div className="absolute bottom-3 left-4 flex flex-wrap gap-4 text-xs text-stone-500">
              {SWARM_LEGEND.map((l) => ({ ...l, label: l.label === "Would buy" ? buyWord : l.label })).map((l) => (
                <span key={l.label} className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full" style={{ background: l.color }} aria-hidden="true" />
                  {l.label}
                </span>
              ))}
            </div>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { k: "Reacted", v: counts.seen, c: "var(--c-fg)" },
              { k: "Stopped", v: counts.stopped, c: "var(--c-cyan-ink)" },
              { k: "Clicked", v: counts.clicked, c: "var(--c-violet-ink)" },
              { k: buyWord, v: counts.wouldBuy, c: "var(--c-lime-ink)" },
            ].map((m) => (
              <div key={m.k}>
                <div className="eyebrow">{m.k}</div>
                <div className="mt-1 font-mono text-2xl" style={{ color: m.c }}>
                  {m.v}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-5">
          <div className="glass rounded-2xl p-5">
            <div className="eyebrow">What people are saying</div>
            <ul className="mt-3 space-y-3">
              {(live?.feed ?? []).map((f, i) => {
                const s0 = STATE_LABEL[f.state] ?? STATE_LABEL.past;
                const s = f.state === "buy" ? { ...s0, label: buyWord.toLowerCase() } : s0;
                return (
                  <li key={i} className="flex gap-3" style={{ opacity: 1 - i * 0.14 }}>
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-xs font-semibold text-ink" style={{ background: s.color }} aria-hidden="true">
                      {f.who[0]}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs text-stone-400">
                        {f.who} · <span style={{ color: s.color }}>{s.label}</span>
                      </div>
                      <p className="mt-0.5 text-[13px] leading-snug text-stone-700">“{f.quote}”</p>
                    </div>
                  </li>
                );
              })}
              {!live?.feed?.length ? <li className="text-sm text-stone-400">Reactions will appear here as people see your ads.</li> : null}
            </ul>
          </div>
          <div className="glass grid grid-cols-2 gap-4 rounded-2xl p-5">
            <div>
              <div className="eyebrow">Progress</div>
              <div className="mt-1 font-mono text-lg">{pctDone}%</div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-stone-200">
                <div className="h-full rounded-full bg-gradient-to-r from-cyan to-violet transition-all duration-700" style={{ width: `${pctDone}%` }} />
              </div>
            </div>
            <div>
              <div className="eyebrow">You can leave</div>
              <p className="mt-1 text-[13px] leading-snug text-stone-500">The run keeps going in the background.</p>
            </div>
            {internal && p.costInr !== undefined ? (
              <div className="col-span-2 border-t border-line pt-3 font-mono text-[11px] text-stone-400">
                Team only · AI cost ₹{p.costInr.toFixed(2)} of ₹{p.costCapInr} cap · {p.doneCalls}/{p.totalCalls} calls
              </div>
            ) : null}
          </div>
        </div>
      </div>
      {err ? <p className="text-sm text-red-600">{err}</p> : null}
    </section>
  );
}
