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
        <Stat label="Real predictions" value={real.length} hint="from a calibrated audience" />
        <Stat label="Checked" value={scored.length} hint="against live results" />
        <Stat label="Inside predicted range" value={scored.length >= 10 ? `${Math.round((hits / scored.length) * 100)}%` : "Collecting"} hint={scored.length >= 10 ? `${hits} of ${scored.length}` : "shown after 10 checked predictions"} />
        <Stat label="Demo entries" value={(entries ?? []).length - real.length} hint="never count toward accuracy" />
      </div>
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
          <table className="table min-w-[860px]">
            <thead>
              <tr><th>Locked</th><th>Ad</th><th>Simulated click (range)</th><th>Status</th><th>Real CTR (%) · result{ctx.isAdmin ? " · miss cause" : ""}</th></tr>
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
                  <td><Badge tone={STATUS[e.status]?.tone ?? "gray"}>{STATUS[e.status]?.label ?? e.status}</Badge></td>
                  <td>
                    <form action={updateLedgerEntry} className="flex items-center gap-2">
                      <fieldset disabled={!can(ctx, "ledger_edit")} className="contents">
                      <input type="hidden" name="id" value={e.id} />
                      <span className="relative">
                        <input name="actual_ctr" inputMode="decimal" defaultValue={e.actual_ctr === null || e.actual_ctr === undefined ? "" : String(+(Number(e.actual_ctr) * 100).toFixed(2))} placeholder="e.g. 1.8" aria-label="Real CTR %" className="input w-24 pr-7" />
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
