"use client";
import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { PersonaSwarm, SWARM_LEGEND, type SwarmCounts } from "@/components/persona-swarm";
import { LiveLeaderboard, type LiveOption, type LiveRow } from "@/components/live-leaderboard";

type Progress = { status: string; totalCalls: number; doneCalls: number; costInr?: number; costCapInr?: number; error: string | null };
type Audience = { pool: "general" | "real_estate"; sector: string | null; relevant: number | null; picked: number | null; built: number; building: number };
type Live = SwarmCounts & { feed: { who: string; state: string; quote: string }[]; leaderboard?: LiveRow[] | null; blindPicked?: boolean; audience?: Audience };

const ACTIVE = ["preparing", "running", "aggregating", "diagnosing"];
/** Step loops the open run page runs at once. Each step runs up to PERFX_STEP_CONCURRENCY (20) AI calls. */
const STEP_WORKERS = Math.max(1, Math.min(8, Number(process.env.NEXT_PUBLIC_PERFX_STEP_WORKERS ?? 2) || 2)); // each step already runs ~20 calls in parallel for up to 25 s
/** Quote-feed look per reaction: avatar colour and the state pill. */
const STATE_LABEL: Record<string, { label: string; avatar: string; pill: string }> = {
  buy: { label: "would buy", avatar: "bg-buy", pill: "bg-buy-soft text-emerald-900" },
  click: { label: "clicked", avatar: "bg-click", pill: "bg-click-soft text-amber-900" },
  stop: { label: "stopped", avatar: "bg-stop", pill: "bg-stop-soft text-indigo-900" },
  past: { label: "scrolled past", avatar: "bg-stone-400", pill: "bg-stone-200 text-muted" },
};

/**
 * The live run screen. Drives the simulation (calls /step while open; the background timer
 * keeps it going if the page is closed) and shows the persona swarm reacting in real time.
 * `internal` (PerfX team only) also shows AI cost against the run's cap.
 */
