import { requireBrand } from "@/lib/context";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { addHypothesis, setHypothesisStatus } from "@/app/actions/misc";
import { PastPerformance } from "./performance";
import { Badge, BarList, Button, Card, EmptyState, Field, LinkButton, PageHeader, Tabs } from "@/components/ui";

type SP = Promise<Record<string, string | undefined>>;
const TAG_GROUPS = ["angle", "format", "language", "offer", "faces"] as const;
const MIN_BRANDS_FOR_BENCHMARK = 3;

type Row = { ctr: number | null; spend_inr: number | null; ad_name: string; creatives: { tags: Record<string, string> } | null };

function groupCtr(rows: Row[], key: string) {
  const groups: Record<string, { n: number; ctrSum: number; spend: number }> = {};
  for (const r of rows) {
    const v = r.creatives?.tags?.[key];
    if (!v || r.ctr === null) continue;
    const g = (groups[v] ??= { n: 0, ctrSum: 0, spend: 0 });
    g.n++;
    g.ctrSum += Number(r.ctr);
    g.spend += Number(r.spend_inr) || 0;
  }
  return Object.entries(groups)
    .map(([value, g]) => ({ value, n: g.n, avgCtr: g.ctrSum / g.n, spend: g.spend }))
    .sort((a, b) => b.avgCtr - a.avgCtr);
}

export const maxDuration = 60;

