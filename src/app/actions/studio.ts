"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireBrand } from "@/lib/context";
import { generateCopy } from "@/lib/engine/copy";
import { generateVariations, VARIATION_AXES, type VariationAxis } from "@/lib/engine/variations";
import { VERSIONS } from "@/lib/config";
import { assertCan } from "@/lib/permissions";

const s = (v: FormDataEntryValue | null) => String(v ?? "").trim() || null;

export async function createBrief(formData: FormData) {
  const ctx = await requireBrand();
  assertCan(ctx, "studio");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("briefs")
    .insert({
      brand_id: ctx.brand.id,
      title: s(formData.get("title")) ?? "Untitled brief",
      from_simulation_id: s(formData.get("from_simulation_id")),
      angle: s(formData.get("angle")),
      offer: s(formData.get("offer")),
      language: s(formData.get("language")),
      format: s(formData.get("format")),
      segment: s(formData.get("segment")),
      notes: s(formData.get("notes")),
      created_by: ctx.userId,
    })
    .select("id")
    .single();
  if (error) throw error;
  redirect(`/creative/studio/${data.id}`);
}

export async function generateForBrief(formData: FormData) {
  const ctx = await requireBrand();
  assertCan(ctx, "studio");
  const supabase = await createClient();
  const id = String(formData.get("brief_id"));
  const { data: brief } = await supabase.from("briefs").select("*").eq("id", id).eq("brand_id", ctx.brand.id).single();
  if (!brief) throw new Error("Not found");

  let winnerInsight: string | null = null;
  if (brief.from_simulation_id) {
    const { data: top } = await supabase
      .from("sim_results")
      .select("top_reasons, simulation_options(label)")
      .eq("simulation_id", brief.from_simulation_id)
      .eq("rank", 1)
      .maybeSingle();
    if (top) {
      const reasons = (top.top_reasons as { kind: string; text: string }[]).filter((r) => r.kind === "for").map((r) => r.text);
      winnerInsight = `Top option "${(top.simulation_options as unknown as { label: string } | null)?.label}" won; people said: ${reasons.join(" / ")}`;
    }
  }

  const out = await generateCopy({
    brand: ctx.brand.name,
    category: ctx.brand.category,
    product: ctx.brand.products?.map((p) => p.name).join(", ") || null,
    angle: brief.angle,
    offer: brief.offer,
    language: brief.language,
    format: brief.format,
    segment: brief.segment,
    notes: brief.notes,
    winnerInsight,
  });
  const rows = [
    ...out.hooks.map((t) => ({ kind: "hook", text: t })),
    ...out.headlines.map((t) => ({ kind: "headline", text: t })),
    ...out.primary_texts.map((t) => ({ kind: "primary_text", text: t })),
  ].map((r) => ({ ...r, brief_id: id, model: out.model, prompt_version: VERSIONS.copyPrompt }));
  await supabase.from("generated_copy").insert(rows);
  revalidatePath(`/creative/studio/${id}`);
}

export async function toggleKeep(formData: FormData) {
  assertCan(await requireBrand(), "studio");
  const supabase = await createClient();
  const id = String(formData.get("id"));
  const kept = formData.get("kept") === "true";
  const { data } = await supabase.from("generated_copy").update({ kept: !kept }).eq("id", id).select("brief_id").single();
  if (data) revalidatePath(`/creative/studio/${data.brief_id}`);
}

export async function requestProduction(formData: FormData) {
  const ctx = await requireBrand();
  assertCan(ctx, "studio");
  const supabase = await createClient();
  const briefId = String(formData.get("brief_id"));
  await supabase.from("production_requests").insert({
    brief_id: briefId,
    due_date: s(formData.get("due_date")),
    deliverables: s(formData.get("deliverables")),
    requested_by: ctx.userId,
  });
  await supabase.from("briefs").update({ status: "requested" }).eq("id", briefId).eq("brand_id", ctx.brand.id);
  revalidatePath(`/creative/studio/${briefId}`);
}

export async function setRequestStatus(formData: FormData) {
  const ctx = await requireBrand();
  assertCan(ctx, "studio");
  const supabase = await createClient();
  const id = String(formData.get("id"));
  const status = String(formData.get("status"));
  const { data } = await supabase.from("production_requests").update({ status }).eq("id", id).select("brief_id").single();
  if (data) {
    await supabase.from("briefs").update({ status: status === "delivered" ? "delivered" : status === "in_production" ? "in_production" : "requested" }).eq("id", data.brief_id).eq("brand_id", ctx.brand.id);
    revalidatePath(`/creative/studio/${data.brief_id}`);
  }
}