export function RunProgress({
  simulationId,
  initial,
  internal = false,
  goal,
  options = [],
  blindPick,
}: {
  simulationId: string;
  initial: Progress;
  internal?: boolean;
  goal?: string;
  /** Ads in this run (label + thumbnail) for the live leaderboard. */
  options?: LiveOption[];
  /** The blind-pick form, shown in place of the live leaderboard until the user picks or skips. */
  blindPick?: ReactNode;
}) {
  const buyWord = goal === "get_leads" ? "Would sign up" : "Would buy";
  const router = useRouter();
  const [p, setP] = useState(initial);
  const [live, setLive] = useState<Live | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let stop = false;
    let finished = false;
    // Several step loops at once (8 Dec 2026): one step waits for its slowest AI call, so a single loop kept only
    // ~20 calls in flight. Jobs are claimed with row locks (SKIP LOCKED), so loops never take the same job.
    async function worker(n: number) {
      // Stagger the starts so the first steps don't all hit the database at the same moment
      if (n) await new Promise((r) => setTimeout(r, n * 400));
      let failures = 0;
      while (!stop && !finished) {
        try {
          const t0 = Date.now();
          const res = await fetch(`/api/simulations/${simulationId}/step`, { method: "POST" });
          const json = await res.json();
          if (!res.ok) throw new Error(json.error ?? "Something went wrong");
          if (stop) break;
          setP((prev) => (json.doneCalls >= prev.doneCalls || !ACTIVE.includes(json.status) ? json : prev)); // keep the furthest progress
          setErr(null);
          failures = 0;
          if (!ACTIVE.includes(json.status)) {
            if (!finished) {
              finished = true;
              router.refresh();
            }
            break;
          }
          // Aggregating / diagnosing are short single-owner steps: one loop is enough, others wait a moment
          if (json.status !== "running" && n) await new Promise((r) => setTimeout(r, 1500));
          // A step that came back fast had nothing to do (setup in progress elsewhere, all jobs taken): pause instead
          // of firing again at once. Back-to-back empty steps kept the server busy and made every page slow.
          else if (Date.now() - t0 < 2000) await new Promise((r) => setTimeout(r, 1500));
        } catch (e) {
          failures++;
          setErr(e instanceof Error ? e.message : String(e));
          if (failures >= 5) break;
          await new Promise((r) => setTimeout(r, 3000));
        }
      }
    }
    // No "already running" guard: in dev React mounts effects twice, and the old guard meant the second mount never
    // started while the first stopped after one step (local runs then barely moved). Each mount owns its loops
    // and stops them on cleanup; row locks keep overlapping loops safe.
    for (let i = 0; i < STEP_WORKERS; i++) void worker(i);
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
  // Everyone has reacted once scoring starts: show 100% while the report is written
  const pctDone = p.status === "aggregating" || p.status === "diagnosing" ? 100 : p.totalCalls ? Math.min(100, Math.round((p.doneCalls / Math.max(p.totalCalls, p.doneCalls)) * 100)) : 0;

  // Engaging "what's happening" line (9 Dec 2026): replaces "You can leave", which tested as a cue to tab away.
  // Rotates every 4s through facts grounded in this run's own numbers, so it reads as live commentary, not filler.
  const [tip, setTip] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTip((t) => t + 1), 4000);
    return () => clearInterval(id);
  }, []);
  const stages = [
    { key: "preparing", label: "Building your audience" },
    { key: "running", label: "People reacting to ads" },
    { key: "diagnosing", label: "Finding why + fixes" },
    { key: "done", label: "Report" },
  ];
  const at = p.status === "aggregating" ? 1 : Math.max(0, stages.findIndex((s) => s.key === p.status));
  const counts: SwarmCounts = live ?? { total: 0, seen: 0, stopped: 0, clicked: 0, wouldBuy: 0 };
  const total = counts.total || 0;

  const card = "rounded-xl border border-line-strong bg-white";

  return (
    <section className="flex flex-col gap-6" aria-live="polite">
      <div className={`${card} p-4`}>
        <ol aria-label="Run stages" className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {stages.map((s, i) => (
            <li key={s.key} className={`flex items-center gap-2.5 text-xs font-semibold ${i < at ? "text-indigo-600" : i === at ? "text-fg" : "text-faint"}`}>
              {i < at ? (
                <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" className="shrink-0">
                  <circle cx="12" cy="12" r="10" fill="currentColor" />
                  <path d="m7.5 12.5 3 3 6-6.5" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              ) : i === at ? (
                <span className="h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent motion-reduce:animate-none" aria-hidden="true" />
              ) : (
                <span className="h-5 w-5 shrink-0 rounded-full border-2 border-current" aria-hidden="true" />
              )}
              <span>{s.label}</span>
              {i === at ? <span className="sr-only">(in progress)</span> : null}
            </li>
          ))}
        </ol>
      </div>

      {live?.audience ? <AudienceCard a={live.audience} total={total} status={p.status} /> : null}

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <div className="flex flex-col gap-6 lg:col-span-8">
          <article className={`${card} flex flex-col gap-4 p-6`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-[22px] font-semibold leading-7 tracking-[-0.15px] text-fg">
                  {total ? "People like your customer are seeing your ads" : "Building an audience like your customer"}
                </h2>
                <p className="text-xs text-muted">
                  each sees every ad in a feed, sound off · <span className="font-mono font-semibold tabular-nums text-fg">{pctDone}%</span>
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600">
                <span className="h-2 w-2 animate-pulse rounded-full bg-indigo-600 motion-reduce:animate-none" aria-hidden="true" />
                {total ? "Streaming reactions" : "Getting ready"}
              </span>
            </div>

            <div className="rounded-lg border border-line-strong bg-stone-100 p-4">
              <PersonaSwarm counts={total ? counts : undefined} size={400} columns={25} />
            </div>
            <span className="sr-only">{total ? `${total} simulated shoppers reacting in real time` : "Preparing the audience"}</span>

            <div className="flex flex-wrap items-center gap-4 text-xs text-muted">
              {SWARM_LEGEND.map((l) => ({ ...l, label: l.label === "Would buy" ? buyWord : l.label })).map((l) => (
                <span key={l.label} className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: l.color }} aria-hidden="true" />
                  {l.label}
                </span>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-4 border-t border-line-strong pt-3 sm:grid-cols-4">
              {[
                { k: "Reacted", v: counts.seen, c: "text-fg" },
                { k: "Stopped", v: counts.stopped, c: "text-stop" },
                { k: "Clicked", v: counts.clicked, c: "text-click" },
                { k: buyWord, v: counts.wouldBuy, c: "text-buy" },
              ].map((m) => (
                <div key={m.k} className="flex flex-col">
                  <span className="eyebrow">{m.k}</span>
                  <span className={`font-mono text-2xl font-semibold tabular-nums ${m.c}`}>{m.v.toLocaleString("en-IN")}</span>
                </div>
              ))}
            </div>
          </article>

          {blindPick ? (
            blindPick
          ) : live?.leaderboard?.length ? (
            <LiveLeaderboard rows={live.leaderboard} options={options} goal={goal} />
          ) : live && !live.blindPicked && options.length ? (
            <p className={`${card} p-4 text-sm text-muted`}>
              Make your blind pick (or skip it) to watch the live leaderboard. We hide the ranking until then so we can honestly compare it with your own choice.
            </p>
          ) : null}
        </div>

        <div className="flex flex-col gap-6 lg:col-span-4">
          <article className={`${card} flex flex-col gap-3 p-6`}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-muted">Progress</span>
              <span className="font-mono text-sm font-medium tabular-nums text-fg">{pctDone}%</span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-stone-200" role="progressbar" aria-valuenow={pctDone} aria-valuemin={0} aria-valuemax={100} aria-label="Run progress">
              <div className="h-full rounded-full bg-indigo-600 transition-all duration-700" style={{ width: `${pctDone}%` }} />
            </div>
            <WhatsHappening status={p.status} counts={counts} total={total} pctDone={pctDone} buyWord={buyWord} tip={tip} />
            {internal && p.costInr !== undefined ? (
              <div className="border-t border-line-strong pt-3 font-mono text-[11px] text-faint">
                Team only · AI cost ₹{p.costInr.toFixed(2)} of ₹{p.costCapInr} cap · {p.doneCalls}/{p.totalCalls} calls
              </div>
            ) : null}
          </article>

          <article className={`${card} flex flex-col gap-4 p-6`}>
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-semibold text-fg">What people are saying</h2>
              <span className="shrink-0 text-xs font-semibold text-faint">Newest first</span>
            </div>
            <ul className="flex flex-col gap-3">
              {(live?.feed ?? []).map((f, i) => {
                const s0 = STATE_LABEL[f.state] ?? STATE_LABEL.past;
                const s = f.state === "buy" ? { ...s0, label: buyWord.toLowerCase() } : s0;
                return (
                  <li key={i} className={`flex flex-col gap-1.5 rounded-lg border border-line-strong p-3 ${i < 2 ? "bg-stone-100" : "bg-white"}`}>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-semibold text-white ${s.avatar}`} aria-hidden="true">
                          {f.who[0]}
                        </span>
                        <span className="truncate text-xs font-semibold text-fg">{f.who}</span>
                      </div>
                      <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${s.pill}`}>{s.label}</span>
                    </div>
                    <p className="text-xs leading-[18px] text-muted">“{f.quote}”</p>
                  </li>
                );
              })}
              {!live?.feed?.length ? <li className="text-sm text-faint">Reactions will appear here as people see your ads.</li> : null}
            </ul>
          </article>
        </div>
      </div>
      {err ? <p className="text-sm text-red-600">{err}</p> : null}
    </section>
  );
}

