"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import Papa from "papaparse";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { BRAND_COOKIE, getContext, requireBrand } from "@/lib/context";
import { CONSENT_TEXT, CONSENT_VERSION } from "@/lib/config";
import { assertCan } from "@/lib/permissions";
import { fetchBrandSite, type SiteProduct } from "@/lib/site-products";

type Product = { name: string; price: number | null };

/** Manual products stay first; site products are added if the name isn't there yet. Max 40. */
function mergeProducts(manual: Product[], site: SiteProduct[]) {
  const have = new Set(manual.map((p) => p.name.toLowerCase()));
  return [...manual, ...site.filter((p) => !have.has(p.name.toLowerCase()))].slice(0, 40);
}

/** Reads the brand's website and saves products, category (if empty) and a one-line about. Returns a status for the page. */
async function readBrandSite(brandId: string, website: string): Promise<{ ok: true; added: number; total: number } | { ok: false; error: string }> {
  const db = createAdminClient();
  const { data: brand } = await db.from("brands").select("products, category").eq("id", brandId).single();
  const manual = ((brand?.products as Product[] | null) ?? []);
  try {
    const r = await fetchBrandSite(website);
    const products = mergeProducts(manual, r.products);
    const meta = { url: r.url, source: r.source, fetched_at: new Date().toISOString(), count: r.products.length, price_range: r.priceRange, cost_inr: Math.round(r.costInr * 100) / 100 };
    const base = { products, ...(brand?.category ? {} : { category: r.category }) };
    const { error } = await db.from("brands").update({ ...base, about: r.about, site_meta: meta }).eq("id", brandId);
    if (error) await db.from("brands").update(base).eq("id", brandId); // migration 0030 not run yet: save products anyway
    return { ok: true, added: products.length - manual.length, total: r.products.length };
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Couldn't read the website.";
    await db.from("brands").update({ site_meta: { url: website, fetched_at: new Date().toISOString(), error: msg } }).eq("id", brandId);
    return { ok: false, error: msg };
  }
}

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
    const since = new Date(Date.now() - 2 * 60 * 1000).toISOString();
    const { data: dupe } = await supabase.from("brands").select("id").eq("workspace_id", ctx.workspace.id).ilike("name", row.name).gte("created_at", since).limit(1).maybeSingle();
    if (dupe) {
      brandId = dupe.id; // same brand sent twice (double click on a slow save): keep the first
    } else {
      const { data, error } = await supabase.from("brands").insert({ ...row, created_by: ctx.userId }).select("id").single();
      if (error) throw error;
      brandId = data.id;
    }
    (await cookies()).set(BRAND_COOKIE, brandId, { path: "/", httpOnly: true, sameSite: "lax", maxAge: 60 * 60 * 24 * 365 });
  }

  if (formData.get("consent") === "on" && (ctx.isAdmin || ctx.workspace.role === "founder_cmo")) {
    const { data: existing } = await supabase.from("brand_consents").select("id").eq("brand_id", brandId).is("withdrawn_at", null).limit(1);
    if (!existing?.length)
      await supabase.from("brand_consents").insert({ brand_id: brandId, consent_version: CONSENT_VERSION, consent_text: CONSENT_TEXT, accepted_by: ctx.userId });
  }
  revalidatePath("/", "layout");

  // "Fetch from website" button: read the site now and come back with the result.
  if (formData.get("fetch_site") && row.website) {
    const r = await readBrandSite(brandId, row.website);
    revalidatePath("/", "layout");
    redirect(r.ok ? `/brand?tab=profile&site_ok=${r.added}&site_total=${r.total}` : `/brand?tab=profile&site_error=${encodeURIComponent(r.error)}`);
  }
  if (formData.get("fetch_site")) redirect(`/brand?tab=profile&site_error=${encodeURIComponent("Add the brand's website first, then fetch.")}`);
  // New brand (or new website) with no products yet: read the site in the background.
  if (row.website && !products.length && (!id || formData.get("prev_website") !== row.website)) {
    after(() => readBrandSite(brandId, row.website!));
    redirect("/brand?saved=1&site_reading=1");
  }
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

