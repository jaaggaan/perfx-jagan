import Link from "next/link";
import { notFound } from "next/navigation";
import { requireBrand } from "@/lib/context";
import { createClient } from "@/lib/supabase/server";
import { signedUrls } from "@/lib/thumbs";
import { Thumb } from "@/components/thumb";
import { autoTag, deleteCreative, updateCreative } from "@/app/actions/creative";
import { makeVariations, toggleVariationKeep, variationToBrief } from "@/app/actions/studio";
import { VARIATION_AXES } from "@/lib/engine/variations";
import { SubmitButton } from "@/components/submit-button";
import { can } from "@/lib/permissions";
import { Badge, Button, Card, Field, PageHeader, date, inr } from "@/components/ui";

import { TAG_FIELDS } from "@/lib/tags";
import { ExtractFramesButton } from "@/components/extract-frames";

const TAG_GROUPS = [...new Set(TAG_FIELDS.map((f) => f.group))];

export const maxDuration = 60; // writing variations is one AI call

export default async function CreativeDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { id } = await params;
  const sp = await searchParams;
  const ctx = await requireBrand();
  const supabase = await createClient();
  const { data: c } = await supabase.from("creatives").select("*").eq("id", id).eq("brand_id", ctx.brand.id).maybeSingle();
  if (!c) notFound();
  const [{ data: past }, { data: variations }] = await Promise.all([
    supabase.from("past_ads").select("ad_name, start_date, spend_inr, ctr, roas").eq("creative_id", id),
    supabase.from("creative_variations").select("*").eq("creative_id", id).order("created_at", { ascending: false }),
  ]);
  const canStudio = can(ctx, "studio");
  const frames = (Array.isArray(c.frames) ? c.frames : []) as { path: string; sec: number }[];
  const urls = await signedUrls([c.file_path, ...frames.map((f) => f.path)]);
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
      {sp.tag_error ? (
        <p role="alert" className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <strong>Auto-tag didn&apos;t work.</strong> {sp.tag_error} Try again in a minute; if it keeps failing, add a short description under the tags and save, so the audience can still read the ad.
        </p>
      ) : null}
      <div className="grid gap-6 md:grid-cols-[280px_1fr]">
        <div className="glass h-fit rounded-2xl p-3">
          {c.kind === "video" && c.file_path && urls.get(c.file_path) ? (
            <video src={urls.get(c.file_path)} controls className="w-full rounded-xl" />
          ) : (
            <Thumb url={c.file_path ? urls.get(c.file_path) : undefined} kind={c.kind} name={c.name} size="tall" />
          )}
          {c.kind === "video" ? (
            <div className="mt-3 space-y-2">
              <div className="text-xs text-faint">{frames.length ? "What the audience sees (key frames)" : "No key frames yet: the audience only reads the description."}</div>
              {frames.length ? (
                <div className="grid grid-cols-3 gap-1.5">
                  {frames.map((f) => (
                    <figure key={f.path} className="overflow-hidden rounded-lg border border-line">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={urls.get(f.path)} alt={`Frame at ${f.sec}s`} className="aspect-[9/16] w-full object-cover" />
                      <figcaption className="px-1 py-0.5 text-center font-mono text-[10px] text-faint">{f.sec}s</figcaption>
                    </figure>
                  ))}
                </div>
              ) : null}
              {c.file_path && urls.get(c.file_path) ? <ExtractFramesButton creativeId={c.id} brandId={ctx.brand.id} videoUrl={urls.get(c.file_path)!} hasFrames={frames.length > 0} /> : null}
            </div>
          ) : null}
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
              {c.kind === "video" ? (
                <div className="col-span-2"><Field label="Spoken words / voiceover (optional)"><textarea name="transcript" rows={2} defaultValue={c.transcript ?? ""} className="input" /></Field></div>
              ) : null}
            </div>
          </Card>
          <Card title="Tags (v1)" actions={<span className="text-xs text-faint">Editing marks tags as checked by your team</span>}>
            <div className="space-y-4">
              {TAG_GROUPS.map((g) => (
                <div key={g}>
                  <div className="eyebrow mb-2">{g}</div>
                  <div className="grid grid-cols-2 gap-3">
                    {TAG_FIELDS.filter((f) => f.group === g).map((f) => (
                      <Field key={f.key} label={f.label}><input name={`tag_${f.key}`} defaultValue={tags[f.key] ?? ""} placeholder={f.values} title={f.values} className="input" /></Field>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </Card>
          <Button>Save</Button>
        </form>
      </div>
      <Card title="Make variations" actions={<span className="text-xs text-faint">Copy + concept for each variant</span>}>
        {canStudio ? (
          <form action={makeVariations} className="flex flex-col gap-4">
            <input type="hidden" name="creative_id" value={c.id} />
            <div>
              <span className="label">What should change?</span>
              <div className="flex flex-wrap gap-2">
                {Object.entries(VARIATION_AXES).map(([k, label], i) => (
                  <label key={k} className="flex h-9 cursor-pointer items-center gap-2 rounded-full border border-line px-3.5 text-[13px] transition hover:border-line-strong has-[:checked]:border-indigo-500 has-[:checked]:bg-indigo-50 has-[:checked]:text-indigo-700">
                    <input type="checkbox" name="axis" value={k} defaultChecked={i < 2} className="sr-only" />
                    {label}
                  </label>
                ))}
              </div>
            </div>
            <div className="flex flex-wrap items-end gap-3">
              <label className="block">
                <span className="label">Variants per change</span>
                <select name="per_axis" defaultValue="2" className="input w-28">
                  <option value="1">1</option>
                  <option value="2">2</option>
                  <option value="3">3</option>
                </select>
              </label>
              <SubmitButton pending="Writing variations…">Make variations</SubmitButton>
            </div>
          </form>
        ) : (
          <p className="text-sm text-muted">Your role can view variations but not make new ones.</p>
        )}

        <div className="mt-5 grid gap-3 md:grid-cols-2">
          <div className="flex flex-col gap-2 rounded-2xl border border-dashed border-line-strong p-4">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold">Image and video variations</span>
              <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700">Coming soon</span>
            </div>
            <p className="text-[13px] leading-relaxed text-muted">Resize to every placement, swap backgrounds and on-screen text, and generate new visuals from a winning ad.</p>
          </div>
          {(variations ?? []).map((v) => (
            <div key={v.id} className={`flex flex-col gap-2 rounded-2xl border p-4 ${v.kept ? "border-emerald-300 bg-emerald-50" : "border-line"}`}>
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-medium capitalize text-indigo-700">{v.axis}</span>
                <span className="text-sm font-semibold">{v.title}</span>
              </div>
              {v.hook ? <p className="text-[15px] font-medium leading-snug">“{v.hook}”</p> : null}
              <dl className="grid gap-1 text-[13px] text-stone-600">
                {v.on_screen_text ? <div><dt className="inline text-faint">On screen: </dt><dd className="inline">{v.on_screen_text}</dd></div> : null}
                {v.headline ? <div><dt className="inline text-faint">Headline: </dt><dd className="inline">{v.headline}</dd></div> : null}
                {v.primary_text ? <div><dt className="inline text-faint">Primary text: </dt><dd className="inline">{v.primary_text}</dd></div> : null}
                {v.visual_direction ? <div><dt className="inline text-faint">Visual: </dt><dd className="inline">{v.visual_direction}</dd></div> : null}
              </dl>
              {(v.script as { sec: string; shot: string; text: string }[]).length ? (
                <details className="text-[13px]">
                  <summary className="cursor-pointer text-indigo-700">Script</summary>
                  <ol className="mt-2 space-y-1.5">
                    {(v.script as { sec: string; shot: string; text: string }[]).map((b, i) => (
                      <li key={i} className="flex gap-3"><span className="w-12 shrink-0 font-mono text-xs text-faint">{b.sec}s</span><span>{b.shot}{b.text ? <span className="text-muted"> — “{b.text}”</span> : null}</span></li>
                    ))}
                  </ol>
                </details>
              ) : null}
              {canStudio ? (
                <div className="mt-auto flex gap-2 pt-1">
                  <form action={toggleVariationKeep}><input type="hidden" name="id" value={v.id} /><input type="hidden" name="kept" value={String(v.kept)} /><Button variant="secondary">{v.kept ? "Kept ✓" : "Keep"}</Button></form>
                  {v.brief_id ? <Link href={`/creative/studio/${v.brief_id}`} className="inline-flex h-10 items-center text-sm text-indigo-700">Open brief →</Link> : <form action={variationToBrief}><input type="hidden" name="id" value={v.id} /><Button variant="ghost">Send to Studio</Button></form>}
                </div>
              ) : null}
            </div>
          ))}
        </div>
      </Card>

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
