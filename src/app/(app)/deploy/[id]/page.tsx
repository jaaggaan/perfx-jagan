import Link from "next/link";
import { notFound } from "next/navigation";
import { requireBrand } from "@/lib/context";
import { createClient } from "@/lib/supabase/server";
import { signedUrls } from "@/lib/thumbs";
import { Thumb } from "@/components/thumb";
import { recordResult, setPlanStatus } from "@/app/actions/deploy";
import { Badge, Button, Card, PageHeader, inr } from "@/components/ui";
import { can } from "@/lib/permissions";

export default async function PlanPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireBrand();
  const supabase = await createClient();
  const { data: plan } = await supabase.from("test_plans").select("*").eq("id", id).eq("brand_id", ctx.brand.id).maybeSingle();
  if (!plan) notFound();

  const [{ data: options }, { data: results }, { data: simResults }] = await Promise.all([
    supabase.from("simulation_options").select("id, label, creatives(file_path, kind, name)").in("id", plan.option_ids),
    supabase.from("test_results").select("*").eq("test_plan_id", id).order("recorded_at", { ascending: false }),
    supabase.from("sim_results").select("option_id, rank, click_rate, click_low, click_high").in("option_id", plan.option_ids),
  ]);
  const canDeploy = can(ctx, "deploy");
  const urls = await signedUrls((options ?? []).map((o) => (o.creatives as unknown as { file_path: string | null } | null)?.file_path));

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={<Link href="/deploy" className="hover:text-fg">← Deploy</Link>}
        title={plan.name}
        subtitle={`${plan.option_ids.length} ads · ${inr(plan.budget_per_ad_inr)} per ad · ${plan.days} days${plan.cities ? ` · ${plan.cities}` : ""}`}
        actions={
          !canDeploy ? <Badge>{plan.status}</Badge> : <form action={setPlanStatus} className="flex items-center gap-2">
            <input type="hidden" name="id" value={plan.id} />
            <Badge tone={plan.status === "done" ? "green" : plan.status === "live" ? "indigo" : "gray"}>{plan.status}</Badge>
            <select name="status" defaultValue={plan.status} className="input h-10 w-auto py-0">
              <option value="planned">planned</option>
              <option value="live">live</option>
              <option value="done">done</option>
            </select>
            <Button variant="secondary">Update</Button>
          </form>
        }
      />
      <section className="grid gap-4 sm:grid-cols-3">
        <div className="glass rounded-2xl p-5"><div className="eyebrow">Total budget</div><div className="mt-2 font-mono text-2xl">{inr(Number(plan.budget_per_ad_inr) * plan.option_ids.length)}</div></div>
        <div className="glass rounded-2xl p-5"><div className="eyebrow">Spent so far</div><div className="mt-2 font-mono text-2xl">{inr((options ?? []).reduce((s, o) => s + (Number(results?.find((r) => r.option_id === o.id)?.spend_inr) || 0), 0))}</div></div>
        <div className="glass rounded-2xl p-5"><div className="eyebrow">Ads with results</div><div className="mt-2 font-mono text-2xl">{(options ?? []).filter((o) => results?.some((r) => r.option_id === o.id)).length} / {plan.option_ids.length}</div></div>
      </section>
      <Card title="Results by ad">
        <p className="mb-4 text-xs text-muted">Enter numbers from Ads Manager. CTR is worked out from clicks ÷ impressions and checked against the prediction in the Ledger.</p>
        <div className="space-y-3">
          {(options ?? []).map((o) => {
            const c = o.creatives as unknown as { file_path: string | null; kind: string; name: string } | null;
            const sr = simResults?.find((r) => r.option_id === o.id);
            const latest = results?.find((r) => r.option_id === o.id);
            return (
              <div key={o.id} className="grid grid-cols-[48px_1fr] gap-4 rounded-2xl border border-line p-4">
                <Thumb url={c?.file_path ? urls.get(c.file_path) : undefined} kind={c?.kind ?? "image"} name={o.label} size="sm" />
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-medium">{o.label}</span>
                    {sr ? <Badge tone="indigo">Audience rank #{sr.rank}</Badge> : null}
                    {latest ? <Badge tone="green">actual CTR {latest.ctr !== null ? `${Number(latest.ctr).toFixed(2)}%` : "–"} · spend {inr(latest.spend_inr)}</Badge> : null}
                  </div>
                  {canDeploy ? <form action={recordResult} className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
                    <input type="hidden" name="test_plan_id" value={plan.id} />
                    <input type="hidden" name="option_id" value={o.id} />
                    <input name="spend_inr" placeholder="Spend ₹" className="input" />
                    <input name="impressions" placeholder="Impressions" className="input" />
                    <input name="clicks" placeholder="Link clicks" className="input" />
                    <input name="cpa_inr" placeholder="CPA ₹" className="input" />
                    <input name="roas" placeholder="ROAS" className="input" />
                    <Button variant="secondary">Save</Button>
                  </form> : null}
                </div>
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