// Common Meta Ads Manager export headers → our fields (lower-cased; exact match first, then "includes")
const COLUMN_HINTS: Record<string, string[]> = {
  ad_name: ["ad name"],
  adset_name: ["ad set name"],
  campaign_name: ["campaign name"],
  start_date: ["reporting starts", "day", "date", "start date", "starts"],
  end_date: ["reporting ends", "end date", "ends"],
  spend_inr: ["amount spent (inr)", "amount spent", "spend"],
  impressions: ["impressions"],
  clicks: ["link clicks", "clicks (all)", "clicks"],
  ctr: ["ctr (link click-through rate)", "ctr (all)", "ctr"],
  cpa_inr: ["cost per purchase", "cost per results", "cost per result", "cpa"],
  roas: ["purchase roas (return on ad spend)", "purchase roas", "roas"],
  purchases: ["purchases", "website purchases"],
  results: ["results"],
  result_type: ["result indicator", "result type"],
};

function mapColumns(headers: string[]) {
  const map: Record<string, string> = {};
  const used = new Set<string>();
  for (const [field, hints] of Object.entries(COLUMN_HINTS)) {
    for (const hint of hints) {
      const h = headers.find((x) => !used.has(x) && x.toLowerCase().trim() === hint) ?? headers.find((x) => !used.has(x) && x.toLowerCase().includes(hint));
      if (h) {
        map[field] = h;
        used.add(h);
        break;
      }
    }
  }
  return map;
}

const toNum = (v: unknown) => {
  if (v === null || v === undefined) return null;
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  const s = String(v).replace(/[₹,%\s]/g, "");
  if (s === "" || s === "-") return null;
  const n = Number(s);
  return Number.isNaN(n) ? null : n;
};
const toDate = (v: unknown) => {
  if (!v) return null;
  const d = v instanceof Date ? v : new Date(String(v));
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
};

/** Reads a CSV or Excel export into plain rows. */
async function readRows(file: File): Promise<Record<string, unknown>[]> {
  const name = file.name.toLowerCase();
  if (name.endsWith(".xlsx")) {
    const ExcelJS = (await import("exceljs")).default;
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(Buffer.from(await file.arrayBuffer()) as unknown as ArrayBuffer);
    const ws = wb.worksheets[0];
    if (!ws) return [];
    const headers: string[] = [];
    ws.getRow(1).eachCell({ includeEmpty: true }, (c, i) => (headers[i] = String(c.text ?? "").trim()));
    const out: Record<string, unknown>[] = [];
    ws.eachRow((row, n) => {
      if (n === 1) return;
      const r: Record<string, unknown> = {};
      row.eachCell({ includeEmpty: false }, (c, i) => {
        if (headers[i]) r[headers[i]] = c.value instanceof Date ? c.value : typeof c.value === "object" && c.value !== null ? c.text : c.value;
      });
      if (Object.keys(r).length) out.push(r);
    });
    return out;
  }
  const parsed = Papa.parse<Record<string, string>>(await file.text(), { header: true, skipEmptyLines: true });
  return parsed.data;
}

/** Sends the person back to the import screen with a plain-language reason instead of an error page. */
function importProblem(message: string, back = "/brand?tab=data"): never {
  redirect(back + "&import_error=" + encodeURIComponent(message.slice(0, 400)));
}

/** Only known screens can be returned to after an import (the admin back-test workbench uploads here too). */
const IMPORT_RETURN = new Set(["/brand?tab=data", "/admin?tab=backtest"]);

/**
 * Takes whatever the brand has: one or many Meta exports, CSV or Excel, at ad, ad-set or campaign level,
 * with any columns. Keeps every original value (raw) and maps the ones we understand.
 * Ad-level rows are matched to uploaded creatives by ad name; other levels are kept as context.
 */
