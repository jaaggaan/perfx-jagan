"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireBrand } from "@/lib/context";
import { autoTagCreative } from "@/lib/engine/tagging";
import { createAdminClient } from "@/lib/supabase/admin";
import { assertCan } from "@/lib/permissions";
import { TAG_KEYS } from "@/lib/tags";
import { cleanSourceUrl } from "@/lib/competitors";

type Frame = { path: string; sec: number };

/** Saves video key frames + spoken words. Separate from the insert so the app still works before migration 0017. */
/** Motion note in its own update, so the app still works before migration 0034 (creatives.motion). */
async function saveMotion(brandId: string, creativeId: string, motion: string | undefined) {
  if (!motion?.trim()) return;
  const { error } = await createAdminClient().from("creatives").update({ motion: motion.trim().slice(0, 1000) }).eq("id", creativeId).eq("brand_id", brandId);
  if (error) console.error("saveMotion failed (run migration 0034?)", error.message);
}

async function saveFrames(brandId: string, creativeId: string, frames: Frame[] | undefined, transcript: string | undefined) {
  const clean = (frames ?? []).filter((f) => typeof f?.path === "string" && f.path.startsWith(brandId + "/") && Number.isFinite(Number(f.sec))).slice(0, 8);
  const patch: Record<string, unknown> = {};
  if (clean.length) patch.frames = clean.map((f) => ({ path: f.path, sec: Number(f.sec) }));
  if (transcript !== undefined) patch.transcript = transcript.trim().slice(0, 4000) || null;
  if (!Object.keys(patch).length) return;
  const { error } = await createAdminClient().from("creatives").update(patch).eq("id", creativeId).eq("brand_id", brandId);
  if (error) console.error("saveFrames failed (run migration 0017?)", error.message);
}

export async function createCreative(input: {
  name: string;
  kind: "image" | "video" | "carousel";
  file_path: string | null;
  description?: string;
  headline?: string;
  primary_text?: string;
  offer?: string;
  language?: string;
  frames?: Frame[];
  transcript?: string;
  /** Motion measured from the video in the browser (video-frames.ts): cuts, still and moving seconds */
  motion?: string;
  /** Competitor benchmarking: this is that competitor's ad (id from the brand's competitor list). */
  competitor_id?: string;
  source_url?: string;
}) {
  const ctx = await requireBrand();
  assertCan(ctx, "creatives");
  if (input.file_path && !input.file_path.startsWith(ctx.brand.id + "/")) throw new Error("Bad file path");
  const supabase = await createClient();
  let compTags: Record<string, unknown> = {};
  if (input.competitor_id) {
    const { data: comp } = await supabase.from("brand_competitors").select("id, name, familiarity").eq("id", input.competitor_id).eq("brand_id", ctx.brand.id).maybeSingle();
    if (!comp) throw new Error("That competitor isn't on this brand's list.");
    compTags = { competitor: true, competitor_id: comp.id, competitor_brand: comp.name, competitor_familiarity: comp.familiarity };
  }
  const { data, error } = await supabase
    .from("creatives")
    .insert({
      brand_id: ctx.brand.id,
      name: input.name.trim(),
      kind: input.kind,
      file_path: input.file_path,
      description: input.description?.trim() || null,
      headline: input.headline?.trim() || null,
      primary_text: input.primary_text?.trim() || null,
      offer: input.offer?.trim() || null,
      language: input.language?.trim() || null,
      tags: compTags,
      // Competitor ads are reference material, never something this brand runs
      status: input.competitor_id ? "competitor" : undefined,
      created_by: ctx.userId,
    })
    .select("id")
    .single();
  if (error) throw error;
  await saveFrames(ctx.brand.id, data.id, input.frames, input.transcript);
  await saveMotion(ctx.brand.id, data.id, input.motion);
  const source = cleanSourceUrl(input.source_url);
  if (source) {
    const { error: srcErr } = await createAdminClient().from("creatives").update({ source_url: source }).eq("id", data.id).eq("brand_id", ctx.brand.id);
    if (srcErr) console.error("source_url not saved (run migration 0018?)", srcErr.message);
  }

  // Competitor ads never match this brand's past results
  if (input.competitor_id) {
    try {
      await autoTagCreative(data.id);
    } catch {}
    revalidatePath("/creative");
    return data.id as string;
  }

  // Link any past ads with the same ad name (system step, allowed for every role)
  await createAdminClient()
    .from("past_ads")
    .update({ creative_id: data.id })
    .eq("brand_id", ctx.brand.id)
    .ilike("ad_name", input.name.trim())
    .is("creative_id", null);

  // Auto-tag straight away; a failure (e.g. no API key yet) leaves the creative untagged
  try {
    await autoTagCreative(data.id);
  } catch {}
  revalidatePath("/creative");
  return data.id as string;
}

