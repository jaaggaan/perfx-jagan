import Link from "next/link";
import { requireBrand } from "@/lib/context";
import { createClient } from "@/lib/supabase/server";
import { createTestPlan } from "@/app/actions/deploy";
import { Badge, Button, Card, EmptyState, Field, PageHeader, date, inr } from "@/components/ui";
import { can } from "@/lib/permissions";

type SP = Promise<Record<string, string | undefined>>;

export default async function DeployPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const ctx = await requireBrand();
  const supabase = await createClient();
  const [{ data: plans }, { data: approved }] = await Promise.all([
    supabase.from("test_plans").select("*").eq("brand_id", ctx.brand.id).order("created_at", { ascending: false }),
    supabase.from("simulations").select("id, name, approvals(version)").eq("brand_id", ctx.brand.id).in("status", ["done", "capped"]).order("created_at", { ascending: false }),
  ]);
  const withApproval = (approved ?? []).filter((s) => (s.approvals as unknown[]).length > 0);

  return (
    <div className="space-y-6">
      <PageHeader title="Deploy" subtitle="Micro-test approved options with a small live budget (₹500–2,000 per ad, 3–7 days) before scaling." />
      <p className="rounded-md border border-stone-200 bg-white px-3 py-2 text-sm text-stone-600">
        Pre-V0: our media buyer launches the test in Meta Ads Manager and enters results here. Push-to-Meta needs Meta App Review (V1).
      </p>
      <div className="grid gap-6 lg:grid-cols-[1fr_1.4fr]">
        <Card title="New test plan">
          {!can(ctx, "deploy") ? (
            <p className="text-sm text-stone-500">Your role can view test plans but not create them.</p>
          ) : withApproval.length ? (
            <form action={createTestPlan} className="space-y-3">
              <Field label="From simulation (approved options)">
                <select name="simulation_id" className="input" defaultValue={sp.sim}>
                  {withApproval.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </Field>
              <Field label="Plan name"><input name="name" className="input" /></Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Budget per ad (₹)" hint="Guide: ₹500–2,000"><input name="budget_per_ad_inr" type="number" defaultValue={1000} min={100} className="input" /></Field>
                <Field label="Days" hint="Guide: 3–7"><input name="days" type="number" defaultValue={5} min={1} max={30} className="input" /></Field>
              </div>
              <Field label="Cities / audience"><input name="cities" className="input" placeholder="e.g. Lucknow, Jaipur; women 22-40" /></Field>
              <Button>Create plan</Button>
            </form>
          ) : (
            <p className="text-sm text-stone-500">Approve options in a finished simulation first.</p>
          )}
        </Card>
        <div className="space-y-2">
          {plans?.length ? (
            plans.map((p) => (
              <Link key={p.id} href={`/deploy/${p.id}`} className="block rounded-lg border border-stone-200 bg-white p-4 hover:border-stone-400">
                <div className="flex items-center justify-between">
                  <span className="font-medium">{p.name}</span>
                  <Badge tone={p.status === "done" ? "green" : p.status === "live" ? "indigo" : "gray"}>{p.status}</Badge>
                </div>
                <div className="mt-1 text-xs text-stone-500">{p.option_ids.length} ads · {inr(p.budget_per_ad_inr)} each · {p.days} days · {date(p.created_at)}</div>
              </Link>
            ))
          ) : (
            <EmptyState title="No test plans yet" />
          )}
        </div>
      </div>
    </div>
  );
}