export default async function DiscoveryPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const tab = sp.tab ?? "performance";
  const ctx = await requireBrand();
  const supabase = await createClient();


  let body: React.ReactNode = null;

  if (tab === "performance") {
    const level = (["campaign", "adset", "ad"].includes(sp.level ?? "") ? sp.level : "campaign") as "campaign" | "adset" | "ad";
    const sort = (["spend", "results", "cpr", "ctr", "roas"].includes(sp.sort ?? "") ? sp.sort : "spend") as "spend" | "results" | "cpr" | "ctr" | "roas";
    body = <PastPerformance brandId={ctx.brand.id} level={level} sort={sort} error={sp.analyse_error} />;
  }

  if (tab === "insights") {
    const { data } = await supabase.from("past_ads").select("ad_name, ctr, spend_inr, creatives(tags)").eq("brand_id", ctx.brand.id);
    const rows = (data ?? []) as unknown as Row[];
    const tagged = rows.filter((r) => r.creatives && r.ctr !== null);
    const sorted = rows.filter((r) => r.ctr !== null).sort((a, b) => Number(b.ctr) - Number(a.ctr));
    body = rows.length ? (
      <div className="space-y-5">
        <p className="text-sm text-muted">
          {rows.length} past ads, {tagged.length} with tags and results. Bars show average CTR per group; groups with few ads are noisy.
        </p>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {TAG_GROUPS.map((k) => {
            const g = groupCtr(rows, k);
            return (
              <Card key={k} title={`By ${k}`}>
                {g.length ? (
                  <BarList rows={g.slice(0, 6).map((x) => ({ label: <span className="capitalize">{x.value}</span>, value: x.avgCtr, note: `${x.n} ads` }))} format={(v) => `${v.toFixed(2)}%`} />
                ) : (
                  <p className="text-sm text-faint">No tagged ads with results.</p>
                )}
              </Card>
            );
          })}
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <Card title="Your best ads by CTR">
            <BarList rows={sorted.slice(0, 5).map((r) => ({ label: r.ad_name, value: Number(r.ctr) }))} format={(v) => `${v.toFixed(2)}%`} />
          </Card>
          <Card title="Your weakest ads by CTR">
            <ul className="flex flex-col gap-2.5 text-[13px]">
              {sorted.slice(-5).reverse().map((r, i) => (
                <li key={i} className="flex gap-3">
                  <span className="min-w-0 truncate">{r.ad_name}</span>
                  <span className="ml-auto font-mono text-red-600">{Number(r.ctr).toFixed(2)}%</span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    ) : (
      <EmptyState title="No past ads yet" action={<LinkButton href="/brand?tab=data">Import past ads</LinkButton>}>
        Import a Meta CSV on the Brand page and upload the matching creatives to see which hooks, offers and languages won.
      </EmptyState>
    );
  }

  if (tab === "hypotheses") {
    const { data: hs } = await supabase.from("hypotheses").select("*").eq("brand_id", ctx.brand.id).order("created_at", { ascending: false });
    body = (
      <div className="grid gap-6 lg:grid-cols-[1fr_1.4fr]">
        <Card title="New idea to test">
          <form action={addHypothesis} className="space-y-3">
            <Field label="Idea to test"><textarea name="text" required rows={3} className="input" placeholder="e.g. Face-to-camera trust angle in Hindi beats discount-led statics for Tier 2 women" /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Segment"><input name="segment" className="input" /></Field>
              <Field label="Angle"><input name="angle" className="input" /></Field>
            </div>
            <Button>Save</Button>
          </form>
        </Card>
        <div className="space-y-2">
          {hs?.length ? hs.map((h) => (
            <div key={h.id} className="glass rounded-2xl p-5">
              <div className="flex items-start justify-between gap-3">
                <p className="text-[15px] leading-snug">{h.text}</p>
                <Badge tone={h.status === "simulated" ? "green" : h.status === "dropped" ? "gray" : "indigo"}>{h.status}</Badge>
              </div>
              <div className="mt-1 text-xs text-stone-500">{[h.segment, h.angle].filter(Boolean).join(" · ")}</div>
              <div className="mt-3 flex gap-2">
                <LinkButton href={`/simulations/new?hypothesis=${h.id}`} variant="secondary">Simulate this</LinkButton>
                {h.status !== "dropped" ? (
                  <form action={setHypothesisStatus}><input type="hidden" name="id" value={h.id} /><input type="hidden" name="status" value="dropped" /><Button variant="ghost">Drop</Button></form>
                ) : null}
              </div>
            </div>
          )) : <EmptyState title="No ideas yet">Write down an angle, offer or audience you want to try. Then simulate it in one click.</EmptyState>}
        </div>
      </div>
    );
  }

  if (tab === "benchmarks") {
    // Cross-brand, anonymised: only pooled figures leave the server, and only with enough brands
    const admin = createAdminClient();
    const category = ctx.brand.category;
    let rows: Row[] = [];
    let brandCount = 0;
    if (category) {
      const { data: brands } = await admin.from("brands").select("id").ilike("category", category);
      const ids = (brands ?? []).map((b) => b.id);
      brandCount = ids.length;
      if (brandCount >= MIN_BRANDS_FOR_BENCHMARK) {
        const { data } = await admin.from("past_ads").select("ad_name, ctr, spend_inr, creatives(tags)").in("brand_id", ids);
        rows = (data ?? []) as unknown as Row[];
      }
    }
    body = !category ? (
      <EmptyState title="Set the brand category first" action={<LinkButton href="/brand">Edit brand</LinkButton>} />
    ) : brandCount < MIN_BRANDS_FOR_BENCHMARK ? (
      <EmptyState title="Not enough data yet">
        Benchmarks for “{category}” appear once at least {MIN_BRANDS_FOR_BENCHMARK} brands in this category have shared past ads (currently {brandCount}). Only pooled, anonymised figures are shown.
      </EmptyState>
    ) : (
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {TAG_GROUPS.map((k) => {
          const g = groupCtr(rows, k);
          return (
            <Card key={k} title={`${category}: by ${k}`}>
              <BarList rows={g.slice(0, 6).map((x) => ({ label: <span className="capitalize">{x.value}</span>, value: x.avgCtr, note: `${x.n} ads` }))} format={(v) => `${v.toFixed(2)}%`} />
            </Card>
          );
        })}
      </div>
    );
  }

  const b = ctx.brand;
  const who = [b.age_range ? `Age ${b.age_range}` : null, b.genders, b.target_tiers?.length ? b.target_tiers.join(", ") : null, b.languages?.length ? b.languages.join(", ") : null].filter(Boolean);
  return (
    <div className="space-y-6">
      <PageHeader eyebrow={b.name} title="Discovery" subtitle="Who you sell to, what has worked before, and ideas worth testing next." />
      <section className="glass relative overflow-hidden rounded-2xl p-6">
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-[radial-gradient(circle,rgba(14,165,198,0.16),transparent_65%)]" aria-hidden="true" />
        <div className="flex flex-wrap items-center gap-4">
          <div>
            <div className="eyebrow">Who you sell to</div>
            <div className="mt-2 flex flex-wrap gap-2">
              {who.length ? who.map((w) => <span key={String(w)} className="rounded-full border border-line px-3 py-1 text-[13px]">{w}</span>) : <span className="text-sm text-muted">Set your audience on the Brand page.</span>}
            </div>
          </div>
          <div className="ml-auto flex gap-2">
            <LinkButton href="/brand" variant="secondary">Edit audience</LinkButton>
            <LinkButton href="/simulations/new">Test ads on this audience</LinkButton>
          </div>
        </div>
      </section>
      <Tabs
        active={tab}
        tabs={[
          { key: "performance", label: "Past performance", href: "/discovery" },
          { key: "insights", label: "By creative type", href: "/discovery?tab=insights" },
          { key: "hypotheses", label: "Ideas to test", href: "/discovery?tab=hypotheses" },
          { key: "benchmarks", label: "Category benchmarks", href: "/discovery?tab=benchmarks" },
        ]}
      />
      {body}
    </div>
  );
}
