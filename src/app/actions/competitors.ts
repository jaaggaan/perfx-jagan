"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireBrand } from "@/lib/context";
import { assertCan } from "@/lib/permissions";
import { FAMILIARITY, type Familiarity } from "@/lib/competitors";

const MAX_COMPETITORS = 10;

export async function addCompetitor(formData: FormData) {
  const ctx = await requireBrand();
  assertCan(ctx, "edit_brand");
  const supabase = await createClient();
  const name = String(formData.get("name") ?? "").trim().slice(0, 80);
  if (!name) throw new Error("Add the competitor's name.");
  const fam = String(formData.get("familiarity") ?? "somewhat") as Familiarity;
  const { count } = await supabase.from("brand_competitors").select("id", { count: "exact", head: true }).eq("brand_id", ctx.brand.id);
  if ((count ?? 0) >= MAX_COMPETITORS) throw new Error(`Up to ${MAX_COMPETITORS} competitors per brand.`);
  const { error } = await supabase.from("brand_competitors").insert({
    brand_id: ctx.brand.id,
    name,
    familiarity: fam in FAMILIARITY ? fam : "somewhat",
    instagram: String(formData.get("instagram") ?? "").trim().slice(0, 120) || null,
    website: String(formData.get("website") ?? "").trim().slice(0, 200) || null,
    created_by: ctx.userId,
  });
  if (error) throw new Error(error.code === "23505" ? "That competitor is already on the list." : error.message);
  revalidatePath("/brand");
}

export async function updateCompetitor(formData: FormData) {
  const ctx = await requireBrand();
  assertCan(ctx, "edit_brand");
  const supabase = await createClient();
  const fam = String(formData.get("familiarity") ?? "somewhat") as Familiarity;
  const { error } = await supabase
    .from("brand_competitors")
    .update({ familiarity: fam in FAMILIARITY ? fam : "somewhat" })
    .eq("id", String(formData.get("id")))
    .eq("brand_id", ctx.brand.id);
  if (error) throw error;
  revalidatePath("/brand");
}

export async function removeCompetitor(formData: FormData) {
  const ctx = await requireBrand();
  assertCan(ctx, "edit_brand");
  const supabase = await createClient();
  const { error } = await supabase.from("brand_competitors").delete().eq("id", String(formData.get("id"))).eq("brand_id", ctx.brand.id);
  if (error) throw error;
  revalidatePath("/brand");
}

/** B18: add a competitor from the upload modal's "Whose ads are these?" dropdown. Same table, cap and role rule as addCompetitor. */
export async function addCompetitorInline(input: { name: string; instagram?: string; website?: string }) {
  const ctx = await requireBrand();
  assertCan(ctx, "edit_brand");
  const supabase = await createClient();
  const name = String(input.name ?? "").trim().slice(0, 80);
  if (!name) return { error: "Add the competitor's name." };
  const { count } = await supabase.from("brand_competitors").select("id", { count: "exact", head: true }).eq("brand_id", ctx.brand.id);
  if ((count ?? 0) >= MAX_COMPETITORS) return { error: `Up to ${MAX_COMPETITORS} competitors per brand.` };
  const { data, error } = await supabase
    .from("brand_competitors")
    .insert({
      brand_id: ctx.brand.id,
      name,
      familiarity: "somewhat", // editable later in Brand → Competitors
      instagram: String(input.instagram ?? "").trim().slice(0, 120) || null,
      website: String(input.website ?? "").trim().slice(0, 200) || null,
      created_by: ctx.userId,
    })
    .select("id, name")
    .single();
  if (error) return { error: error.code === "23505" ? "That competitor is already on the list." : error.message };
  revalidatePath("/brand");
  revalidatePath("/creative");
  return { competitor: data as { id: string; name: string } };
}