/**
 * Replaces "You can leave" (9 Dec 2026): that line read as permission to tab away, and the page went quiet while
 * waiting. This instead narrates what's actually happening right now, grounded in this run's live numbers, and
 * rotates every 4s (driven by the `tip` counter from the parent) so the panel never looks frozen.
 */
function WhatsHappening({
  status,
  counts,
  total,
  pctDone,
  buyWord,
  tip,
}: {
  status: string;
  counts: SwarmCounts;
  total: number;
  pctDone: number;
  buyWord: string;
  tip: number;
}) {
  const lines: string[] =
    status === "preparing"
      ? ["Matching people from your existing audience first.", "If your exact audience is small, the rest come from the general pool.", "This sets up once per run, then everyone reacts in parallel."]
      : status === "aggregating" || status === "diagnosing"
        ? ["Everyone has reacted. Scoring each ad now.", "Working out why the winner won, and what to fix.", "Almost there — the report is next."]
        : total
          ? [
              `${counts.seen.toLocaleString("en-IN")} of ${total.toLocaleString("en-IN")} people have reacted so far.`,
              counts.stopped ? `${counts.stopped.toLocaleString("en-IN")} stopped scrolling for at least one ad.` : "Watching who stops scrolling for which ad.",
              counts.clicked ? `${counts.clicked.toLocaleString("en-IN")} have clicked through.` : "So far, most people are scrolling past — that's normal.",
              counts.wouldBuy ? `${counts.wouldBuy.toLocaleString("en-IN")} would ${buyWord.toLowerCase().replace("would ", "")}.` : `Watching for who would ${buyWord.toLowerCase().replace("would ", "")}.`,
              `${pctDone}% through this round.`,
            ]
          : ["Getting the audience ready to react."];
  return (
    <div className="pt-1">
      <p key={tip % lines.length} className="min-h-[2.5rem] text-xs text-muted transition-opacity duration-500">
        {lines[tip % lines.length]}
      </p>
    </div>
  );
}

