import Link from "next/link";
import { requireBrand } from "@/lib/context";
import { createClient } from "@/lib/supabase/server";
import { Badge, Card, EmptyState, LinkButton, PageHeader, date } from "@/components/ui";
import { GOALS, type GoalKey } from "@/lib/config";
import { headline, counts } from "@/lib/report";
import type { ResultRow } from "@/components/results-view";

/** Brand report: every finished simulation in one place, with the numbers that matter and patterns across tests. */
export default async function ReportsPage() {
  const ctx = await requireBrand();
  const supabase = await createClient();
  const { data: sims } = await supabase
    .from("simulations")
    .select("id, name, goal, status, created_at, agents_per_run, blind_pick_at, blind_pick_option_id, target, campaign_type, sim_results(*, simulation_options(label, language))")
    .eq("brand_id", ctx.brand.id)
    .neq("goal", "backtest")
    .in("status", ["done", "capped"])
    .order("created_at", { ascending: false });

  const all = (sims ?? []).map((s) => {
    const results = ((s.sim_results ?? []) as unknown as (ResultRow & { simulation_options: { label: string; language: string | null } | null })[]).sort((a, b) => a.rank - b.rank);
    const labels = new Map(results.map((r) => [r.option_id, r.simulation_options?.label ?? "Ad"]));
    const labelOf = (id: string) => labels.get(id) ?? "Ad";
    return { s, results, labelOf, h: headline(results, labelOf), visible: Boolean(s.blind_pick_at) };
  });
  const shown = all.filter((x) => x.visible && x.h);

  if (!all.length)
    return (
      <div className="space-y-6">
        <PageHeader eyebrow={ctx.brand.name} title="Reports" subtitle="Every finished test, with clear numbers and takeaways." />
        <EmptyState title="No finished simulations yet" action={<LinkButton href="/simulations/new">Run a simulation</LinkButton>}>Reports appear here once a test finishes.</EmptyState>
      </div>
    );

  // Totals
  const adsTested = shown.reduce((n, x) => n + x.results.length, 0);
  const reactions = shown.reduce((n, x) => n + x.results.reduce((m, r) => m + Number(r.n), 0), 0);
  const clear = shown.filter((x) => (x.h!.winChance ?? 0) >= 0.8).length;
  const picks = shown.filter((x) => x.s.blind_pick_option_id);
  const agreed = picks.filter((x) => x.results[0]?.option_id === x.s.blind_pick_option_id).length;

  // Patterns across tests: which language wins, average step rates for winners vs the rest
  const winsByLang = new Map<string, { won: number; tested: number }>();
  for (const x of shown)
    for (const r of x.results) {
      const lang = (r as unknown as { simulation_options: { language: string | null } | null }).simulation_options?.language?.trim();
      if (!lang) continue;
      const e = winsByLang.get(lang) ?? { won: 0, tested: 0 };
      e.tested++;
      if (r.rank === 1) e.won++;
      winsByLang.set(lang, e);
    }
  const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
  const winners = shown.map((x) => x.results[0]);
  const rest = shown.flatMap((x) => x.results.slice(1));
  const best = shown.flatMap((x) => x.results.map((r) => ({ x, r }))).sort((a, b) => Number(b.r.click_rate) - Number(a.r.click_rate)).slice(0, 5);

  const patterns: string[] = [];
  if (shown.length) {
    patterns.push(`Across ${shown.length} test${shown.length > 1 ? "s" : ""}, winning ads stopped ${Math.round(avg(winners.map((r) => Number(r.stop_rate))) * 100)}% of people vs ${Math.round(avg(rest.map((r) => Number(r.stop_rate))) * 100)}% for the others, and got ${(avg(winners.map((r) => Number(r.click_rate))) * 100).toFixed(1)}% clicks vs ${(avg(rest.map((r) => Number(r.click_rate))) * 100).toFixed(1)}%.`);
    const langs = [...winsByLang.entries()].filter(([, e]) => e.tested >= 2).sort((a, b) => b[1].won / b[1].tested - a[1].won / a[1].tested);
    if (langs.length >= 2) patterns.push(`By language: ${langs.map(([l, e]) => `${l} won ${e.won} of ${e.tested}`).join(" · ")}.`);
    if (picks.length) patterns.push(`Your blind pick matched the audience's winner in ${agreed} of ${picks.length} tests.`);
    if (shown.length - clear) patterns.push(`${shown.length - clear} test${shown.length - clear > 1 ? "s were" : " was"} a close race (winner under 80% of re-draws): worth a live micro-test before spending.`);
  }

  return (
    <div className="space-y-6">
      <PageHeader eyebrow={ctx.brand.name} title="Reports" subtitle="Every finished test, with clear numbers and takeaways. These are simulated predictions, not live results." />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Tile label="Tests finished" value={String(all.length)} hint={all.length > shown.length ? `${all.length - shown.length} waiting for your pick` : undefined} />
        <Tile label="Ads tested" value={String(adsTested)} />
        <Tile label="Reactions collected" value={reactions.toLocaleString("en-IN")} hint="one per person per ad" />
        <Tile label="Clear winners" value={`${clear} of ${shown.length}`} hint="winner first in 80%+ of re-draws" />
      </div>

      {patterns.length ? (
        <Card title="What we're learning across tests">
          <ul className="space-y-2 text-[15px] leading-relaxed">
            {patterns.map((t, i) => <li key={i} className="flex gap-3"><span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-sky-400" /><span>{t}</span></li>)}
          </ul>
          <p className="mt-3 text-xs text-faint">Compare ads across tests only when the audience was the same. Different audiences give different numbers.</p>
        </Card>
      ) : null}

      <Card title="All tests">
        <div className="overflow-x-auto">
          <table className="table min-w-[900px]">
            <thead>
              <tr><th>Test</th><th>Goal</th><th className="text-right">People</th><th>Winner</th><th className="text-right">Would click</th><th className="text-right">Lead vs #2</th><th>How sure</th><th>Your pick</th><th>Date</th><th className="text-right">Report</th></tr>
            </thead>
            <tbody>
              {all.map(({ s, results, labelOf, h, visible }) => {
                const mine = s.blind_pick_option_id ? results.find((r) => r.option_id === s.blind_pick_option_id) : null;
                return (
                  <tr key={s.id}>
                    <td><Link href={`/simulations/${s.id}`} className="font-medium hover:underline">{s.name}</Link></td>
                    <td className="text-muted">{GOALS[s.goal as GoalKey]}</td>
                    <td className="text-right tabular-nums">{s.agents_per_run}</td>
                    {visible && h ? (
                      <>
                        <td className="max-w-[14rem] truncate" title={h.winner}>{h.winner}</td>
                        <td className="text-right tabular-nums">{h.clicks} of {h.n} <span className="text-xs text-faint">{(h.clickRate * 100).toFixed(1)}%</span></td>
                        <td className="text-right tabular-nums">{h.lead === null ? "–" : h.lead < 1.05 ? "tie" : `${h.lead.toFixed(1)}×`}</td>
                        <td>{h.winChance === null ? <Badge tone="red">not enough</Badge> : h.winChance >= 0.95 ? <Badge tone="green">clear</Badge> : h.winChance >= 0.8 ? <Badge tone="indigo">likely</Badge> : <Badge tone="amber">close race</Badge>}</td>
                        <td className="whitespace-nowrap text-muted">{s.blind_pick_option_id ? (mine?.rank === 1 ? "matched" : `came #${mine?.rank ?? "–"}`) : "skipped"}</td>
                      </>
                    ) : (
                      <td colSpan={5}><Link href={`/simulations/${s.id}`} className="text-amber-500 hover:underline">Make your pick to see the result</Link></td>
                    )}
                    <td className="whitespace-nowrap text-muted">{date(s.created_at)}</td>
                    <td className="text-right">{visible ? <Link href={`/simulations/${s.id}/report`} className="inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-lg border border-line-strong px-3 text-xs font-medium hover:bg-stone-100">Detailed report →</Link> : null}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {best.length ? (
        <Card title="Top ads by clicks, all tests">
          <div className="overflow-x-auto">
            <table className="table min-w-[640px]">
              <thead><tr><th>Ad</th><th>Test</th><th className="text-right">Stopped</th><th className="text-right">Would click</th><th>Rank in its test</th></tr></thead>
              <tbody>
                {best.map(({ x, r }) => {
                  const c = counts(r);
                  return (
                    <tr key={`${x.s.id}-${r.option_id}`}>
                      <td className="max-w-[16rem] truncate font-medium">{x.labelOf(r.option_id)}</td>
                      <td><Link href={`/simulations/${x.s.id}`} className="text-muted hover:underline">{x.s.name}</Link></td>
                      <td className="text-right tabular-nums">{c.stopped} of {c.n}</td>
                      <td className="text-right tabular-nums">{c.clicked} of {c.n} <span className="text-xs text-faint">{(Number(r.click_rate) * 100).toFixed(1)}%</span></td>
                      <td>#{r.rank} of {x.results.length}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      ) : null}
    </div>
  );
}

function Tile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="glass rounded-2xl p-5">
      <div className="eyebrow">{label}</div>
      <div className="mt-2 text-3xl font-semibold tabular-nums">{value}</div>
      {hint ? <div className="mt-1.5 text-xs text-faint">{hint}</div> : null}
    </div>
  );
}
