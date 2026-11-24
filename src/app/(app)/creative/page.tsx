import Link from "next/link";
import { requireBrand } from "@/lib/context";
import { createClient } from "@/lib/supabase/server";
import { signedUrls } from "@/lib/thumbs";
import { can } from "@/lib/permissions";
import { UploadCreative } from "@/components/upload-creative";
import { Thumb } from "@/components/thumb";
import { createOptionSet, deleteOptionSet } from "@/app/actions/creative";
import { Badge, Button, Card, EmptyState, Field, LinkButton, PageHeader, Tabs } from "@/components/ui";

type SP = Promise<Record<string, string | undefined>>;

export default async function CreativePage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const tab = sp.tab ?? "library";
  const ctx = await requireBrand();
  const supabase = await createClient();

  const [{ data: creatives }, { data: sets }, { data: competitors }] = await Promise.all([
    supabase.from("creatives").select("*").eq("brand_id", ctx.brand.id).order("created_at", { ascending: false }),
    supabase.from("option_sets").select("id, name, created_at, option_set_items(id, label)").eq("brand_id", ctx.brand.id).order("created_at", { ascending: false }),
    supabase.from("brand_competitors").select("id, name").eq("brand_id", ctx.brand.id).order("created_at"),
  ]);
  const urls = await signedUrls((creatives ?? []).map((c) => c.file_path));
  const filter = sp.status;
  const shown = (creatives ?? []).filter((c) => !filter || c.status === filter);

  const STATUS_TONE: Record<string, "gray" | "indigo" | "amber" | "green"> = { draft: "gray", simulated: "indigo", live: "amber", winner: "green", competitor: "amber" };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={ctx.brand.name}
        title="Ad Creative"
        subtitle="Every ad is tagged automatically: hook, format, offer, angle, language, faces."
        actions={
          <>
            <LinkButton href="/creative/studio" variant="secondary">Studio</LinkButton>
            <UploadCreative brandId={ctx.brand.id} competitors={competitors ?? []} competitorId={sp.competitor} canAddCompetitor={can(ctx, "edit_brand")} />
          </>
        }
      />
      <Tabs
        active={tab}
        tabs={[
          { key: "library", label: "Library", href: "/creative", count: creatives?.length ?? 0 },
          { key: "sets", label: "Ad sets", href: "/creative?tab=sets", count: sets?.length ?? 0 },
        ]}
      />

      {tab === "library" ? (
        <>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by status">
            {["", "draft", "simulated", "live", "winner", "competitor"].map((s) => {
              const on = filter === s || (!filter && !s);
              return (
                <Link key={s} href={s ? `/creative?status=${s}` : "/creative"} aria-current={on ? "page" : undefined} className={`inline-flex h-8 items-center rounded-full border px-3.5 text-[13px] font-medium capitalize transition ${on ? "border-line-strong bg-stone-100 text-fg" : "border-line text-muted hover:text-fg"}`}>
                  {s || "All"}
                </Link>
              );
            })}
          </div>
          {shown.length ? (
            <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
              {shown.map((c) => {
                const tags = (c.tags ?? {}) as Record<string, string>;
                return (
                  <Link key={c.id} href={`/creative/${c.id}`} className="glass group flex flex-col gap-2.5 rounded-2xl p-2.5 transition hover:-translate-y-0.5 hover:border-indigo-200">
                    <div className="relative">
                      <Thumb url={c.file_path ? urls.get(c.file_path) : undefined} kind={c.kind} name={c.name} size="tall" />
                      <span className="absolute left-2 top-2"><Badge tone={STATUS_TONE[c.status] ?? "gray"}>{c.status === "competitor" ? `Competitor · ${tags.competitor_brand ?? ""}` : c.status}</Badge></span>
                    </div>
                    <div className="truncate px-1 text-sm font-medium">{c.name}</div>
                    <div className="truncate px-1 text-xs text-faint">
                      {c.tags_source === "none" ? <span className="text-amber-700">Not tagged yet</span> : [tags.language, tags.angle, tags.format].filter(Boolean).join(" · ") || "Tagged"}
                    </div>
                  </Link>
                );
              })}
            </div>
          ) : (
            <EmptyState title="No creatives yet">Upload images or videos. They are tagged automatically (hook, offer, angle, language, faces).</EmptyState>
          )}
        </>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card title="New ad set">
            <form action={createOptionSet} className="space-y-3">
              <Field label="Set name"><input name="name" className="input" placeholder="e.g. Diwali hooks test" /></Field>
              <div>
                <span className="label">Creatives</span>
                <div className="max-h-56 space-y-1.5 overflow-y-auto rounded-xl border border-line p-3 text-sm">
                  {(creatives ?? []).map((c) => (
                    <label key={c.id} className="flex items-center gap-2">
                      <input type="checkbox" name="creative_id" value={c.id} /> {c.name}
                    </label>
                  ))}
                </div>
              </div>
              <Field label="Headline variants (optional)" hint="One per line. Each creative is combined with each variant.">
                <textarea name="headlines" rows={2} className="input" />
              </Field>
              <Field label="Offer variants (optional)" hint="e.g. 20% off / Free gift">
                <textarea name="offers" rows={2} className="input" />
              </Field>
              <Field label="Language variants (optional)" hint="e.g. Hindi / Hinglish / English">
                <textarea name="languages" rows={2} className="input" />
              </Field>
              <p className="text-xs text-muted">Each ad is combined with each variant. A simulation takes 2 to 30 ads.</p>
              <Button>Create set</Button>
            </form>
          </Card>
          <div className="space-y-3">
            {(sets ?? []).length ? (
              (sets ?? []).map((s) => (
                <Card key={s.id} title={s.name} actions={<form action={deleteOptionSet}><input type="hidden" name="id" value={s.id} /><Button variant="ghost">Delete</Button></form>}>
                  <p className="mb-2 text-xs text-muted">{s.option_set_items.length} ads</p>
                  <ul className="max-h-40 overflow-y-auto text-sm text-stone-700">
                    {s.option_set_items.map((i: { id: string; label: string }) => <li key={i.id}>• {i.label}</li>)}
                  </ul>
                  <div className="mt-3"><LinkButton href={`/simulations/new?set=${s.id}`} variant="secondary">Simulate this set</LinkButton></div>
                </Card>
              ))
            ) : (
              <EmptyState title="No ad sets yet">Group ads with headline, offer or language variants to test them together.</EmptyState>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
