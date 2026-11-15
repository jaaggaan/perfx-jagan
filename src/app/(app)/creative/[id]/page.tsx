import Link from "next/link";
import { notFound } from "next/navigation";
import { requireBrand } from "@/lib/context";
import { createClient } from "@/lib/supabase/server";
import { signedUrls } from "@/lib/thumbs";
import { Thumb } from "@/components/thumb";
import { autoTag, deleteCreative, updateCreative } from "@/app/actions/creative";
import { Badge, Button, Card, Field, PageHeader, date, inr } from "@/components/ui";

const TAG_FIELDS: [string, string][] = [
  ["hook", "Hook"],
  ["format", "Format"],
  ["angle", "Angle"],
  ["offer", "Offer"],
  ["language", "Language"],
  ["faces", "Faces"],
  ["on_screen_text", "On-screen text"],
  ["cta", "CTA"],
];

export default async function CreativeDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireBrand();
  const supabase = await createClient();
  const { data: c } = await supabase.from("creatives").select("*").eq("id", id).eq("brand_id", ctx.brand.id).maybeSingle();
  if (!c) notFound();
  const { data: past } = await supabase.from("past_ads").select("ad_name, start_date, spend_inr, ctr, roas").eq("creative_id", id);
  const urls = await signedUrls([c.file_path]);
  const tags = (c.tags ?? {}) as Record<string, string>;

  return (
    <div className="max-w-5xl space-y-6">
      <PageHeader
        eyebrow={<Link href="/creative" className="hover:text-fg">← Ad Creative</Link>}
        title={c.name}
        subtitle={<>Tags: <Badge tone={c.tags_source === "human" ? "green" : c.tags_source === "auto" ? "indigo" : "amber"}>{c.tags_source === "none" ? "not tagged yet" : c.tags_source === "human" ? "checked by your team" : "auto-tagged"}</Badge></>}
        actions={
          <>
            <form action={autoTag}><input type="hidden" name="id" value={c.id} /><Button variant="secondary">Re-run auto-tag</Button></form>
            <form action={deleteCreative}><input type="hidden" name="id" value={c.id} /><Button variant="danger">Delete</Button></form>
          </>
        }
      />
      <div className="grid gap-6 md:grid-cols-[280px_1fr]">
        <div className="glass h-fit rounded-2xl p-3">
          {c.kind === "video" && c.file_path && urls.get(c.file_path) ? (
            <video src={urls.get(c.file_path)} controls className="w-full rounded-xl" />
          ) : (
            <Thumb url={c.file_path ? urls.get(c.file_path) : undefined} kind={c.kind} name={c.name} size="tall" />
          )}
        </div>
        <form action={updateCreative} className="space-y-4">
          <input type="hidden" name="id" value={c.id} />
          <Card title="Creative">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Name (must match Meta ad name)"><input name="name" defaultValue={c.name} className="input" /></Field>
              <Field label="Status">
                <select name="status" defaultValue={c.status} className="input">
                  {["draft", "simulated", "live", "winner"].map((s) => <option key={s}>{s}</option>)}
                </select>
              </Field>
              <div className="col-span-2"><Field label="What the ad shows"><textarea name="description" rows={3} defaultValue={c.description ?? ""} className="input" /></Field></div>
              <Field label="Headline"><input name="headline" defaultValue={c.headline ?? ""} className="input" /></Field>
              <Field label="Offer"><input name="offer" defaultValue={c.offer ?? ""} className="input" /></Field>
              <Field label="Language"><input name="language" defaultValue={c.language ?? ""} className="input" /></Field>
              <Field label="Primary text"><input name="primary_text" defaultValue={c.primary_text ?? ""} className="input" /></Field>
            </div>
          </Card>
          <Card title="Tags" actions={<span className="text-xs text-faint">Editing marks tags as checked by your team</span>}>
            <div className="grid grid-cols-2 gap-3">
              {TAG_FIELDS.map(([k, label]) => (
                <Field key={k} label={label}><input name={`tag_${k}`} defaultValue={tags[k] ?? ""} className="input" /></Field>
              ))}
            </div>
          </Card>
          <Button>Save</Button>
        </form>
      </div>
      <Card title="Past results for this ad">
        {past?.length ? (
          <table className="table">
            <thead><tr><th>Ad name</th><th>Start</th><th>Spend</th><th>CTR</th><th>ROAS</th></tr></thead>
            <tbody>
              {past.map((p, i) => (
                <tr key={i}><td>{p.ad_name}</td><td>{date(p.start_date)}</td><td>{inr(p.spend_inr)}</td><td>{p.ctr !== null ? `${Number(p.ctr).toFixed(2)}%` : "–"}</td><td>{p.roas ?? "–"}</td></tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="text-sm text-stone-500">No past results linked. Import a CSV on the Brand page with this exact ad name.</p>
        )}
      </Card>
    </div>
  );
}
