import Link from "next/link";
import { requireBrand } from "@/lib/context";
import { createClient } from "@/lib/supabase/server";
import { signedUrls } from "@/lib/thumbs";
import { UploadCreative } from "@/components/upload-creative";
import { Thumb } from "@/components/thumb";
import { createOptionSet, deleteOptionSet } from "@/app/actions/creative";
import { Badge, Button, Card, EmptyState, Field, LinkButton, PageHeader } from "@/components/ui";

type SP = Promise<Record<string, string | undefined>>;

export default async function CreativePage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const tab = sp.tab ?? "library";
  const ctx = await requireBrand();
  const supabase = await createClient();

  const [{ data: creatives }, { data: sets }] = await Promise.all([
    supabase.from("creatives").select("*").eq("brand_id", ctx.brand.id).order("created_at", { ascending: false }),
    supabase.from("option_sets").select("id, name, created_at, option_set_items(id, label)").eq("brand_id", ctx.brand.id).order("created_at", { ascending: false }),
  ]);
  const urls = await signedUrls((creatives ?? []).map((c) => c.file_path));
  const filter = sp.status;
  const shown = (creatives ?? []).filter((c) => !filter || c.status === filter);

  const tabCls = (t: string) => `rounded-md px-3 py-1.5 text-sm ${tab === t ? "bg-white shadow-sm font-medium" : "text-stone-600"}`;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Ad Creative"
        subtitle="Every ad becomes a tagged option. Option sets combine creatives with headline, offer and language variants."
        actions={
          <>
            <LinkButton href="/creative/studio" variant="secondary">Studio</LinkButton>
            <UploadCreative brandId={ctx.brand.id} />
          </>
        }
      />
      <div className="inline-flex gap-1 rounded-lg bg-stone-200/70 p-1">
        <Link href="/creative" className={tabCls("library")}>Library ({creatives?.length ?? 0})</Link>
        <Link href="/creative?tab=sets" className={tabCls("sets")}>Option sets ({sets?.length ?? 0})</Link>
      </div>

      {tab === "library" ? (
        <>
          <div className="flex gap-2 text-sm">
            {["", "draft", "simulated", "live", "winner"].map((s) => (
              <Link key={s} href={s ? `/creative?status=${s}` : "/creative"} className={`rounded px-2 py-1 ${filter === s || (!filter && !s) ? "bg-stone-900 text-white" : "bg-white border border-stone-200"}`}>
                {s || "All"}
              </Link>
            ))}
          </div>
          {shown.length ? (
            <div className="grid grid-cols-2 gap-4 md:grid-cols-4 xl:grid-cols-6">
              {shown.map((c) => (
                <Link key={c.id} href={`/creative/${c.id}`} className="rounded-lg border border-stone-200 bg-white p-2 hover:border-stone-400">
                  <Thumb url={c.file_path ? urls.get(c.file_path) : undefined} kind={c.kind} name={c.name} />
                  <div className="mt-2 truncate text-sm font-medium">{c.name}</div>
                  <div className="mt-1 flex flex-wrap gap-1">
                    <Badge>{c.kind}</Badge>
                    {c.tags_source === "none" ? <Badge tone="amber">untagged</Badge> : <Badge tone="indigo">{(c.tags as Record<string, string>)?.angle || "tagged"}</Badge>}
                    {c.status !== "draft" ? <Badge tone="green">{c.status}</Badge> : null}
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <EmptyState title="No creatives yet">Upload images or videos. They are tagged automatically (hook, offer, angle, language, faces).</EmptyState>
          )}
        </>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card title="New option set">
            <form action={createOptionSet} className="space-y-3">
              <Field label="Set name"><input name="name" className="input" placeholder="e.g. Diwali hooks test" /></Field>
              <div>
                <span className="label">Creatives</span>
                <div className="max-h-56 space-y-1 overflow-y-auto rounded border border-stone-200 p-2 text-sm">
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
              <p className="text-xs text-stone-500">Options = creatives × headlines × offers × languages. A simulation takes 10 to 30 options.</p>
              <Button>Create set</Button>
            </form>
          </Card>
          <div className="space-y-3">
            {(sets ?? []).length ? (
              (sets ?? []).map((s) => (
                <Card key={s.id} title={s.name} actions={<form action={deleteOptionSet}><input type="hidden" name="id" value={s.id} /><Button variant="ghost">Delete</Button></form>}>
                  <p className="mb-2 text-xs text-stone-500">{s.option_set_items.length} options</p>
                  <ul className="max-h-40 overflow-y-auto text-sm text-stone-700">
                    {s.option_set_items.map((i: { id: string; label: string }) => <li key={i.id}>• {i.label}</li>)}
                  </ul>
                  <div className="mt-3"><LinkButton href={`/simulations/new?set=${s.id}`} variant="secondary">Simulate this set</LinkButton></div>
                </Card>
              ))
            ) : (
              <EmptyState title="No option sets yet" />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
