import Link from "next/link";
import { hasSignal } from "@/lib/signal";
import { getContext } from "@/lib/context";
import { createClient } from "@/lib/supabase/server";
import { date, ReportButton } from "@/components/ui";
import { can } from "@/lib/permissions";
import HeroVeil from "@/components/perfx/HeroVeil";
import SegmentChart from "@/components/perfx/SegmentChart";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/dash/card";
import { Badge } from "@/components/dash/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/dash/table";

const ACTIVE = ["preparing", "running", "aggregating", "diagnosing"];
const PURPLE = "linear-gradient(180deg, #b7acff, #8f80f0)";

// Sample runs, as in the PerfX demo (not real results).
const SAMPLE_RUNS = [
  { date: "16 Dec 2026", name: "Diwali sale reel", variants: 3, status: "Waiting review" },
  { date: "15 Dec 2026", name: "Skincare carousel", variants: 4, status: "Completed" },
  { date: "14 Dec 2026", name: "Festive combo static", variants: 2, status: "Completed" },
  { date: "12 Dec 2026", name: "Protein bar video", variants: 5, status: "Running" },
];
const STATUS_STYLE: Record<string, string> = {
  "Waiting review": "border-[#9E6BFC]/50 bg-[#9E6BFC]/15 text-[#d9ccff]",
  Completed: "border-[#c6f36b]/40 bg-[#c6f36b]/10 text-[#c6f36b]",
  Running: "border-[#9de8ff]/40 bg-[#9de8ff]/10 text-[#9de8ff]",
};
const TONE: Record<string, string> = {
  indigo: "border-[#9E6BFC]/50 bg-[#9E6BFC]/15 text-[#d9ccff]",
  amber: "border-[#f5c451]/40 bg-[#f5c451]/10 text-[#f5d98a]",
  red: "border-[#ff7a7a]/40 bg-[#ff7a7a]/10 text-[#ffb3b3]",
  green: "border-[#c6f36b]/40 bg-[#c6f36b]/10 text-[#c6f36b]",
};

// Stat cards and the rest of the page use the demo's card look.
const CARD = "relative overflow-hidden rounded-2xl border-white/10 bg-[#0c0c11]/40 p-6 text-white backdrop-blur-sm";

