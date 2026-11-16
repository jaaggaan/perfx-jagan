import Link from "next/link";
import { requireBrand } from "@/lib/context";
import { createClient } from "@/lib/supabase/server";
import { updateLedgerEntry } from "@/app/actions/misc";
import { Badge, Card, EmptyState, PageHeader, Stat, Tabs, date, pct } from "@/components/ui";
import { can } from "@/lib/permissions";

export default async function LedgerPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const filter = sp.status ?? "all";
  const ctx = await requireBrand();
  const supabase = await createClient();
  const { data: entries } = await supabase
    .from("ledger_entries")
    .select("*, simulation_options(label), simulations(name), ledger_history(count)")
    .eq("brand_id", ctx.brand.id)
    .order("locked_at", { ascending: false });

  const real = (entries ?? []).filter((e) => !e.is_demo);
  const scored = real.filter((e) => e.status === "hit" || e.status === "miss");
  const hits = scored.filter((e) => e.status === "hit").length;

  // Ranking check (main test until calibration): within each test, does our order match the real order?
  type E = NonNullable<typeof entries>[number];
  const bySim = new Map<string, E[]>();
  for (const e of entries ?? []) bySim.set(e.simulation_id, [...(bySim.get(e.simulation_id) ?? []), e]);
  const rankOf = new Map<string, { ours: number; real: number; n: number }>();
  const tests: { simId: string; name: string; demo: boolean; n: number; ourTop: string; realTop: string; topMatch: boolean; pairs: number; pairsRight: number }[] = [];
  for (const [simId, es] of bySim) {
    const known = es.filter((e) => e.actual_ctr !== null && e.actual_ctr !== undefined);
    if (known.length < 2) continue;
    const ours = [...known].sort((a, b) => Number(b.predicted) - Number(a.predicted));
    const real = [...known].sort((a, b) => Number(b.actual_ctr) - Number(a.actual_ctr));
    known.forEach((e) => rankOf.set(e.id, { ours: ours.indexOf(e) + 1, real: real.indexOf(e) + 1, n: known.length }));
    let pairs = 0, right = 0;
    for (let i = 0; i < known.length; i++)
      for (let j = i + 1; j < known.length; j++) {
        const dp = Number(known[i].predicted) - Number(known[j].predicted);
        const da = Number(known[i].actual_ctr) - Number(known[j].actual_ctr);
        if (dp === 0 || da === 0) continue;
        pairs++;
        if (Math.sign(dp) === Math.sign(da)) right++;
      }
    const label = (e: E) => (e.simulation_options as { label: string } | null)?.label ?? "Ad";
    tests.push({ simId, name: (es[0].simulations as { name: string } | null)?.name ?? "Test", demo: es.every((e) => e.is_demo), n: known.length, ourTop: label(ours[0]), realTop: label(real[0]), topMatch: ours[0].id === real[0].id, pairs, pairsRight: right });
  }
  const realTests = tests.filter((t) => !t.demo);
  const topHits = realTests.filter((t) => t.topMatch).length;
  const allPairs = realTests.reduce((a, t) => a + t.pairs, 0);
  const rightPairs = realTests.reduce((a, t) => a + t.pairsRight, 0);

  const shown = (entries ?? []).filter((e) => filter === "all" || e.status === filter);
  const count = (k: string) => (entries ?? []).filter((e) => e.status === k).length;
  const STATUS: Record<string, { label: string; tone: "gray" | "green" | "red" | "amber" }> = {
    pending: { label: "Pending", tone: "amber" },
    hit: { label: "Hit", tone: "green" },
    miss: { label: "Miss", tone: "red" },
    not_enough_data: { label: "Not enough data", tone: "gray" },
  };

  return (
    <div className="space-y-6">
      <PageHeader eyebrow={ctx.brand.name} title="Accuracy ledger" subtitle="Every approved prediction is locked before launch and checked against real results. Entries are never edited silently: every change is kept." />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Tests checked" value={realTests.length} hint="2+ ads with real results" />
        <Stat label="Our #1 was the real #1" value={realTests.length ? `${topHits} of ${realTests.length}` : "–"} hint={realTests.length ? `${Math.round((topHits / realTests.length) * 100)}% of tests` : "after your first live test"} />
        <Stat label="Ads in the right order" value={allPairs ? `${Math.round((rightPairs / allPairs) * 100)}%` : "–"} hint={allPairs ? `${rightPairs} of ${allPairs} pairs · 50% = chance` : "pairs of ads compared"} />
        <Stat label="Demo entries" value={(entries ?? []).length - real.length} hint="never count toward accuracy" />
      </div>

      <Card title="Ranking check">
        <p className="mb-3 text-sm text-muted">Our main accuracy test for now: in each test, did the ad we ranked #1 also win live, and were the others in the right order? Simulated click rates run higher than real ones, so we compare order, not raw numbers, until our numbers are calibrated to real click rates.</p>
        {tests.length ? (
          <div className="overflow-x-auto">
            <table className="table min-w-[720px]">
              <thead><tr><th>Test</th><th className="text-right">Ads</th><th>Our #1</th><th>Real #1</th><th>Winner</th><th className="text-right">Right order</th></tr></thead>
              <tbody>
                {tests.map((t) => (
                  <tr key={t.simId}>
                    <td><Link href={`/simulations/${t.simId}`} className="hover:underline">{t.name}</Link>{t.demo ? <span className="ml-2"><Badge tone="amber">demo</Badge></span> : null}</td>
                    <td className="text-right tabular-nums">{t.n}</td>
                    <td className="max-w-[14rem] truncate" title={t.ourTop}>{t.ourTop}</td>
                    <td className="max-w-[14rem] truncate" title={t.realTop}>{t.realTop}</td>
                    <td>{t.topMatch ? <Badge tone="green">matched</Badge> : <Badge tone="red">missed</Badge>}</td>
                    <td className="text-right tabular-nums">{t.pairs ? `${t.pairsRight} of ${t.pairs}` : "–"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="text-sm text-faint">Enter the real CTR for 2+ ads from the same test below to see it here.</p>}
      </Card>

      <p className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
        Demo entries come from the test audience. They show how the ledger works and never count towards accuracy.
      </p>
      <Tabs
        active={filter}
        tabs={[
          { key: "all", label: "All", href: "/ledger", count: (entries ?? []).length },
          { key: "pending", label: "Pending", href: "/ledger?status=pending", count: count("pending") },
          { key: "hit", label: "Hits", href: "/ledger?status=hit", count: count("hit") },
          { key: "miss", label: "Misses", href: "/ledger?status=miss", count: count("miss") },
        ]}
      />
      {shown.length ? (
        <Card>
          <div className="overflow-x-auto">
          <table className="table min-w-[1100px]">
            <thead>
              <tr><th>Locked</th><th>Ad</th><th>Simulated click</th><th>Rank: ours → real</th><th title="Whether the real CTR fell in our range. Used once our numbers are calibrated to real click rates.">Range check</th><th>Real CTR (%) · result{ctx.isAdmin ? " · miss cause" : ""}</th></tr>
            </thead>
            <tbody>
              {shown.map((e) => (
                <tr key={e.id}>
                  <td>{date(e.locked_at)}</td>
                  <td className="max-w-64">
                    <div className="font-medium">{(e.simulation_options as { label: string } | null)?.label}</div>
                    <Link href={`/simulations/${e.simulation_id}`} className="text-xs text-indigo-700">{(e.simulations as { name: string } | null)?.name}</Link>
                    {e.is_demo ? <span className="ml-2"><Badge tone="amber">demo</Badge></span> : null}
                  </td>
                  <td className="font-mono">{pct(e.predicted)} <span className="text-xs text-faint">({pct(e.band_low, 0)}–{pct(e.band_high, 0)})</span></td>
                  <td className="whitespace-nowrap">{(() => {
                    const r = rankOf.get(e.id);
                    if (!r) return <span className="text-xs text-faint">needs 2+ results</span>;
                    return <span className="tabular-nums">#{r.ours} → #{r.real} <span className={r.ours === r.real ? "text-emerald-400" : "text-rose-400"}>{r.ours === r.real ? "✓" : "✗"}</span> <span className="text-xs text-faint">of {r.n}</span></span>;
                  })()}</td>
                  <td><Badge tone={STATUS[e.status]?.tone ?? "gray"}>{STATUS[e.status]?.label ?? e.status}</Badge></td>
                  <td>
                    <form action={updateLedgerEntry} className="flex min-w-[34rem] items-center gap-2">
                      <fieldset disabled={!can(ctx, "ledger_edit")} className="contents">
                      <input type="hidden" name="id" value={e.id} />
                      <span className="relative inline-block shrink-0">
                        <input name="actual_ctr" inputMode="decimal" defaultValue={e.actual_ctr === null || e.actual_ctr === undefined ? "" : String(+(Number(e.actual_ctr) * 100).toFixed(2))} placeholder="e.g. 1.8" aria-label="Real CTR %" className="input w-24 min-w-[6rem] pr-7" />
                        <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-faint">%</span>
                      </span>
                      <select name="status" defaultValue={e.status} className="input w-40" aria-label="Result">
                        <option value="pending">pending</option>
                        <option value="hit">hit</option>
                        <option value="miss">miss</option>
                        <option value="not_enough_data">not enough data</option>
                      </select>
                      {ctx.isAdmin ? (
                        <select name="miss_cause" defaultValue={e.miss_cause ?? ""} className="input w-32" aria-label="Miss cause (team only)">
                          <option value="">–</option>
                          <option value="population">population</option>
                          <option value="simulation">simulation</option>
                          <option value="calibration">calibration</option>
                          <option value="external">external</option>
                        </select>
                      ) : (
                        <input type="hidden" name="miss_cause" value={e.miss_cause ?? ""} />
                      )}
                      <span className="whitespace-nowrap text-xs text-faint" title="Changes are kept in history">{(e.ledger_history as unknown as { count: number }[])[0]?.count ?? 0} edits</span>
                      {can(ctx, "ledger_edit") ? <button className="h-9 rounded-lg border border-line-strong px-3 text-xs font-medium hover:bg-stone-100">Save</button> : null}
                      </fieldset>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
          <p className="mt-3 text-xs text-faint">The simulated click rate is a relative signal, not a CTR forecast. Compare rankings, not raw numbers.</p>
        </Card>
      ) : (
        <EmptyState title={filter === "all" ? "Ledger is empty" : "Nothing here"}>Approve ads in a finished simulation to lock their predictions here.</EmptyState>
      )}
    </div>
  );
}
