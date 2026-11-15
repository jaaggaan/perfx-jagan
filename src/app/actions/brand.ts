"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import Papa from "papaparse";
import { createClient } from "@/lib/supabase/server";
import { BRAND_COOKIE, getContext, requireBrand } from "@/lib/context";
import { CONSENT_TEXT, CONSENT_VERSION } from "@/lib/config";
import { assertCan } from "@/lib/permissions";

const num = (v: FormDataEntryValue | null) => {
  const s = String(v ?? "").replace(/[₹,%\s]/g, "");
  return s === "" || Number.isNaN(Number(s)) ? null : Number(s);
};
const list = (v: FormDataEntryValue | null) =>
  String(v ?? "")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);

export async function saveBrand(formData: FormData) {
  const ctx = await getContext();
  if (!ctx.workspace) redirect("/welcome");
  assertCan(ctx, "edit_brand");
  const supabase = await createClient();

  const products = String(formData.get("products") ?? "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [name, price] = line.split(/[-–:|]\s*₹?/).map((x) => x?.trim());
      return { name: name ?? line, price: price ? Number(price.replace(/[^\d.]/g, "")) || null : null };
    });

  const row = {
    workspace_id: ctx.workspace.id,
    name: String(formData.get("name") ?? "").trim(),
    website: String(formData.get("website") ?? "").trim() || null,
    category: String(formData.get("category") ?? "").trim() || null,
    brand_stage: (String(formData.get("brand_stage") ?? "") || null) as "new" | "known" | null,
    products,
    aov_inr: num(formData.get("aov_inr")),
    cod_share_pct: num(formData.get("cod_share_pct")),
    target_cities: String(formData.get("target_cities") ?? "").trim() || null,
    target_tiers: formData.getAll("target_tiers").map(String),
    languages: list(formData.get("languages")),
    age_range: String(formData.get("age_range") ?? "").trim() || null,
    genders: String(formData.get("genders") ?? "").trim() || null,
    kpi: (String(formData.get("kpi") ?? "") || null) as "ROAS" | "CPA" | "CTR" | null,
    kpi_target: num(formData.get("kpi_target")),
    monthly_budget_inr: num(formData.get("monthly_budget_inr")),
    updated_at: new Date().toISOString(),
  };
  if (!row.name) throw new Error("Brand name is required");

  const id = String(formData.get("id") ?? "");
  let brandId = id;
  if (id) {
    const { error } = await supabase.from("brands").update(row).eq("id", id);
    if (error) throw error;
  } else {
    const { data, error } = await supabase.from("brands").insert({ ...row, created_by: ctx.userId }).select("id").single();
    if (error) throw error;
    brandId = data.id;
    (await cookies()).set(BRAND_COOKIE, brandId, { path: "/", httpOnly: true, sameSite: "lax", maxAge: 60 * 60 * 24 * 365 });
  }

  if (formData.get("consent") === "on" && (ctx.isAdmin || ctx.workspace.role === "founder_cmo")) {
    const { data: existing } = await supabase.from("brand_consents").select("id").eq("brand_id", brandId).is("withdrawn_at", null).limit(1);
    if (!existing?.length)
      await supabase.from("brand_consents").insert({ brand_id: brandId, consent_version: CONSENT_VERSION, consent_text: CONSENT_TEXT, accepted_by: ctx.userId });
  }
  revalidatePath("/", "layout");
  redirect("/brand?saved=1");
}

export async function withdrawConsent() {
  const ctx = await requireBrand();
  assertCan(ctx, "consent");
  const supabase = await createClient();
  await supabase
    .from("brand_consents")
    .update({ withdrawn_at: new Date().toISOString(), withdrawn_by: ctx.userId })
    .eq("brand_id", ctx.brand.id)
    .is("withdrawn_at", null);
  revalidatePath("/", "layout");
}

/** Deletes all uploaded past-ad data for the brand (DPDP deletion on request). */
export async function deletePastAds() {
  const ctx = await requireBrand();
  assertCan(ctx, "delete_data");
  const supabase = await createClient();
  await supabase.from("past_ad_imports").delete().eq("brand_id", ctx.brand.id);
  await supabase.from("past_ads").delete().eq("brand_id", ctx.brand.id);
  revalidatePath("/brand");
}

// Common Meta Ads Manager export headers → our fields (lower-cased, matched by "includes")
const COLUMN_HINTS: Record<string, string[]> = {
  ad_name: ["ad name"],
  campaign_name: ["campaign name"],
  start_date: ["reporting starts", "starts", "start date", "day"],
  end_date: ["reporting ends", "ends", "end date"],
  spend_inr: ["amount spent", "spend"],
  impressions: ["impressions"],
  clicks: ["link clicks", "clicks (all)", "clicks"],
  ctr: ["ctr (link click-through rate)", "ctr (all)", "ctr"],
  cpa_inr: ["cost per purchase", "cost per result", "cpa"],
  roas: ["purchase roas", "roas"],
  purchases: ["purchases", "results"],
};

function mapColumns(headers: string[]) {
  const map: Record<string, string> = {};
  for (const [field, hints] of Object.entries(COLUMN_HINTS)) {
    for (const hint of hints) {
      const h = headers.find((x) => x.toLowerCase().trim() === hint) ?? headers.find((x) => x.toLowerCase().includes(hint));
      if (h && !Object.values(map).includes(h)) {
        map[field] = h;
        break;
      }
    }
  }
  return map;
}