export default async function HomePage() {
  const ctx = await getContext();
  const supabase = await createClient();
  if (!ctx.brand) {
    return (
      <div className="max-w-2xl">
        <h1 className="text-[36px] font-medium tracking-[-0.03em]">Let&apos;s set up your first brand</h1>
        <p className="mt-3 text-white/60">It takes about two minutes: name, category, who you sell to.</p>
        <Link href="/brand?new=1" className="mt-6 inline-flex rounded-xl px-6 py-3 text-[14px] font-semibold text-[#14102a]" style={{ background: PURPLE }}>
          Add a brand
        </Link>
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
  const canRun = can(ctx, "run_simulations");

  const stats = [
    { label: "Running now", value: String(running.length), note: live ? `${livePct}% through “${live.name}”` : "No runs in progress" },
    { label: "Waiting for review", value: String(awaiting.length), note: "Make your blind pick, then approve" },
    { label: "Live micro-tests", value: String(plans.data?.length ?? 0), note: "Small real-money checks" },
    {
      label: "Prediction accuracy",
      value: realScored.length >= 10 ? `${Math.round((hits / realScored.length) * 100)}%` : "Collecting",
      note: realScored.length >= 10 ? `${realScored.length} predictions checked` : "Shown after 10 predictions are checked against real results",
    },
  ];

  return (
    <>
      <div>
        <p className="text-[12px] uppercase tracking-[0.18em] text-white/50">{today}</p>
        <h1 className="mt-2 text-[36px] font-medium tracking-[-0.03em]">{b.name}</h1>
        <div className="mt-3 flex items-center gap-3">
          <span className={`inline-flex rounded-full border px-3 py-1 text-[12px] ${awaiting.length ? STATUS_STYLE["Waiting review"] : "border-white/15 text-white/60"}`}>
            {awaiting.length ? `${awaiting.length} report${awaiting.length > 1 ? "s" : ""} waiting for review` : "Nothing waiting on you"}
          </span>
        </div>
      </div>

      {/* Hero card */}
      <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-[#0c0c11]/40 backdrop-blur-sm">
        <div className="pointer-events-none absolute -right-20 -top-20 h-[420px] w-[420px] rounded-full bg-[#9E6BFC]/15 blur-3xl" aria-hidden="true" />
        <div className="relative grid items-center gap-8 p-10 lg:grid-cols-[1.1fr_1fr]">
          <div>
            <p className="text-[12px] uppercase tracking-[0.18em] text-white/50">{b.name} · Simulated Indian audience</p>
            <h2 className="mt-4 text-[40px] font-medium leading-[1.1] tracking-[-0.03em]">
              Know which ad wins <br />
              <span className="bg-gradient-to-r from-[#b7acff] via-[#9de8ff] to-[#c6f36b] bg-clip-text text-transparent">before you spend.</span>
            </h2>
            <p className="mt-5 max-w-lg text-[15px] leading-relaxed text-white/70">
              Simulated shoppers scroll a real-looking feed, stop, watch, click and tell you why. You get a ranked report in minutes.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              {canRun ? (
                <Link href="/simulations/new" className="rounded-xl px-6 py-3 text-[14px] font-semibold text-[#14102a]" style={{ background: PURPLE }}>
                  Test new ads
                </Link>
              ) : null}
              <Link href="/brand" className="rounded-xl border border-white/20 px-6 py-3 text-[14px] text-white hover:bg-white/5">
                See who you sell to
              </Link>
            </div>
            <div className="mt-6 flex flex-wrap gap-5 text-[13px] text-white/70">
              <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-[#9de8ff]" /> Stopped scrolling</span>
              <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-[#b7acff]" /> Clicked</span>
              <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-[#c6f36b]" /> Would buy</span>
            </div>
          </div>
          <div className="flex items-center justify-center">
            <HeroVeil />
          </div>
        </div>
      </div>

      {/* Stat cards */}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {stats.map((s) => (
          <Card key={s.label} className={CARD}>
            <span className="absolute inset-x-0 top-0 h-px" style={{ background: "linear-gradient(90deg, #9E6BFC, #9de8ff, #c6f36b)" }} aria-hidden="true" />
            <p className="text-[11px] uppercase tracking-[0.18em] text-white/50">{s.label}</p>
            <p className={`mt-3 font-medium ${s.value === "Collecting" ? "text-[22px] text-[#b7acff]" : "text-[40px] tracking-[-0.03em]"}`}>{s.value}</p>
            <p className="mt-2 text-[13px] leading-relaxed text-white/55">{s.note}</p>
          </Card>
        ))}
      </div>

      {/* Live run, or the next step, and setup checklist */}
      <div className="grid gap-4 lg:grid-cols-3">
        {live ? (
          <Link href={`/simulations/${live.id}`} className={`${CARD} lg:col-span-2`}>
            <div className="flex items-center gap-2.5">
              <span className="h-2 w-2 animate-pulse rounded-full bg-[#9de8ff]" aria-hidden="true" />
              <span className="text-[12px] uppercase tracking-[0.18em] text-[#9de8ff]">Live</span>
              <span className="ml-auto text-[13px] text-white/50">{live.agents_per_run ? `${live.agents_per_run} people` : "Building audience"}</span>
            </div>
            <div className="mt-4 text-[24px] font-medium tracking-[-0.02em]">{live.name}</div>
            <div className="mt-5 h-2 overflow-hidden rounded-full bg-white/10">
              <div className="h-full rounded-full bg-gradient-to-r from-[#9de8ff] via-[#9E6BFC] to-[#c6f36b]" style={{ width: `${livePct}%` }} />
            </div>
            <div className="mt-3 flex justify-between text-[13px] text-white/55">
              <span>Watch the audience react →</span>
              <span className="text-white">{livePct}%</span>
            </div>
          </Link>
        ) : (
          <div className={`${CARD} lg:col-span-2`}>
            <p className="text-[12px] uppercase tracking-[0.18em] text-white/50">Next step</p>
            <p className="mt-3 max-w-lg text-[24px] font-medium tracking-[-0.02em]">Pick 2–30 ads and see which one your audience would stop, click and buy for.</p>
            <div className="mt-5">
              {canRun ? (
                <Link href="/simulations/new" className="inline-flex rounded-xl px-6 py-3 text-[14px] font-semibold text-[#14102a]" style={{ background: PURPLE }}>
                  Start a simulation
                </Link>
              ) : null}
            </div>
          </div>
        )}

        <div className={CARD}>
          <div className="flex items-center">
            <p className="text-[12px] uppercase tracking-[0.18em] text-white/50">Finish setup</p>
            <span className="ml-auto text-[13px] text-white/50">
              {doneCount}/{checklist.length}
            </span>
          </div>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full bg-gradient-to-r from-[#9de8ff] to-[#9E6BFC]" style={{ width: `${(doneCount / checklist.length) * 100}%` }} />
          </div>
          <ul className="mt-4 space-y-3 text-[13px]">
            {checklist.map((c) => (
              <li key={c.label} className="flex items-center gap-2.5">
                <span className={`grid h-5 w-5 place-items-center rounded-full text-[11px] ${c.done ? "bg-[#9E6BFC]/30 text-white" : "border border-white/20"}`}>{c.done ? "✓" : ""}</span>
                {c.done ? <span className="text-white/45 line-through">{c.label}</span> : <Link href={c.href} className="text-[#b7acff] hover:text-white">{c.label}</Link>}
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Chart and recent runs (sample data, as in the demo) */}
      <div className="grid gap-4 xl:grid-cols-[1fr_1.4fr]">
        <SegmentChart />
        <Card className={CARD}>
          <CardHeader className="p-0">
            <CardTitle className="text-[16px] font-medium">Recent runs</CardTitle>
            <CardDescription className="text-white/50">Sample data for illustration</CardDescription>
          </CardHeader>
          <CardContent className="p-0 pt-4">
            <Table>
              <TableHeader>
                <TableRow className="border-white/10 hover:bg-transparent">
                  <TableHead className="text-white/50">Date</TableHead>
                  <TableHead className="text-white/50">Creative</TableHead>
                  <TableHead className="text-white/50">Variants</TableHead>
                  <TableHead className="text-white/50">Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {SAMPLE_RUNS.map((r) => (
                  <TableRow key={r.name} className="border-white/10 hover:bg-white/[0.03]">
                    <TableCell className="text-white/60">{r.date}</TableCell>
                    <TableCell>{r.name}</TableCell>
                    <TableCell>{r.variants}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className={STATUS_STYLE[r.status]}>
                        {r.status}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      {/* Recent simulations (your real runs) */}
      <section className={`${CARD} p-0`}>
        <div className="flex items-center px-6 pt-6">
          <h2 className="text-[16px] font-medium">Recent simulations</h2>
          <Link href="/simulations" className="ml-auto text-[13px] text-[#b7acff] hover:text-white">
            View all
          </Link>
        </div>
        {list.length ? (
          <div className="overflow-x-auto p-4">
            <table className="w-full text-left text-[13px]">
              <thead>
                <tr className="border-b border-white/10 text-white/50">
                  <th className="px-3 py-3 font-normal">Name</th>
                  <th className="px-3 py-3 font-normal">Status</th>
                  <th className="px-3 py-3 font-normal">Audience&apos;s pick</th>
                  <th className="px-3 py-3 font-normal">Win chance</th>
                  <th className="px-3 py-3 font-normal">Date</th>
                  <th className="px-3 py-3" />
                </tr>
              </thead>
              <tbody>
                {list.map((s) => {
                  const top = (s.sim_results as unknown as { rank: number; win_chance: number | null; n: number; stop_rate: number; simulation_options: { label: string } | null }[]).find((r) => r.rank === 1);
                  const clear = hasSignal(s.sim_results as unknown as { n: number; stop_rate: number }[]);
                  const isRunning = ACTIVE.includes(s.status);
                  const isAwaiting = awaiting.some((a) => a.id === s.id);
                  const tone = isRunning ? "indigo" : isAwaiting ? "amber" : s.status === "failed" ? "red" : "green";
                  const label = isRunning ? "Running" : isAwaiting ? (s.blind_pick_at ? "Approve ads" : "Your pick needed") : s.status === "failed" ? "Stopped" : "Ready";
                  return (
                    <tr key={s.id} className="border-b border-white/5 hover:bg-white/[0.03]">
                      <td className="px-3 py-3">
                        <Link href={`/simulations/${s.id}`} className="font-medium text-white hover:text-[#b7acff]">
                          {s.name}
                        </Link>
                      </td>
                      <td className="px-3 py-3">
                        <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-[12px] ${TONE[tone]}`}>{label}</span>
                      </td>
                      <td className="max-w-56 truncate px-3 py-3">
                        {isAwaiting && !s.blind_pick_at ? <span className="text-white/40">Hidden until you pick</span> : !clear && top ? <span className="text-white/40">No clear winner</span> : top?.simulation_options?.label ?? "–"}
                      </td>
                      <td className="px-3 py-3 font-mono">{(!isAwaiting || s.blind_pick_at) && clear && top?.win_chance ? `${Math.round(Number(top.win_chance) * 100)}%` : "–"}</td>
                      <td className="whitespace-nowrap px-3 py-3 text-white/45">{date(s.created_at)}</td>
                      <td className="px-3 py-3 text-right">{["done", "capped"].includes(s.status) && s.blind_pick_at ? <ReportButton simulationId={s.id} size="sm" label="Report" /> : null}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="px-6 pb-6 pt-3 text-[13px] text-white/50">No simulations yet.</p>
        )}
      </section>
    </>
  );
}
