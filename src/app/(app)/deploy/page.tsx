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

  const all = plans ?? [];
  const live = all.filter((p) => p.status === "live");
  const plannedSims = new Set(all.map((p) => p.simulation_id).filter(Boolean));
  const waiting = withApproval.filter((s) => !plannedSims.has(s.id));
  const TONE: Record<string, "green" | "indigo" | "gray"> = { done: "green", live: "indigo", planned: "gray" };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={ctx.brand.name}
        title="Deploy"
        subtitle="A small live test (₹500–2,000 per ad, 3–7 days) checks each prediction with real money before you scale."
      />

      <section className="grid gap-4 sm:grid-cols-3">
        <div className="glass rounded-2xl p-5">
          <div className="eyebrow">Live tests</div>
          <div className="mt-2 text-3xl font-semibold tracking-[-0.02em]">{live.length}</div>
          <div className="mt-1.5 text-[13px] text-muted">Running in Meta Ads Manager</div>
        </div>
        <div className="glass rounded-2xl p-5">
          <div className="eyebrow">Approved, not yet tested</div>
          <div className="mt-2 text-3xl font-semibold tracking-[-0.02em]">{waiting.length}</div>
          <div className="mt-1.5 text-[13px] text-muted">Plan a test to check the prediction</div>
        </div>
        <div className="glass rounded-2xl p-5">
          <div className="eyebrow">How launch works</div>
          <p className="mt-2 text-[13px] leading-relaxed text-muted">Our media buyer launches each test in Meta Ads Manager and adds the results here. Direct launch from PerfX is coming soon.</p>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-3">
          <h2 className="text-[15px] font-semibold">Test plans</h2>
          {all.length ? (
            all.map((p) => (
              <Link key={p.id} href={`/deploy/${p.id}`} className="glass flex items-center gap-4 rounded-2xl p-5 transition hover:border-indigo-200">
                <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${p.status === "live" ? "bg-indigo-50 text-indigo-700" : p.status === "done" ? "bg-emerald-50 text-emerald-700" : "bg-stone-100 text-muted"}`} aria-hidden="true">
                  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"><path d="M21 3 10 14" /><path d="M21 3 14.5 21l-4.5-7-7-4.5z" /></svg>
                </span>
                <div className="min-w-0">
                  <div className="truncate font-medium">{p.name}</div>
                  <div className="mt-1 text-xs text-faint">
                    {p.option_ids.length} ads · {inr(p.budget_per_ad_inr)} each · {p.days} days{p.cities ? ` · ${p.cities}` : ""} · {date(p.created_at)}
                  </div>
                </div>
                <span className="ml-auto"><Badge tone={TONE[p.status] ?? "gray"}>{p.status}</Badge></span>
              </Link>
            ))
          ) : (
            <EmptyState title="No test plans yet">Approve ads in a finished simulation, then plan a small live test here.</EmptyState>
          )}
        </div>

        <Card title="New test plan">
          {!can(ctx, "deploy") ? (
            <p className="text-sm text-muted">Your role can view test plans but not create them.</p>
          ) : withApproval.length ? (
            <form action={createTestPlan} className="space-y-4">
              <Field label="From simulation (approved ads)">
                <select name="simulation_id" className="input" defaultValue={sp.sim ?? waiting[0]?.id}>
                  {withApproval.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Plan name"><input name="name" className="input" placeholder="e.g. Diwali Reels · live check" /></Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Budget per ad (₹)" hint="Guide: ₹500–2,000"><input name="budget_per_ad_inr" type="number" defaultValue={1000} min={100} className="input" /></Field>
                <Field label="Days" hint="Guide: 3–7"><input name="days" type="number" defaultValue={5} min={1} max={30} className="input" /></Field>
              </div>
              <Field label="Cities / audience"><input name="cities" className="input" placeholder="e.g. Lucknow, Jaipur; women 22–40" /></Field>
              <Button>Send to media buyer</Button>
            </form>
          ) : (
            <p className="text-sm text-muted">Approve ads in a finished simulation first.</p>
          )}
        </Card>
      </div>
    </div>
  );
}
