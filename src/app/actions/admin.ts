"use server";
import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/context";
import { createSimulation, type NewOption } from "@/lib/engine/run";
import { OPTIONS_MAX, OPTIONS_MIN, type PresetKey } from "@/lib/config";

/** Back-test: simulate past ads whose real results we already have, then compare. Our team only. */
export async function startBacktest(formData: FormData) {
  const ctx = await requireAdmin();
  const db = createAdminClient();
  const brandId = String(formData.get("brand_id"));
  const pastAdIds = formData.getAll("past_ad_id").map(String);
  const preset = String(formData.get("preset") ?? "quick") as PresetKey;

  const { data: ads } = await db
    .from("past_ads")
    .select("id, ad_name, ctr, creatives(id, name, kind, description, headline, primary_text, offer, language, tags)")
    .eq("brand_id", brandId)
    .in("id", pastAdIds)
    .not("creative_id", "is", null);

  const options: NewOption[] = (ads ?? []).map((a) => {
    const c = a.creatives as unknown as { id: string; name: string; kind: string; description: string | null; headline: string | null; primary_text: string | null; offer: string | null; language: string | null; tags: Record<string, unknown> };
    return {
      label: a.ad_name,
      creative_id: c.id,
      description: c.description,
      headline: c.headline,
      primary_text: c.primary_text,
      offer: c.offer,
      language: c.language,
      format: c.kind,
      tags: c.tags,
      past_ad_id: a.id,
    };
  });
  if (options.length < OPTIONS_MIN || options.length > OPTIONS_MAX)
    throw new Error(`Pick ${OPTIONS_MIN}–${OPTIONS_MAX} past ads that have a matched creative (picked ${options.length}).`);

  const id = await createSimulation({
    brandId,
    name: String(formData.get("name") ?? "").trim() || `Back-test ${new Date().toLocaleDateString("en-IN")}`,
    goal: "backtest",
    preset,
    context: {},
    options,
    createdBy: ctx.userId,
    source: "admin_backtest",
  });
  redirect(`/admin/backtest/${id}`);
}

/** Admin: generate test personas for a segment (max 20 per click). */
export async function generatePersonasAction(formData: FormData) {
  await requireAdmin();
  const num = (k: string) => {
    const v = Number(formData.get(k));
    return Number.isFinite(v) && v > 0 ? v : undefined;
  };
  const count = Math.min(20, Math.max(1, num("count") ?? 5));
  const target = {
    age_min: num("age_min"),
    age_max: num("age_max"),
    genders: formData.getAll("gender").map(String),
    tiers: formData.getAll("tier").map(String),
    interests: formData.getAll("interest").map(String),
    languages: String(formData.get("languages") ?? "").split(",").map((x) => x.trim()).filter(Boolean),
  };
  const { buildPersonas } = await import("@/lib/personas/builder");
  await buildPersonas({ ...target, customer_type: formData.get("customer_type") === "b2b" ? "b2b" : "b2c" }, count, null);
  redirect("/admin?tab=personas");
}
