"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireBrand } from "@/lib/context";
import { generateCopy } from "@/lib/engine/copy";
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
