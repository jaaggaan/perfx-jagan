import Link from "next/link";
import { requireBrand } from "@/lib/context";
import { createClient } from "@/lib/supabase/server";
import { updateLedgerEntry } from "@/app/actions/misc";
import { Badge, Card, EmptyState, PageHeader, Stat, date, pct } from "@/components/ui";
import { can } from "@/lib/permissions";

export default async function LedgerPage() {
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

  return (
    <div className="space-y-6">
      <PageHeader title="Ledger" subtitle="Every approved prediction is logged before launch and compared with real results after." />
      <div className="grid grid-cols-4 gap-3">
        <Stat label="Real predictions" value={real.length} hint="from a real audience (V0+)" />
        <Stat label="Scored" value={scored.length} />
        <Stat label="Hit rate" value={scored.length ? `${Math.round((hits / scored.length) * 100)}%` : "–"} hint="share inside the predicted band" />
        <Stat label="Demo entries" value={(entries ?? []).length - real.length} hint="excluded from accuracy" />
      </div>
      <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
        Demo entries come from test personas. They show how the ledger works and never count towards accuracy. Hit / miss is set by hand until calibration exists (V0).
      </p>
      {entries?.length ? (
        <Card title="Entries">
          <table className="table">
            <thead>
              <tr><th>Locked</th><th>Option</th><th>Simulated click (band)</th><th>Actual CTR</th><th>Status</th><th>Miss cause</th><th>Edits</th><th></th></tr>
            </thead>
            <tbody>
              {entries.map((e) => (
                <tr key={e.id}>
                  <td>{date(e.locked_at)}</td>
                  <td className="max-w-64">
                    <div className="font-medium">{(e.simulation_options as { label: string } | null)?.label}</div>
                    <Link href={`/simulations/${e.simulation_id}`} className="text-xs text-indigo-700">{(e.simulations as { name: string } | null)?.name}</Link>
                    {e.is_demo ? <span className="ml-2"><Badge tone="amber">demo</Badge></span> : null}
                  </td>
                  <td>{pct(e.predicted)} <span className="text-xs text-stone-400">({pct(e.band_low, 0)}–{pct(e.band_high, 0)})</span></td>
                  <td colSpan={4}>
                    <form action={updateLedgerEntry} className="flex items-center gap-2">
                      <fieldset disabled={!can(ctx, "ledger_edit")} className="contents">
                      <input type="hidden" name="id" value={e.id} />
                      <input name="actual_ctr" defaultValue={e.actual_ctr ?? ""} placeholder="CTR %" className="input w-20" />
                      <select name="status" defaultValue={e.status} className="input w-36">
                        <option value="pending">pending</option>
                        <option value="hit">hit</option>
                        <option value="miss">miss</option>
                        <option value="not_enough_data">not enough data</option>
                      </select>
                      <select name="miss_cause" defaultValue={e.miss_cause ?? ""} className="input w-32">
                        <option value="">–</option>
                        <option value="population">population</option>
                        <option value="simulation">simulation</option>
                        <option value="calibration">calibration</option>
                        <option value="external">external</option>
                      </select>
                      <span className="w-10 text-xs text-stone-500">{(e.ledger_history as unknown as { count: number }[])[0]?.count ?? 0}</span>
                      {can(ctx, "ledger_edit") ? <button className="text-xs text-indigo-700">Save</button> : null}
                      </fieldset>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-3 text-xs text-stone-400">Simulated click rate is not a CTR forecast; the two become comparable once calibration is built (V0).</p>
        </Card>
      ) : (
        <EmptyState title="Ledger is empty">Approve options in a finished simulation to log them here.</EmptyState>
      )}
    </div>
  );
}