const toNum = (v: unknown) => {
  if (v === null || v === undefined) return null;
  const s = String(v).replace(/[₹,%\s]/g, "");
  if (s === "" || s === "-") return null;
  const n = Number(s);
  return Number.isNaN(n) ? null : n;
};
const toDate = (v: unknown) => {
  if (!v) return null;
  const d = new Date(String(v));
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
};

/** Sends the person back to the import screen with a plain-language reason instead of an error page. */
function importProblem(message: string): never {
  redirect("/brand?tab=data&import_error=" + encodeURIComponent(message.slice(0, 400)));
}

export async function importPastAds(formData: FormData) {
  const ctx = await requireBrand();
  assertCan(ctx, "upload_past_ads");
  if (!ctx.hasConsent) importProblem("Give data consent on the Profile tab before uploading past ads.");
  const file = formData.get("file") as File | null;
  if (!file || file.size === 0) importProblem("Choose a CSV file to import.");
  const windowMonths = Number(formData.get("window_months") ?? 12) || 12;

  const text = await file.text();
  const parsed = Papa.parse<Record<string, string>>(text, { header: true, skipEmptyLines: true });
  const headers = parsed.meta.fields ?? [];
  const cols = mapColumns(headers);
  if (!cols.ad_name) {
    const level = headers.some((h) => /ad set name/i.test(h)) ? "ad set" : headers.some((h) => /campaign name/i.test(h)) ? "campaign" : null;
    importProblem(
      level
        ? `This file is a ${level}-level export, so it has no "Ad name" column. In Ads Manager open the Ads tab (not Campaigns or Ad sets), then Reports → Export table data → .csv.`
        : `Couldn't find an "Ad name" column. Columns found: ${headers.slice(0, 12).join(", ")}${headers.length > 12 ? "…" : ""}`,
    );
  }
  if (!parsed.data.length) importProblem("The file has no rows.");

  const supabase = await createClient();
  const { data: creatives } = await supabase.from("creatives").select("id, name").eq("brand_id", ctx.brand.id);
  const byName = new Map((creatives ?? []).map((c) => [c.name.trim().toLowerCase(), c.id]));

  const cutoff = new Date();
  cutoff.setMonth(cutoff.getMonth() - windowMonths);

  const rows = parsed.data
    .map((r) => {
      const ad_name = String(r[cols.ad_name] ?? "").trim();
      if (!ad_name) return null;
      const start = cols.start_date ? toDate(r[cols.start_date]) : null;
      if (start && new Date(start) < cutoff) return null;
      const impressions = cols.impressions ? toNum(r[cols.impressions]) : null;
      const clicks = cols.clicks ? toNum(r[cols.clicks]) : null;
      let ctr = cols.ctr ? toNum(r[cols.ctr]) : null;
      if (ctr === null && impressions && clicks !== null) ctr = (clicks / impressions) * 100;
      return {
        brand_id: ctx.brand.id,
        ad_name,
        campaign_name: cols.campaign_name ? String(r[cols.campaign_name] ?? "") || null : null,
        start_date: start,
        end_date: cols.end_date ? toDate(r[cols.end_date]) : null,
        spend_inr: cols.spend_inr ? toNum(r[cols.spend_inr]) : null,
        impressions,
        clicks,
        ctr,
        cpa_inr: cols.cpa_inr ? toNum(r[cols.cpa_inr]) : null,
        roas: cols.roas ? toNum(r[cols.roas]) : null,
        purchases: cols.purchases ? toNum(r[cols.purchases]) : null,
        creative_id: byName.get(ad_name.toLowerCase()) ?? null,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const { data: imp, error } = await supabase
    .from("past_ad_imports")
    .insert({
      brand_id: ctx.brand.id,
      file_name: file.name,
      window_months: windowMonths,
      row_count: rows.length,
      matched_count: rows.filter((r) => r.creative_id).length,
      column_map: cols,
      created_by: ctx.userId,
    })
    .select("id")
    .single();
  if (error) importProblem("The import couldn't be saved. Try again.");

  for (let i = 0; i < rows.length; i += 500) {
    const { error: e } = await supabase.from("past_ads").insert(rows.slice(i, i + 500).map((r) => ({ ...r, import_id: imp!.id })));
    if (e) importProblem(`Some rows couldn't be saved (${i} of ${rows.length} imported). Check the file has one row per ad.`);
  }
  revalidatePath("/brand");
  redirect("/brand?tab=data&imported=" + rows.length);
}

/** Re-runs the ad-name match after new creatives are uploaded. */
export async function rematchPastAds() {
  const ctx = await requireBrand();
  assertCan(ctx, "upload_past_ads");
  const supabase = await createClient();
  const [{ data: creatives }, { data: ads }] = await Promise.all([
    supabase.from("creatives").select("id, name").eq("brand_id", ctx.brand.id),
    supabase.from("past_ads").select("id, ad_name").eq("brand_id", ctx.brand.id).is("creative_id", null),
  ]);
  const byName = new Map((creatives ?? []).map((c) => [c.name.trim().toLowerCase(), c.id]));
  for (const ad of ads ?? []) {
    const cid = byName.get(ad.ad_name.trim().toLowerCase());
    if (cid) await supabase.from("past_ads").update({ creative_id: cid }).eq("id", ad.id);
  }
  revalidatePath("/brand");
}