export async function updateCreative(formData: FormData) {
  const ctx = await requireBrand();
  assertCan(ctx, "creatives");
  const id = String(formData.get("id"));
  const supabase = await createClient();
  // Keep keys the form doesn't show (meta interests, competitor flags, tag version); overwrite only the v1 tags
  const { data: current } = await supabase.from("creatives").select("tags").eq("id", id).eq("brand_id", ctx.brand.id).maybeSingle();
  const edited = Object.fromEntries(TAG_KEYS.filter((k) => formData.has(`tag_${k}`)).map((k) => [k, String(formData.get(`tag_${k}`) ?? "").trim()]));
  const tags = { ...((current?.tags ?? {}) as Record<string, unknown>), ...edited };
  const { error } = await supabase
    .from("creatives")
    .update({
      name: String(formData.get("name") ?? "").trim(),
      description: String(formData.get("description") ?? "").trim() || null,
      headline: String(formData.get("headline") ?? "").trim() || null,
      primary_text: String(formData.get("primary_text") ?? "").trim() || null,
      offer: String(formData.get("offer") ?? "").trim() || null,
      language: String(formData.get("language") ?? "").trim() || null,
      status: String(formData.get("status") ?? "draft"),
      tags,
      tags_source: "human",
    })
    .eq("id", id)
    .eq("brand_id", ctx.brand.id);
  if (error) throw error;
  if (formData.has("transcript")) await saveFrames(ctx.brand.id, id, undefined, String(formData.get("transcript") ?? ""));
  revalidatePath(`/creative/${id}`);
}

/** Adds key frames to an existing video (uploaded before frames existed), then re-tags it from what it shows. */
export async function setCreativeFrames(input: { id: string; frames: Frame[]; motion?: string }) {
  const ctx = await requireBrand();
  assertCan(ctx, "creatives");
  const supabase = await createClient();
  const { data } = await supabase.from("creatives").select("id, kind").eq("id", input.id).eq("brand_id", ctx.brand.id).maybeSingle();
  if (!data || data.kind !== "video") throw new Error("Not a video");
  await saveFrames(ctx.brand.id, input.id, input.frames, undefined);
  await saveMotion(ctx.brand.id, input.id, input.motion);
  try {
    await autoTagCreative(input.id);
  } catch {}
  revalidatePath(`/creative/${input.id}`);
}

export async function autoTag(formData: FormData) {
  const ctx = await requireBrand();
  assertCan(ctx, "creatives");
  const id = String(formData.get("id"));
  const supabase = await createClient();
  const { data } = await supabase.from("creatives").select("id").eq("id", id).eq("brand_id", ctx.brand.id).maybeSingle();
  if (!data) throw new Error("Not found");
  // Show a plain reason on the page instead of a server-error screen
  let problem: string | null = null;
  try {
    await autoTagCreative(id);
  } catch (e) {
    problem = e instanceof Error ? e.message : "Auto-tag failed.";
  }
  revalidatePath(`/creative/${id}`);
  revalidatePath("/creative");
  if (problem) redirect(`/creative/${id}?tag_error=${encodeURIComponent(problem.slice(0, 300))}`);
}

export async function deleteCreative(formData: FormData) {
  const ctx = await requireBrand();
  assertCan(ctx, "creatives");
  const id = String(formData.get("id"));
  const supabase = await createClient();
  const { data } = await supabase.from("creatives").select("*").eq("id", id).eq("brand_id", ctx.brand.id).maybeSingle();
  const framePaths = (Array.isArray(data?.frames) ? (data.frames as Frame[]) : []).map((f) => f.path);
  const files = [data?.file_path, ...framePaths].filter((x): x is string => Boolean(x));
  if (files.length) await supabase.storage.from("creatives").remove(files);
  await supabase.from("creatives").delete().eq("id", id).eq("brand_id", ctx.brand.id);
  revalidatePath("/creative");
  redirect("/creative");
}

export async function createOptionSet(formData: FormData) {
  const ctx = await requireBrand();
  assertCan(ctx, "creatives");
  const supabase = await createClient();
  const name = String(formData.get("name") ?? "").trim() || "Untitled set";
  const creativeIds = formData.getAll("creative_id").map(String);
  const headlines = lines(formData.get("headlines"));
  const offers = lines(formData.get("offers"));
  const languages = lines(formData.get("languages"));
  if (!creativeIds.length) throw new Error("Pick at least one creative");

  const { data: creatives } = await supabase.from("creatives").select("id, name, headline, primary_text, offer, language").in("id", creativeIds).eq("brand_id", ctx.brand.id);
  const items: { creative_id: string; label: string; headline: string | null; primary_text: string | null; offer: string | null; language: string | null }[] = [];
  for (const c of creatives ?? []) {
    for (const h of headlines.length ? headlines : [c.headline]) {
      for (const o of offers.length ? offers : [c.offer]) {
        for (const l of languages.length ? languages : [c.language]) {
          items.push({
            creative_id: c.id,
            label: [c.name, h && headlines.length ? `"${h}"` : null, o && offers.length ? o : null, l && languages.length ? l : null].filter(Boolean).join(" · "),
            headline: h ?? null,
            primary_text: c.primary_text,
            offer: o ?? null,
            language: l ?? null,
          });
        }
      }
    }
  }
  if (items.length > 30) throw new Error(`That makes ${items.length} options; a simulation takes at most 30. Pick fewer creatives or variants.`);

  const { data: set, error } = await supabase.from("option_sets").insert({ brand_id: ctx.brand.id, name, created_by: ctx.userId }).select("id").single();
  if (error) throw error;
  await supabase.from("option_set_items").insert(items.map((i) => ({ ...i, option_set_id: set.id })));
  revalidatePath("/creative");
  redirect("/creative?tab=sets");
}

export async function deleteOptionSet(formData: FormData) {
  const ctx = await requireBrand();
  assertCan(ctx, "creatives");
  const supabase = await createClient();
  await supabase.from("option_sets").delete().eq("id", String(formData.get("id"))).eq("brand_id", ctx.brand.id);
  revalidatePath("/creative");
}

function lines(v: FormDataEntryValue | null) {
  return String(v ?? "")
    .split("\n")
    .map((x) => x.trim())
    .filter(Boolean);
}
