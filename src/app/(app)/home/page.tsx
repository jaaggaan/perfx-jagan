import Link from "next/link";
import { getContext } from "@/lib/context";
import { createClient } from "@/lib/supabase/server";
import { Badge, Card, LinkButton, PageHeader, Stat, date } from "@/components/ui";

export default async function HomePage() {
  const ctx = await getContext();
  const supabase = await createClient();
  if (!ctx.brand) {
    return (
      <div className="max-w-2xl">
        <PageHeader title="Welcome to PerfX" subtitle="Start by adding your first brand." />
        <LinkButton href="/brand?new=1">Add a brand</LinkButton>
      </div>
    );
  }
  const b = ctx.brand;
  const [creatives, pastAds, sims, plans, ledger] = await Promise.all([
    supabase.from("creatives").select("id", { count: "exact", head: true }).eq("brand_id", b.id),
    supabase.from("past_ads").select("id", { count: "exact", head: true }).eq("brand_id", b.id),
    supabase.from("simulations").select("id, name, status, created_at, approvals(count)").eq("brand_id", b.id).neq("goal", "backtest").order("created_at", { ascending: false }).limit(5),
    supabase.from("test_plans").select("id, name, status").eq("brand_id", b.id).eq("status", "live"),
    supabase.from("ledger_entries").select("id, status, is_demo").eq("brand_id", b.id),
  ]);

  const running = (sims.data ?? []).filter((s) => ["preparing", "running", "diagnosing"].includes(s.status));
  const awaiting = (sims.data ?? []).filter((s) => ["done", "capped"].includes(s.status) && ((s.approvals as unknown as { count: number }[])[0]?.count ?? 0) === 0);
  const realScored = (ledger.data ?? []).filter((e) => !e.is_demo && (e.status === "hit" || e.status === "miss"));
  const hitRate = realScored.length ? Math.round((realScored.filter((e) => e.status === "hit").length / realScored.length) * 100) + "%" : "–";

  const checklist = [
    { done: ctx.hasConsent, label: "Give data consent", href: "/brand" },
    { done: (pastAds.count ?? 0) > 0, label: "Import past ads (CSV)", href: "/brand" },
    { done: (creatives.count ?? 0) > 0, label: "Upload creatives", href: "/creative" },
    { done: (sims.data ?? []).length > 0, label: "Run first simulation", href: "/simulations/new" },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title={b.name} subtitle={[b.category, b.kpi ? `KPI: ${b.kpi}` : null].filter(Boolean).join(" · ")} actions={<LinkButton href="/simulations/new">New simulation</LinkButton>} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Creatives" value={creatives.count ?? 0} />
        <Stat label="Past ads" value={pastAds.count ?? 0} />
        <Stat label="Live micro-tests" value={plans.data?.length ?? 0} />
        <Stat label="Accuracy to date" value={hitRate} hint="real predictions only" />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Setup checklist">
          <ul className="space-y-2 text-sm">
            {checklist.map((c) => (
              <li key={c.label} className="flex items-center gap-2">
                <span className={`flex h-5 w-5 items-center justify-center rounded-full text-xs ${c.done ? "bg-emerald-600 text-white" : "border border-stone-300"}`}>{c.done ? "✓" : ""}</span>
                {c.done ? <span className="text-stone-500 line-through">{c.label}</span> : <Link href={c.href} className="text-indigo-700">{c.label}</Link>}
              </li>
            ))}
          </ul>
        </Card>
        <Card title="Needs attention">
          <ul className="space-y-2 text-sm">
            {running.map((s) => <li key={s.id}><Badge tone="indigo">running</Badge> <Link href={`/simulations/${s.id}`} className="text-indigo-700">{s.name}</Link></li>)}
            {awaiting.map((s) => <li key={s.id}><Badge tone="amber">awaiting approval</Badge> <Link href={`/simulations/${s.id}`} className="text-indigo-700">{s.name}</Link></li>)}
            {(plans.data ?? []).map((p) => <li key={p.id}><Badge tone="green">live test</Badge> <Link href={`/deploy/${p.id}`} className="text-indigo-700">{p.name}</Link></li>)}
            {!running.length && !awaiting.length && !(plans.data ?? []).length ? <li className="text-stone-500">Nothing pending.</li> : null}
          </ul>
        </Card>
      </div>
      <Card title="Recent simulations">
        <ul className="space-y-1 text-sm">
          {(sims.data ?? []).map((s) => <li key={s.id}><Link href={`/simulations/${s.id}`} className="text-indigo-700">{s.name}</Link> · {s.status} · {date(s.created_at)}</li>)}
          {!(sims.data ?? []).length ? <li className="text-stone-500">None yet.</li> : null}
        </ul>
      </Card>
    </div>
  );
}