/**
 * "Who's seeing your ads": the audience the run chose, live. While people are being built it says how many;
 * once the crowd is picked it shows the sector share (e.g. 280 of 400 are FMCG shoppers) and the rest.
 */
function AudienceCard({ a, total, status }: { a: Audience; total: number; status: string }) {
  const people = a.picked ?? total;
  const kind = a.pool === "real_estate" ? "property buyers and browsers" : a.sector ? `${a.sector.toLowerCase()} shoppers` : "people like your customer";
  const share = a.relevant !== null && people ? Math.round((100 * a.relevant) / people) : null;
  const building = status === "preparing" && a.building > 0;
  return (
    <section aria-label="Who's seeing your ads" className="flex flex-col gap-4 rounded-xl border border-line-strong bg-white p-6 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <span className="text-xs font-semibold uppercase tracking-wide text-indigo-600">Who&apos;s seeing your ads</span>
        <h2 className="font-display text-lg font-semibold text-fg">
          {a.pool === "real_estate" ? "Real-estate audience" : a.sector ? `Matched to ${a.sector}` : "Matched to your target"}
        </h2>
        <p className="text-sm text-muted">
          {building
            ? `Building ${a.building.toLocaleString("en-IN")} more ${kind} from Indian population data so your crowd matches your target${a.built ? ` · ${a.built.toLocaleString("en-IN")} built so far` : ""}.`
            : a.relevant !== null && people
              ? `${a.relevant.toLocaleString("en-IN")} of ${people.toLocaleString("en-IN")} people are ${kind}; the other ${(people - a.relevant).toLocaleString("en-IN")} come from your wider target, because Meta also shows ads to people outside the category.`
              : a.pool === "real_estate"
                ? `${people.toLocaleString("en-IN")} simulated people in the market for property: buyers, investors and family co-deciders.`
                : a.sector
                  ? `We're picking mostly ${kind} for this run, plus some of your wider target, like Meta would.`
                  : `${people.toLocaleString("en-IN")} simulated people built from Indian population data to match your target.`}
          {!building && a.built ? ` ${a.built.toLocaleString("en-IN")} of them were built for this run.` : ""}
        </p>
      </div>
      {share !== null ? (
        <div className="flex shrink-0 flex-col gap-2 sm:w-56">
          <div className="flex items-baseline justify-between">
            <span className="font-mono text-2xl font-semibold tabular-nums text-indigo-600">{share}%</span>
            <span className="text-xs text-faint">{a.sector ?? "in category"}</span>
          </div>
          <div className="flex h-2.5 overflow-hidden rounded-full bg-stone-200" role="img" aria-label={`${share}% ${kind}, ${100 - share}% wider target`}>
            <div className="h-full bg-indigo-600" style={{ width: `${share}%` }} />
          </div>
          <div className="flex justify-between text-xs text-muted">
            <span>In the category</span>
            <span>Wider target</span>
          </div>
        </div>
      ) : building ? (
        <span className="inline-flex shrink-0 items-center gap-2 rounded-full bg-indigo-100 px-3 py-1 text-xs font-semibold text-indigo-900">
          <span className="h-3 w-3 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent motion-reduce:animate-none" aria-hidden="true" />
          Building people
        </span>
      ) : null}
    </section>
  );
}
