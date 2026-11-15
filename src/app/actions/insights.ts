"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireBrand } from "@/lib/context";
import { assertCan } from "@/lib/permissions";
import { VERSIONS } from "@/lib/config";
import { rollUp, type PastRow } from "@/lib/performance";
import { analysePerformance } from "@/lib/engine/insights";

export async function analyseMyAds() {
  const ctx = await requireBrand();
  assertCan(ctx, "studio");
  const supabase = await createClient();
  const { data } = await supabase
    .from("past_ads")
    .select("level, ad_name, adset_name, campaign_name, spend_inr, impressions, clicks, ctr, results, result_type, purchases, roas, cpa_inr, start_date, end_date, creative_id")
    .eq("brand_id", ctx.brand.id)
    .limit(5000);
  const rows = (data ?? []) as PastRow[];
  if (!rows.length) redirect("/discovery?analyse_error=no_data");
  const items = [...rollUp(rows, "campaign"), ...rollUp(rows, "adset"), ...rollUp(rows, "ad")];
  const ids = [...new Set(items.map((x) => x.creativeId).filter((x): x is string => !!x))];
  const tags = new Map<string, Record<string, string>>();
  if (ids.length) {
    const { data: cs } = await supabase.from("creatives").select("id, tags").in("id", ids);
    for (const c of cs ?? []) tags.set(c.id, (c.tags ?? {}) as Record<string, string>);
  }
  let out;
  try {
    out = await analysePerformance({ brand: ctx.brand.name, category: ctx.brand.category, items, tags });
  } catch (e) {
    console.error("analyseMyAds failed", e instanceof Error ? e.message : e);
    redirect("/discovery?analyse_error=failed");
  }
  await supabase.from("brand_insights").insert({
    brand_id: ctx.brand.id,
    content: out.content,
    rows_used: out.rowsUsed,
    model: out.model,
    prompt_version: VERSIONS.insightPrompt,
    created_by: ctx.userId,
  });
  revalidatePath("/discovery");
  redirect("/discovery?tab=performance#analysis");
}