/** "Make variations" on an ad: AI writes copy + concept variants along the chosen axes. */
export async function makeVariations(formData: FormData) {
  const ctx = await requireBrand();
  assertCan(ctx, "studio");
  const supabase = await createClient();
  const creativeId = String(formData.get("creative_id"));
  const axes = formData.getAll("axis").map(String).filter((a): a is VariationAxis => a in VARIATION_AXES);
  const perAxis = Math.max(1, Math.min(3, Number(formData.get("per_axis")) || 2));
  if (!axes.length) throw new Error("Pick at least one thing to change");
  const { data: c } = await supabase.from("creatives").select("*").eq("id", creativeId).eq("brand_id", ctx.brand.id).single();
  if (!c) throw new Error("Not found");

  const b = ctx.brand;
  const out = await generateVariations({
    brand: b.name,
    category: b.category,
    ad: { name: c.name, kind: c.kind, description: c.description, headline: c.headline, offer: c.offer, language: c.language, tags: (c.tags ?? {}) as Record<string, string> },
    audience: [b.age_range ? `age ${b.age_range}` : null, b.genders, b.target_tiers?.join(", "), b.languages?.join(", ")].filter(Boolean).join(" · ") || null,
    axes,
    perAxis,
  });
  if (out.variations.length) {
    await supabase.from("creative_variations").insert(
      out.variations.map((v) => ({
        brand_id: b.id,
        creative_id: c.id,
        axis: v.axis,
        title: String(v.title).slice(0, 120),
        hook: v.hook ?? null,
        on_screen_text: v.on_screen_text ?? null,
        headline: v.headline ?? null,
        primary_text: v.primary_text ?? null,
        visual_direction: v.visual_direction ?? null,
        script: Array.isArray(v.script) ? v.script.slice(0, 6) : [],
        model: out.model,
        prompt_version: VERSIONS.variationPrompt,
        created_by: ctx.userId,
      })),
    );
  }
  revalidatePath(`/creative/${c.id}`);
}

export async function toggleVariationKeep(formData: FormData) {
  const ctx = await requireBrand();
  assertCan(ctx, "studio");
  const supabase = await createClient();
  const id = String(formData.get("id"));
  const kept = String(formData.get("kept")) === "true";
  const { data } = await supabase.from("creative_variations").update({ kept: !kept }).eq("id", id).eq("brand_id", ctx.brand.id).select("creative_id").single();
  if (data) revalidatePath(`/creative/${data.creative_id}`);
}

/** Turns one variation into a Studio brief for production. */
export async function variationToBrief(formData: FormData) {
  const ctx = await requireBrand();
  assertCan(ctx, "studio");
  const supabase = await createClient();
  const id = String(formData.get("id"));
  const { data: v } = await supabase.from("creative_variations").select("*, creatives(name, language, offer)").eq("id", id).eq("brand_id", ctx.brand.id).single();
  if (!v) throw new Error("Not found");
  const c = v.creatives as unknown as { name: string; language: string | null; offer: string | null } | null;
  const script = (v.script as { sec: string; shot: string; text: string }[]).map((s) => `${s.sec}s: ${s.shot}${s.text ? ` — “${s.text}”` : ""}`).join("\n");
  const { data: brief } = await supabase
    .from("briefs")
    .insert({
      brand_id: ctx.brand.id,
      title: `${v.title} (variation of ${c?.name ?? "ad"})`.slice(0, 140),
      angle: v.axis === "angle" ? v.title : null,
      offer: c?.offer ?? null,
      language: c?.language ?? null,
      notes: [v.hook ? `Hook: ${v.hook}` : null, v.on_screen_text ? `On-screen: ${v.on_screen_text}` : null, v.headline ? `Headline: ${v.headline}` : null, v.primary_text ? `Primary text: ${v.primary_text}` : null, v.visual_direction ? `Visual: ${v.visual_direction}` : null, script ? `Script:\n${script}` : null].filter(Boolean).join("\n"),
      created_by: ctx.userId,
    })
    .select("id")
    .single();
  if (brief) {
    await supabase.from("creative_variations").update({ brief_id: brief.id, kept: true }).eq("id", id);
    redirect(`/creative/studio/${brief.id}`);
  }
}