export async function importPastAds(formData: FormData) {
  const ctx = await requireBrand();
  assertCan(ctx, "upload_past_ads");
  const backRaw = String(formData.get("return_to") ?? "");
  const back = IMPORT_RETURN.has(backRaw) ? backRaw : "/brand?tab=data";
  const fail: (m: string) => never = (m) => importProblem(m, back);
  if (!ctx.hasConsent) fail("Give data consent on the Brand → Consent tab before uploading past ads.");
  const files = formData.getAll("file").filter((f): f is File => f instanceof File && f.size > 0);
  if (!files.length) fail("Choose one or more files to import.");
  const windowMonths = Number(formData.get("window_months") ?? 24) || 24;

  const supabase = await createClient();
  // "Replace": clear earlier file uploads first, so the same ads aren't counted twice (Meta-synced rows stay)
  if (formData.get("replace") === "1") {
    assertCan(ctx, "delete_data");
    await supabase.from("past_ads").delete().eq("brand_id", ctx.brand.id).eq("source", "file");
    await supabase.from("past_ad_imports").delete().eq("brand_id", ctx.brand.id).eq("source", "file");
  }
  const { data: creatives } = await supabase.from("creatives").select("id, name").eq("brand_id", ctx.brand.id);
  const byName = new Map((creatives ?? []).map((c) => [c.name.trim().toLowerCase(), c.id]));
  const cutoff = new Date();
  cutoff.setMonth(cutoff.getMonth() - windowMonths);

  let total = 0;
  const skipped: string[] = [];
  const levelCount: Record<string, number> = {};
  for (const file of files) {
    if (!/\.(csv|xlsx)$/i.test(file.name)) {
      skipped.push(`${file.name} (use .csv or .xlsx)`);
      continue;
    }
    const data = await readRows(file).catch(() => null);
    if (!data?.length) {
      skipped.push(`${file.name} (no rows found)`);
      continue;
    }
    const headers = Object.keys(data[0]);
    const cols = mapColumns(headers);
    const level = cols.ad_name ? "ad" : cols.adset_name ? "adset" : cols.campaign_name ? "campaign" : null;
    if (!level) {
      skipped.push(`${file.name} (no Ad, Ad set or Campaign name column)`);
      continue;
    }
    const nameCol = level === "ad" ? cols.ad_name : level === "adset" ? cols.adset_name : cols.campaign_name;

    const rows = data
      .map((r) => {
        const name = String(r[nameCol] ?? "").trim();
        if (!name) return null;
        const start = cols.start_date ? toDate(r[cols.start_date]) : null;
        if (start && new Date(start) < cutoff) return null;
        const impressions = cols.impressions ? toNum(r[cols.impressions]) : null;
        const clicks = cols.clicks ? toNum(r[cols.clicks]) : null;
        let ctr = cols.ctr ? toNum(r[cols.ctr]) : null;
        if (ctr === null && impressions && clicks !== null) ctr = (clicks / impressions) * 100;
        const raw = Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v instanceof Date ? v.toISOString() : v]));
        return {
          brand_id: ctx.brand.id,
          level,
          ad_name: name,
          adset_name: cols.adset_name ? String(r[cols.adset_name] ?? "") || null : null,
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
          results: cols.results ? toNum(r[cols.results]) : null,
          result_type: cols.result_type ? String(r[cols.result_type] ?? "") || null : null,
          creative_id: level === "ad" ? byName.get(name.toLowerCase()) ?? null : null,
          source: "file",
          raw,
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
        source: "file",
        levels: { [level]: rows.length },
        created_by: ctx.userId,
      })
      .select("id")
      .single();
    if (error || !imp) fail(`${file.name} couldn't be saved. Try again.`);
    for (let i = 0; i < rows.length; i += 500) {
      const { error: e } = await supabase.from("past_ads").insert(rows.slice(i, i + 500).map((r) => ({ ...r, import_id: imp.id })));
      if (e) fail(`${file.name}: some rows couldn't be saved (${i} of ${rows.length} imported).`);
    }
    total += rows.length;
    levelCount[level] = (levelCount[level] ?? 0) + rows.length;
  }

  if (!total) fail(skipped.length ? `Nothing could be read: ${skipped.join("; ")}.` : "No rows found in the files.");
  revalidatePath("/brand");
  revalidatePath("/admin");
  const q = new URLSearchParams({ tab: back.includes("backtest") ? "backtest" : "data", imported: String(total), levels: Object.entries(levelCount).map(([k, v]) => `${k}:${v}`).join(",") });
  if (skipped.length) q.set("skipped", skipped.join("; "));
  redirect(back.split("?")[0] + "?" + q.toString());
}

