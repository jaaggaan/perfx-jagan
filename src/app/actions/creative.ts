"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireBrand } from "@/lib/context";
import { autoTagCreative } from "@/lib/engine/tagging";
import { createAdminClient } from "@/lib/supabase/admin";
import { assertCan } from "@/lib/permissions";

export async function createCreative(input: {
  name: string;
  kind: "image" | "video" | "carousel";
  file_path: string | null;
  description?: string;
  headline?: string;
  primary_text?: string;
  offer?: string;
  language?: string;
}) {
  const ctx = await requireBrand();
  assertCan(ctx, "creatives");
  if (input.file_path && !input.file_path.startsWith(ctx.brand.id + "/")) throw new Error("Bad file path");
  const supabase = await createClient();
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
      created_by: ctx.userId,
    })
    .select("id")
    .single();
  if (error) throw error;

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
  const tagKeys = ["hook", "format", "angle", "offer", "language", "faces", "on_screen_text", "cta"];
  const tags = Object.fromEntries(tagKeys.map((k) => [k, String(formData.get(`tag_${k}`) ?? "").trim()]));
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
  revalidatePath(`/creative/${id}`);
}

export async function autoTag(formData: FormData) {
  const ctx = await requireBrand();
  assertCan(ctx, "creatives");
  const id = String(formData.get("id"));
  const supabase = await createClient();
  const { data } = await supabase.from("creatives").select("id").eq("id", id).eq("brand_id", ctx.brand.id).maybeSingle();
  if (!data) throw new Error("Not found");
  await autoTagCreative(id);
  revalidatePath(`/creative/${id}`);
}

export async function deleteCreative(formData: FormData) {
  const ctx = await requireBrand();
  assertCan(ctx, "creatives");
  const id = String(formData.get("id"));
  const supabase = await createClient();
  const { data } = await supabase.from("creatives").select("file_path").eq("id", id).eq("brand_id", ctx.brand.id).maybeSingle();
  if (data?.file_path) await supabase.storage.from("creatives").remove([data.file_path]);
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
