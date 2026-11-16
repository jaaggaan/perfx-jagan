import Link from "next/link";
import { hasSignal } from "@/lib/signal";
import { getContext } from "@/lib/context";
import { createClient } from "@/lib/supabase/server";
import { Badge, LinkButton, PageHeader, date, ReportButton } from "@/components/ui";
import { can } from "@/lib/permissions";
import { HomeHero } from "@/components/home-hero";

const ACTIVE = ["preparing", "running", "aggregating", "diagnosing"];

export default async function HomePage() {
  const ctx = await getContext();
  const supabase = await createClient();
  if (!ctx.brand) {
    return (
      <div className="max-w-2xl">
        <PageHeader eyebrow="Welcome" title="Let's set up your first brand" subtitle="It takes about two minutes: name, category, who you sell to." />
        <LinkButton href="/brand?new=1">Add a brand</LinkButton>
      </div>
    );
  }
  const b = ctx.brand;
  const [creatives, pastAds, sims, plans, ledger] = await Promise.all([
    supabase.from("creatives").select("id", { count: "exact", head: true }).eq("brand_id", b.id),
    supabase.from("past_ads").select("id", { count: "exact", head: true }).eq("brand_id", b.id),
    supabase
      .from("simulations")
      .select("id, name, status, goal, created_at, done_calls, total_calls, agents_per_run, blind_pick_at, approvals(count), sim_results(rank, win_chance, n, stop_rate, simulation_options(label))")
      .eq("brand_id", b.id)
      .neq("goal", "backtest")
      .order("created_at", { ascending: false })
      .limit(6),
    supabase.from("test_plans").select("id, name, status").eq("brand_id", b.id).eq("status", "live"),
    supabase.from("ledger_entries").select("id, status, is_demo").eq("brand_id", b.id),
  ]);

  const list = sims.data ?? [];
  const running = list.filter((s) => ACTIVE.includes(s.status));
  const awaiting = list.filter((s) => ["done", "capped"].includes(s.status) && ((s.approvals as unknown as { count: number }[])[0]?.count ?? 0) === 0);
  const realScored = (ledger.data ?? []).filter((e) => !e.is_demo && (e.status === "hit" || e.status === "miss"));
  const hits = realScored.filter((e) => e.status === "hit").length;

  const checklist = [
    { done: ctx.hasConsent, label: "Give data consent", href: "/brand" },
    { done: (pastAds.count ?? 0) > 0, label: "Import past ad results (CSV)", href: "/brand" },
    { done: (creatives.count ?? 0) > 0, label: "Upload your ads", href: "/creative" },
    { done: list.length > 0, label: "Run your first simulation", href: "/simulations/new" },
  ];
  const doneCount = checklist.filter((c) => c.done).length;
  const live = running[0];
  const livePct = live && live.total_calls ? Math.round((live.done_calls / live.total_calls) * 100) : 0;
  const today = new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Kolkata" });

  const summary = [
    running.length ? `${running.length} simulation${running.length > 1 ? "s" : ""} running` : null,
    awaiting.length ? `${awaiting.length} report${awaiting.length > 1 ? "s" : ""} waiting for review` : null,
    plans.data?.length ? `${plans.data.length} live test${plans.data.length > 1 ? "s" : ""}` : null,
  ].filter(Boolean);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={today}
        title={b.name}
        subtitle={summary.length ? summary.join(" · ") : "Nothing waiting on you. Test a new set of ads when you're ready."}
      />

      <HomeHero brand={b.name} people={0} canRun={can(ctx, "run_simulations")} live={live ? { id: live.id, name: live.name, pct: livePct } : null} />

      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="glass lift rounded-2xl p-5">
          <div className="eyebrow">Running now</div>
          <div className="mt-2 text-3xl font-semibold tracking-[-0.02em]">{running.length}</div>
          <div className="mt-1.5 text-[13px] text-stone-500">{live ? `${livePct}% through “${live.name}”` : "No runs in progress"}</div>
        </div>
        <div className="glass lift rounded-2xl p-5">
          <div className="eyebrow">Waiting for review</div>
          <div className="mt-2 text-3xl font-semibold tracking-[-0.02em]">{awaiting.length}</div>
          <div className="mt-1.5 text-[13px] text-stone-500">Make your blind pick, then approve</div>
        </div>
        <div className="glass lift rounded-2xl p-5">
          <div className="eyebrow">Live micro-tests</div>
          <div className="mt-2 text-3xl font-semibold tracking-[-0.02em]">{plans.data?.length ?? 0}</div>
          <div className="mt-1.5 text-[13px] text-stone-500">Small real-money checks</div>
        </div>
        {!ctx.isAdmin ? (
          <Link href="/reports" className="glass lift block rounded-2xl p-5">
            <div className="eyebrow">Reports ready</div>
            <div className="mt-2 text-3xl font-semibold tracking-[-0.02em]">{list.filter((s) => ["done", "capped"].includes(s.status)).length}</div>
            <div className="mt-1.5 text-[13px] text-stone-500">Finished tests with a detailed report</div>
          </Link>
        ) : (
        <div className="glass lift rounded-2xl p-5">
          <div className="eyebrow">Prediction accuracy · team</div>
          {realScored.length >= 10 ? (
            <>
              <div className="mt-2 text-3xl font-semibold tracking-[-0.02em]">{Math.round((hits / realScored.length) * 100)}%</div>
              <div className="mt-1.5 text-[13px] text-stone-500">{realScored.length} predictions checked</div>
            </>
          ) : (
            <>
              <div className="mt-3 text-lg font-semibold text-indigo-900">Collecting</div>
              <div className="mt-1.5 text-[13px] text-stone-500">Shown after 10 predictions are checked against real results</div>
            </>
          )}
        </div>
        )}
      </section>

      <section className="grid gap-4 lg:grid-cols-3">
        {live ? (
          <Link href={`/simulations/${live.id}`} className="glass group relative overflow-hidden rounded-2xl p-6 lg:col-span-2">
            <div className="pointer-events-none absolute -right-20 -top-20 h-80 w-80 rounded-full bg-[radial-gradient(circle,rgba(61,220,255,0.18),transparent_65%)]" aria-hidden="true" />
            <div className="flex items-center gap-2.5">
              <span className="h-2 w-2 animate-pulse rounded-full bg-cyan shadow-[0_0_10px_var(--c-cyan)]" aria-hidden="true" />
              <span className="eyebrow text-cyan-ink">Live</span>
              <span className="ml-auto text-[13px] text-stone-500">{live.agents_per_run ? `${live.agents_per_run} people` : "Building audience"}</span>
            </div>
            <div className="mt-4 text-2xl font-semibold tracking-[-0.02em] group-hover:text-indigo-700">{live.name}</div>
            <div className="mt-5 h-2 overflow-hidden rounded-full bg-stone-200">
              <div className="h-full rounded-full bg-gradient-to-r from-cyan via-violet to-lime" style={{ width: `${livePct}%` }} />
            </div>
            <div className="mt-3 flex justify-between text-[13px] text-stone-500">
              <span>Watch the audience react →</span>
              <span className="font-mono text-stone-900">{livePct}%</span>
            </div>
          </Link>
        ) : (
          <div className="glass relative overflow-hidden rounded-2xl p-6 lg:col-span-2">
            <div className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-[radial-gradient(circle,rgba(139,123,255,0.2),transparent_65%)]" aria-hidden="true" />
            <div className="eyebrow">Next step</div>
            <div className="mt-3 max-w-lg text-2xl font-semibold tracking-[-0.02em]">Pick 2–30 ads and see which one your audience would stop, click and buy for.</div>
            <div className="mt-5">{can(ctx, "run_simulations") ? <LinkButton href="/simulations/new">Start a simulation</LinkButton> : null}</div>
          </div>
        )}

        <div className="glass rounded-2xl p-6">
          <div className="flex items-center">
            <span className="eyebrow">Finish setup</span>
            <span className="ml-auto font-mono text-xs text-stone-500">
              {doneCount}/{checklist.length}
            </span>
          </div>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-stone-200">
            <div className="h-full rounded-full bg-gradient-to-r from-cyan to-violet" style={{ width: `${(doneCount / checklist.length) * 100}%` }} />
          </div>
          <ul className="mt-4 space-y-3 text-sm">
            {checklist.map((c) => (
              <li key={c.label} className="flex items-center gap-2.5">
                <span className={`grid h-5 w-5 place-items-center rounded-full text-[11px] ${c.done ? "bg-indigo-100 text-indigo-900" : "border border-line-strong"}`}>{c.done ? "✓" : ""}</span>
                {c.done ? <span className="text-stone-500 line-through">{c.label}</span> : <Link href={c.href} className="text-indigo-700 hover:text-indigo-900">{c.label}</Link>}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="glass overflow-hidden rounded-2xl">
        <div className="flex items-center px-5 pt-5">
          <h2 className="text-[15px] font-semibold">Recent simulations</h2>
          <Link href="/simulations" className="ml-auto text-[13px] text-indigo-700">
            View all
          </Link>
        </div>
        {list.length ? (
          <div className="overflow-x-auto p-2">
            <table className="table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Status</th>
                  <th>Audience&apos;s pick</th>
                  <th>Win chance</th>
                  <th>Date</th><th></th>
                </tr>
              </thead>
              <tbody>
                {list.map((s) => {
                  const top = (s.sim_results as unknown as { rank: number; win_chance: number | null; n: number; stop_rate: number; simulation_options: { label: string } | null }[]).find((r) => r.rank === 1);
                  const clear = hasSignal(s.sim_results as unknown as { n: number; stop_rate: number }[]);
                  const isRunning = ACTIVE.includes(s.status);
                  const isAwaiting = awaiting.some((a) => a.id === s.id);
                  return (
                    <tr key={s.id}>
                      <td>
                        <Link href={`/simulations/${s.id}`} className="font-medium text-stone-900 hover:text-indigo-700">
                          {s.name}
                        </Link>
                      </td>
                      <td>
                        {isRunning ? <Badge tone="indigo">Running</Badge> : isAwaiting ? <Badge tone="amber">{s.blind_pick_at ? "Approve ads" : "Your pick needed"}</Badge> : s.status === "failed" ? <Badge tone="red">Stopped</Badge> : <Badge tone="green">Ready</Badge>}
                      </td>
                      <td className="max-w-56 truncate">{isAwaiting && !s.blind_pick_at ? <span className="text-stone-400">Hidden until you pick</span> : !clear && top ? <span className="text-faint">No clear winner</span> : top?.simulation_options?.label ?? "–"}</td>
                      <td className="font-mono">{(!isAwaiting || s.blind_pick_at) && clear && top?.win_chance ? `${Math.round(Number(top.win_chance) * 100)}%` : "–"}</td>
                      <td className="whitespace-nowrap text-stone-400">{date(s.created_at)}</td>
                      <td className="text-right">{["done", "capped"].includes(s.status) && s.blind_pick_at ? <ReportButton simulationId={s.id} size="sm" label="Report" /> : null}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="px-5 pb-6 pt-3 text-sm text-stone-500">No simulations yet.</p>
        )}
      </section>
    </div>
  );
}