/** Re-runs the ad-name match after new creatives are uploaded. */
export async function rematchPastAds() {
  const ctx = await requireBrand();
  assertCan(ctx, "upload_past_ads");
  const supabase = await createClient();
  const [{ data: creatives }, { data: ads }] = await Promise.all([
    supabase.from("creatives").select("id, name").eq("brand_id", ctx.brand.id),
    supabase.from("past_ads").select("id, ad_name").eq("brand_id", ctx.brand.id).eq("level", "ad").is("creative_id", null),
  ]);
  const byName = new Map((creatives ?? []).map((c) => [c.name.trim().toLowerCase(), c.id]));
  for (const ad of ads ?? []) {
    const cid = byName.get(ad.ad_name.trim().toLowerCase());
    if (cid) await supabase.from("past_ads").update({ creative_id: cid }).eq("id", ad.id);
  }
  revalidatePath("/brand");
  revalidatePath("/admin");
}

/**
 * Delete a brand and everything under it (29 Nov 2026): profile, consent, past ads, creatives and their files,
 * simulations, results, ledger. Founder / CMO only (same as deleting data), and the brand name must be typed to confirm.
 */
export async function deleteBrand(formData: FormData) {
  const ctx = await requireBrand();
  assertCan(ctx, "delete_data");
  const brandId = String(formData.get("brand_id") ?? "");
  const typed = String(formData.get("confirm_name") ?? "").trim();
  const brand = ctx.brands.find((b) => b.id === brandId);
  if (!brand) redirect("/brand?tab=consent&delete_error=" + encodeURIComponent("Brand not found in this workspace."));
  if (typed !== brand.name.trim())
    redirect("/brand?tab=consent&delete_error=" + encodeURIComponent(`Type the brand name exactly ("${brand.name}") to delete it.`));

  const db = createAdminClient();
  // Remove stored creative files (images, video frames) under the brand's folder
  const bucket = db.storage.from("creatives");
  const collect = async (prefix: string, depth: number): Promise<string[]> => {
    const out: string[] = [];
    for (let offset = 0; ; offset += 1000) {
      const { data } = await bucket.list(prefix, { limit: 1000, offset });
      if (!data?.length) break;
      for (const f of data) {
        const path = `${prefix}/${f.name}`;
        if (f.id) out.push(path);
        else if (depth < 3) out.push(...(await collect(path, depth + 1)));
      }
      if (data.length < 1000) break;
    }
    return out;
  };
  const files = await collect(brandId, 0).catch(() => []);
  for (let i = 0; i < files.length; i += 500) await bucket.remove(files.slice(i, i + 500));

  const { error } = await db.from("brands").delete().eq("id", brandId).eq("workspace_id", ctx.workspace.id);
  if (error) redirect("/brand?tab=consent&delete_error=" + encodeURIComponent(`Couldn't delete: ${error.message}`));
  const jar = await cookies();
  jar.delete(BRAND_COOKIE);
  revalidatePath("/", "layout");
  redirect(ctx.brands.length > 1 ? "/home" : "/brand?new=1");
}
