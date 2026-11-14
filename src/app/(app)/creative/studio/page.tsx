import Link from "next/link";
import { requireBrand } from "@/lib/context";
import { createClient } from "@/lib/supabase/server";
import { createBrief } from "@/app/actions/studio";
import { Badge, Button, Card, EmptyState, Field, PageHeader, date } from "@/components/ui";

type SP = Promise<Record<string, string | undefined>>;

export default async function StudioPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const ctx = await requireBrand();
  const supabase = await createClient();
  const { data: briefs } = await supabase.from("briefs").select("*").eq("brand_id", ctx.brand.id).order("created_at", { ascending: false });

  let prefill: { title: string; angle: string; offer: string; language: string; notes: string } | null = null;
  if (sp.from) {
    const { data: top } = await supabase
      .from("sim_results")
      .select("top_reasons, simulation_options(label, offer, language, tags), simulations!inner(brand_id, name)")
      .eq("simulation_id", sp.from)
      .eq("simulations.brand_id", ctx.brand.id)
      .eq("rank", 1)
      .maybeSingle();
    if (top) {
      const o = top.simulation_options as unknown as { label: string; offer: string | null; language: string | null; tags: Record<string, string> } | null;
      const sim = top.simulations as unknown as { name: string };
      prefill = {
        title: `Variants of winner: ${o?.label ?? ""}`.slice(0, 100),
        angle: o?.tags?.angle ?? "",
        offer: o?.offer ?? o?.tags?.offer ?? "",
        language: o?.language ?? o?.tags?.language ?? "",
        notes: `From simulation "${sim.name}". Why it won: ${(top.top_reasons as { kind: string; text: string }[]).filter((r) => r.kind === "for").map((r) => r.text).join(" / ")}`,
      };
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Creative Studio" subtitle="Turn a winner's 'why' into new options: a brief, AI copy and hooks, and a production request to the team." />
      <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
        <Card title="New brief">
          <form action={createBrief} className="space-y-3">
            {sp.from ? <input type="hidden" name="from_simulation_id" value={sp.from} /> : null}
            <Field label="Title"><input name="title" required className="input" defaultValue={prefill?.title ?? ""} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Angle"><input name="angle" className="input" defaultValue={prefill?.angle ?? ""} placeholder="trust / price / quality…" /></Field>
              <Field label="Offer"><input name="offer" className="input" defaultValue={prefill?.offer ?? ""} /></Field>
              <Field label="Language"><input name="language" className="input" defaultValue={prefill?.language ?? ""} placeholder="Hinglish" /></Field>
              <Field label="Format"><input name="format" className="input" placeholder="Reel / static / carousel" /></Field>
            </div>
            <Field label="Audience segment"><input name="segment" className="input" placeholder="e.g. Tier 2 women 25-34, COD buyers" /></Field>
            <Field label="Notes"><textarea name="notes" rows={3} className="input" defaultValue={prefill?.notes ?? ""} /></Field>
            <Button>Create brief</Button>
          </form>
        </Card>
        <div className="space-y-2">
          {briefs?.length ? (
            briefs.map((b) => (
              <Link key={b.id} href={`/creative/studio/${b.id}`} className="block rounded-lg border border-stone-200 bg-white p-4 hover:border-stone-400">
                <div className="flex items-center justify-between">
                  <span className="font-medium">{b.title}</span>
                  <Badge tone={b.status === "delivered" ? "green" : b.status === "draft" ? "gray" : "amber"}>{b.status.replace("_", " ")}</Badge>
                </div>
                <div className="mt-1 text-xs text-stone-500">{[b.angle, b.offer, b.language, b.format].filter(Boolean).join(" · ")} · {date(b.created_at)}</div>
              </Link>
            ))
          ) : (
            <EmptyState title="No briefs yet">Start from a simulation winner (“Brief from winner”) or write one here.</EmptyState>
          )}
        </div>
      </div>
    </div>
  );
}
