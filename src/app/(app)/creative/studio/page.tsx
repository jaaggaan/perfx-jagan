import Link from "next/link";
import { requireBrand } from "@/lib/context";
import { createClient } from "@/lib/supabase/server";
import { createBrief } from "@/app/actions/studio";
import { Badge, Button, Card, Field, PageHeader, date } from "@/components/ui";

type SP = Promise<Record<string, string | undefined>>;

export default async function StudioPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const ctx = await requireBrand();
  const supabase = await createClient();
  const { data: briefs } = await supabase.from("briefs").select("*").eq("brand_id", ctx.brand.id).order("created_at", { ascending: false });
  // Briefs written from test reports (stored on each simulation)
  const { data: tested } = await supabase.from("simulations").select("id, name, report_ai").eq("brand_id", ctx.brand.id).not("report_ai", "is", null).order("created_at", { ascending: false });
  const KIND: Record<string, string> = { variations: "3 variations of the winner", fix: "Fixed version", new_angle: "New angles" };
  const fromTests = (tested ?? []).flatMap((s) => {
    const ai = (s.report_ai ?? {}) as { briefs?: Record<string, { title?: string; at?: string }>; requests?: Record<string, string> };
    return Object.entries(ai.briefs ?? {}).map(([key, b]) => {
      const [kind, option] = key.split(":");
      return { key: `${s.id}:${key}`, simName: s.name, title: b.title ?? KIND[kind] ?? "Brief", kind: KIND[kind] ?? kind, at: b.at ?? null, requested: ai.requests?.[key] ?? null, href: `/simulations/${s.id}/brief?kind=${kind}${option && option !== "all" ? `&option=${option}` : ""}` };
    });
  }).sort((a, b) => (b.at ?? "").localeCompare(a.at ?? ""));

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

  const all = briefs ?? [];
  const cols = [
    { key: "draft", title: "Briefs", dot: "bg-violet", items: all.filter((b) => b.status === "draft") },
    { key: "prod", title: "In production", dot: "bg-amber-700", items: all.filter((b) => b.status !== "draft" && b.status !== "delivered") },
    { key: "ready", title: "Ready to test", dot: "bg-lime", items: all.filter((b) => b.status === "delivered") },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={<Link href="/creative" className="hover:text-fg">← Ad Creative</Link>}
        title="Studio"
        subtitle="Turn a winner's “why” into the next round of ads: a brief, AI hooks and copy, and a production request."
      />

      <Card title="Briefs from your tests">
        {fromTests.length ? (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {fromTests.map((b) => (
              <Link key={b.key} href={b.href} className="flex flex-col gap-2 rounded-2xl border border-line p-4 transition hover:border-indigo-300">
                <div className="flex items-start justify-between gap-2">
                  <span className="text-sm font-semibold leading-snug">{b.title}</span>
                  {b.requested ? <Badge tone="amber">Quote requested</Badge> : <Badge tone="green">Ready to share</Badge>}
                </div>
                <span className="text-xs text-muted">{b.kind} · from &ldquo;{b.simName}&rdquo;</span>
                <span className="mt-auto text-xs text-faint">{b.requested ? `Asked our team ${date(b.requested)}` : b.at ? `Written ${date(b.at)}` : ""} · Open to share with your designer or get a quote →</span>
              </Link>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted">Open a test&apos;s Detailed report and use the brief buttons under &ldquo;What to do next&rdquo;. Every brief lands here, ready to share with your designer or to get made by our team.</p>
        )}
      </Card>

      <section className="grid gap-4 md:grid-cols-3">
        {cols.map((c) => (
          <div key={c.key} className="glass flex flex-col gap-3 rounded-2xl p-4">
            <div className="flex items-center gap-2">
              <span className={`h-2 w-2 rounded-full ${c.dot}`} aria-hidden="true" />
              <span className="text-sm font-semibold">{c.title}</span>
              <span className="ml-auto font-mono text-xs text-faint">{c.items.length}</span>
            </div>
            {c.items.length ? (
              c.items.map((b) => (
                <Link key={b.id} href={`/creative/studio/${b.id}`} className="rounded-xl border border-line bg-stone-50 p-3 transition hover:border-indigo-200">
                  <div className="text-sm font-medium">{b.title}</div>
                  <div className="mt-1 text-xs text-faint">{[b.angle, b.offer, b.language, b.format].filter(Boolean).join(" · ") || "No details yet"} · {date(b.created_at)}</div>
                </Link>
              ))
            ) : (
              <p className="rounded-xl border border-dashed border-line px-3 py-6 text-center text-xs text-faint">Nothing here yet</p>
            )}
          </div>
        ))}
      </section>

      <Card title={prefill ? "New brief from the winner" : "New brief"} actions={prefill ? <Badge tone="green">Pre-filled from your simulation</Badge> : null}>
        <form action={createBrief} className="grid gap-4 md:grid-cols-2">
          {sp.from ? <input type="hidden" name="from_simulation_id" value={sp.from} /> : null}
          <div className="md:col-span-2"><Field label="Title"><input name="title" required className="input" defaultValue={prefill?.title ?? ""} /></Field></div>
          <Field label="Angle"><input name="angle" className="input" defaultValue={prefill?.angle ?? ""} placeholder="trust / price / quality…" /></Field>
          <Field label="Offer"><input name="offer" className="input" defaultValue={prefill?.offer ?? ""} /></Field>
          <Field label="Language"><input name="language" className="input" defaultValue={prefill?.language ?? ""} placeholder="Hinglish" /></Field>
          <Field label="Format"><input name="format" className="input" placeholder="Reel / static / carousel" /></Field>
          <div className="md:col-span-2"><Field label="Who it's for"><input name="segment" className="input" placeholder="e.g. Tier 2 women 25–34, COD buyers" /></Field></div>
          <div className="md:col-span-2"><Field label="Notes and fixes to apply"><textarea name="notes" rows={3} className="input" defaultValue={prefill?.notes ?? ""} /></Field></div>
          <div><Button>Create brief</Button></div>
        </form>
      </Card>
    </div>
  );
}
