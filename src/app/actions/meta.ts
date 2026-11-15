"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireBrand } from "@/lib/context";
import { assertCan } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { brandConnection, findInterests, graph, MetaError } from "@/lib/meta/graph";
import type { Target } from "@/lib/engine/audience";

const fail = (e: unknown) => {
  if (e instanceof MetaError) return e.userMessage ?? e.message;
  return e instanceof Error ? e.message : String(e);
};

/** Pick which ad account and Facebook Page PerfX uses for this brand. */
export async function saveMetaAccount(formData: FormData) {
  const ctx = await requireBrand();
  assertCan(ctx, "deploy");
  const conn = await brandConnection(ctx.brand.id);
  if (!conn) throw new Error("Connect Meta first");
  const adAccount = String(formData.get("ad_account_id") ?? "");
  const page = String(formData.get("page_id") ?? "");
  const [acc, pg] = await Promise.all([
    adAccount ? graph<{ name?: string }>(adAccount, conn.token, { params: { fields: "name" } }) : null,
    page ? graph<{ name?: string }>(page, conn.token, { params: { fields: "name" } }) : null,
  ]);
  await createAdminClient()
    .from("meta_connections")
    .update({ ad_account_id: adAccount || null, ad_account_name: acc?.name ?? null, page_id: page || null, page_name: pg?.name ?? null, updated_at: new Date().toISOString() })
    .eq("brand_id", ctx.brand.id);
  revalidatePath("/brand");
}

/** Removes PerfX's access: revokes it at Meta (best effort) and deletes the stored token. */
export async function disconnectMeta() {
  const ctx = await requireBrand();
  assertCan(ctx, "deploy");
  const conn = await brandConnection(ctx.brand.id).catch(() => null);
  if (conn) await graph("me/permissions", conn.token, { method: "DELETE" }).catch(() => null);
  await createAdminClient().from("meta_connections").delete().eq("brand_id", ctx.brand.id);
  revalidatePath("/brand");
}

const OBJECTIVES = {
  traffic: { objective: "OUTCOME_TRAFFIC", optimization: "LINK_CLICKS", billing: "IMPRESSIONS" },
  leads: { objective: "OUTCOME_LEADS", optimization: "LEAD_GENERATION", billing: "IMPRESSIONS" },
  sales: { objective: "OUTCOME_SALES", optimization: "OFFSITE_CONVERSIONS", billing: "IMPRESSIONS" },
} as const;

/**
 * Builds the micro-test in the brand's Meta account: one campaign, one ad set per ad (so each ad gets
 * the same budget and a fair read), the simulation's targeting, and the ads. Everything is created PAUSED.
 * Nothing spends until someone presses "Go live".
 */
export async function buildMetaCampaign(formData: FormData) {
  const ctx = await requireBrand();
  assertCan(ctx, "deploy");
  const supabase = await createClient();
  const db = createAdminClient();
  const planId = String(formData.get("test_plan_id"));
  const kind = String(formData.get("objective") ?? "traffic") as keyof typeof OBJECTIVES;
  const obj = OBJECTIVES[kind] ?? OBJECTIVES.traffic;
  const link = String(formData.get("link") ?? "").trim();
  const cta = String(formData.get("cta") ?? "LEARN_MORE");
  const leadFormId = String(formData.get("lead_form_id") ?? "").trim();
  const pixelId = String(formData.get("pixel_id") ?? "").trim();

  const { data: plan } = await supabase.from("test_plans").select("*").eq("id", planId).eq("brand_id", ctx.brand.id).single();
  if (!plan) throw new Error("Test plan not found");
  const conn = await brandConnection(ctx.brand.id);
  if (!conn?.ad_account_id || !conn.page_id) throw new Error("Connect Meta and choose an ad account and Page first (Brand → Data & connections).");
  if (kind !== "leads" && !/^https:\/\//.test(link)) throw new Error("Add the https:// link people should land on.");
  if (kind === "leads" && !leadFormId) throw new Error("Pick the lead form for this test.");
  if (kind === "sales" && !pixelId) throw new Error("Pick the Meta pixel that tracks purchases.");

  const [{ data: sim }, { data: options }] = await Promise.all([
    supabase.from("simulations").select("name, target").eq("id", plan.simulation_id).maybeSingle(),
    supabase.from("simulation_options").select("id, label, headline, primary_text, creatives(file_path, kind, name)").in("id", plan.option_ids),
  ]);
  const target = (sim?.target ?? {}) as Target;

  // Targeting from the simulation's audience. City tiers and languages have no direct Meta field, so India-wide.
  const interests = target.interests?.length ? await findInterests(conn.token, target.interests) : [];
  const targeting: Record<string, unknown> = {
    geo_locations: { countries: ["IN"] },
    age_min: Math.max(18, target.age_min ?? 18),
    age_max: Math.min(65, target.age_max ?? 65),
    ...(target.genders?.length === 1 ? { genders: [target.genders[0] === "M" ? 1 : 2] } : {}),
    ...(interests.length ? { flexible_spec: [{ interests: interests.map((i) => ({ id: i.id, name: i.name })) }] } : {}),
    targeting_automation: { advantage_audience: 0 },
  };

  const { data: launch } = await db
    .from("meta_launches")
    .insert({
      brand_id: ctx.brand.id,
      test_plan_id: plan.id,
      simulation_id: plan.simulation_id,
      objective: obj.objective,
      daily_budget_inr: Math.round(Number(plan.budget_per_ad_inr) / Math.max(1, plan.days)),
      days: plan.days,
      targeting: { ...targeting, perfx_note: interests.length ? null : "No interest match" },
      created_by: ctx.userId,
    })
    .select("id")
    .single();
  if (!launch) throw new Error("Could not start the build");

  const act = conn.ad_account_id;
  const adsetIds: string[] = [];
  const adIds: string[] = [];
  try {
    const campaign = await graph<{ id: string }>(`${act}/campaigns`, conn.token, {
      body: { name: `PerfX test · ${plan.name}`.slice(0, 200), objective: obj.objective, status: "PAUSED", special_ad_categories: [], is_adset_budget_sharing_enabled: false },
    });
    const start = new Date(Date.now() + 10 * 60 * 1000);
    const end = new Date(start.getTime() + plan.days * 24 * 60 * 60 * 1000);
    const urls = await (async () => {
      const paths = (options ?? []).map((o) => (o.creatives as unknown as { file_path: string | null } | null)?.file_path).filter(Boolean) as string[];
      const { data } = paths.length ? await db.storage.from("creatives").createSignedUrls(paths, 3600) : { data: [] };
      return new Map((data ?? []).map((d) => [d.path, d.signedUrl]));
    })();

    for (const o of options ?? []) {
      const c = o.creatives as unknown as { file_path: string | null; kind: string; name: string } | null;
      if (!c?.file_path) continue;
      if (c.kind === "video") throw new MetaError("video", undefined, "Video ads can't be pushed to Meta yet. Remove video ads from this test or upload them in Ads Manager.");

      const adset = await graph<{ id: string }>(`${act}/adsets`, conn.token, {
        body: {
          name: `${o.label}`.slice(0, 200),
          campaign_id: campaign.id,
          lifetime_budget: Math.round(Number(plan.budget_per_ad_inr) * 100), // paise; hard cap per ad
          start_time: start.toISOString(),
          end_time: end.toISOString(),
          billing_event: obj.billing,
          optimization_goal: obj.optimization,
          bid_strategy: "LOWEST_COST_WITHOUT_CAP",
          targeting,
          status: "PAUSED",
          ...(kind === "leads" ? { promoted_object: { page_id: conn.page_id }, destination_type: "ON_AD" } : {}),
          ...(kind === "sales" ? { promoted_object: { pixel_id: pixelId, custom_event_type: "PURCHASE" } } : {}),
        },
      });
      adsetIds.push(adset.id);

      // Image: Meta fetches the bytes once; we send them base64 from our private storage
      const signed = urls.get(c.file_path);
      if (!signed) throw new Error(`Could not read the file for ${o.label}`);
      const bytes = Buffer.from(await (await fetch(signed)).arrayBuffer()).toString("base64");
      const img = await graph<{ images: Record<string, { hash: string }> }>(`${act}/adimages`, conn.token, { body: { bytes } });
      const hash = Object.values(img.images)[0]?.hash;

      const linkData: Record<string, unknown> = {
        image_hash: hash,
        message: o.primary_text ?? "",
        name: o.headline ?? undefined,
        link: kind === "leads" ? link || "https://www.facebook.com/" : link,
        call_to_action: kind === "leads" ? { type: cta || "SIGN_UP", value: { lead_gen_form_id: leadFormId } } : { type: cta, value: { link } },
      };
      const creative = await graph<{ id: string }>(`${act}/adcreatives`, conn.token, {
        body: { name: `PerfX · ${o.label}`.slice(0, 200), object_story_spec: { page_id: conn.page_id, link_data: linkData } },
      });
      const ad = await graph<{ id: string }>(`${act}/ads`, conn.token, {
        body: { name: `${o.label}`.slice(0, 200), adset_id: adset.id, creative: { creative_id: creative.id }, status: "PAUSED" },
      });
      adIds.push(ad.id);
    }
    if (!adIds.length) throw new MetaError("no ads", undefined, "None of the approved ads has an image file to upload.");

    await db.from("meta_launches").update({ status: "paused", campaign_id: campaign.id, adset_ids: adsetIds, ad_ids: adIds }).eq("id", launch.id);
  } catch (e) {
    await db.from("meta_launches").update({ status: "failed", adset_ids: adsetIds, ad_ids: adIds, error: fail(e).slice(0, 500) }).eq("id", launch.id);
  }
  revalidatePath(`/deploy/${plan.id}`);
  redirect(`/deploy/${plan.id}`);
}

async function setLaunchStatus(launchId: string, status: "ACTIVE" | "PAUSED") {
  const ctx = await requireBrand();
  assertCan(ctx, "deploy");
  const db = createAdminClient();
  const { data: l } = await db.from("meta_launches").select("*").eq("id", launchId).eq("brand_id", ctx.brand.id).single();
  if (!l?.campaign_id) throw new Error("Nothing to change");
  const conn = await brandConnection(ctx.brand.id);
  if (!conn) throw new Error("Meta is no longer connected");
  try {
    for (const id of [...l.ad_ids, ...l.adset_ids, l.campaign_id]) await graph(id, conn.token, { body: { status } });
    await db
      .from("meta_launches")
      .update(status === "ACTIVE" ? { status: "live", went_live_at: new Date().toISOString(), went_live_by: ctx.userId, error: null } : { status: "paused", error: null })
      .eq("id", l.id);
    if (status === "ACTIVE" && l.test_plan_id) await db.from("test_plans").update({ status: "live" }).eq("id", l.test_plan_id);
  } catch (e) {
    await db.from("meta_launches").update({ error: fail(e).slice(0, 500) }).eq("id", l.id);
  }
  revalidatePath(`/deploy/${l.test_plan_id}`);
}

/** The only step that starts spending. A person presses it after reviewing the paused campaign. */
export async function goLive(formData: FormData) {
  await setLaunchStatus(String(formData.get("launch_id")), "ACTIVE");
}

export async function pauseLaunch(formData: FormData) {
  await setLaunchStatus(String(formData.get("launch_id")), "PAUSED");
}

type Insight = {
  ad_id: string;
  ad_name: string;
  adset_name?: string;
  campaign_name?: string;
  date_start: string;
  date_stop: string;
  spend?: string;
  impressions?: string;
  inline_link_clicks?: string;
  inline_link_click_ctr?: string;
  actions?: { action_type: string; value: string }[];
  cost_per_action_type?: { action_type: string; value: string }[];
  purchase_roas?: { action_type: string; value: string }[];
};

const PURCHASE = ["purchase", "omni_purchase", "offsite_conversion.fb_pixel_purchase"];
const LEAD = ["lead", "onsite_conversion.lead_grouped", "offsite_conversion.fb_pixel_lead"];
const pick = (arr: { action_type: string; value: string }[] | undefined, types: string[]) => {
  const hit = (arr ?? []).find((a) => types.includes(a.action_type));
  return hit ? Number(hit.value) : null;
};

/**
 * Pulls the brand's past ads straight from Meta: every ad with spend in the window, with its results,
 * plus the ad images for the biggest spenders so they can be back-tested. No export needed.
 */
export async function syncFromMeta(formData: FormData) {
  const ctx = await requireBrand();
  assertCan(ctx, "upload_past_ads");
  if (!ctx.hasConsent) redirect("/brand?tab=data&import_error=" + encodeURIComponent("Give data consent on the Profile tab first."));
  const conn = await brandConnection(ctx.brand.id);
  if (!conn?.ad_account_id) redirect("/brand?tab=data&import_error=" + encodeURIComponent("Connect Meta and choose an ad account first."));
  const months = Math.max(1, Math.min(37, Number(formData.get("window_months")) || 12));
  const db = createAdminClient();
  const since = new Date();
  since.setMonth(since.getMonth() - months);
  const until = new Date();

  // 1. Ad-level results for the whole window (one row per ad)
  const rows: Insight[] = [];
  let next: string | null = `${conn.ad_account_id}/insights`;
  let params: Record<string, string | number> | undefined = {
    level: "ad",
    fields: "ad_id,ad_name,adset_name,campaign_name,spend,impressions,inline_link_clicks,inline_link_click_ctr,actions,cost_per_action_type,purchase_roas",
    time_range: JSON.stringify({ since: since.toISOString().slice(0, 10), until: until.toISOString().slice(0, 10) }),
    filtering: JSON.stringify([{ field: "spend", operator: "GREATER_THAN", value: 0 }]),
    limit: 500,
  };
  try {
    while (next && rows.length < 5000) {
      const page: { data: Insight[]; paging?: { cursors?: { after?: string }; next?: string } } = await graph(next, conn.token, { params });
      rows.push(...(page.data ?? []));
      const after = page.paging?.next ? page.paging?.cursors?.after : undefined;
      next = after ? `${conn.ad_account_id}/insights` : null;
      params = after ? { ...params, after } : undefined;
    }
  } catch (e) {
    redirect("/brand?tab=data&import_error=" + encodeURIComponent(`Meta didn't return your ads: ${fail(e)}`));
  }

  // 2. Images for the top ads by spend become creatives, so past ads can be simulated (back-test)
  const top = [...rows].sort((a, b) => Number(b.spend ?? 0) - Number(a.spend ?? 0)).slice(0, 40);
  const { data: existing } = await db.from("creatives").select("id, meta_ad_id").eq("brand_id", ctx.brand.id).not("meta_ad_id", "is", null);
  const creativeByAd = new Map((existing ?? []).map((c) => [c.meta_ad_id as string, c.id as string]));
  for (const r of top) {
    if (creativeByAd.has(r.ad_id)) continue;
    try {
      const ad = await graph<{ creative?: { id: string; image_url?: string; thumbnail_url?: string; video_id?: string; body?: string; title?: string } }>(r.ad_id, conn.token, {
        params: { fields: "creative{image_url,thumbnail_url,video_id,body,title}" },
      });
      const c = ad.creative;
      const src = c?.image_url ?? c?.thumbnail_url;
      if (!src) continue;
      const img = await fetch(src);
      if (!img.ok) continue;
      const bytes = Buffer.from(await img.arrayBuffer());
      const path = `${ctx.brand.id}/meta/${r.ad_id}.jpg`;
      const up = await db.storage.from("creatives").upload(path, bytes, { contentType: img.headers.get("content-type") ?? "image/jpeg", upsert: true });
      if (up.error) continue;
      const { data: row } = await db
        .from("creatives")
        .insert({
          brand_id: ctx.brand.id,
          name: r.ad_name,
          kind: c?.video_id ? "video" : "image",
          file_path: path,
          primary_text: c?.body ?? null,
          headline: c?.title ?? null,
          description: c?.video_id ? "Video ad imported from Meta (thumbnail shown)." : null,
          source: "meta",
          meta_ad_id: r.ad_id,
          created_by: ctx.userId,
        })
        .select("id")
        .single();
      if (row) creativeByAd.set(r.ad_id, row.id);
    } catch {
      /* skip ads whose creative Meta won't share */
    }
  }

  // 3. Replace earlier Meta-synced rows with this snapshot
  const { data: imp } = await db
    .from("past_ad_imports")
    .insert({ brand_id: ctx.brand.id, file_name: `Meta sync · ${conn.ad_account_name ?? conn.ad_account_id}`, window_months: months, row_count: rows.length, matched_count: rows.filter((r) => creativeByAd.has(r.ad_id)).length, column_map: {}, source: "meta", levels: { ad: rows.length }, created_by: ctx.userId })
    .select("id")
    .single();
  await db.from("past_ads").delete().eq("brand_id", ctx.brand.id).eq("source", "meta");
  const records = rows.map((r) => {
    const impressions = r.impressions ? Number(r.impressions) : null;
    const clicks = r.inline_link_clicks ? Number(r.inline_link_clicks) : null;
    const purchases = pick(r.actions, PURCHASE);
    const leads = pick(r.actions, LEAD);
    return {
      brand_id: ctx.brand.id,
      import_id: imp?.id ?? null,
      level: "ad",
      source: "meta",
      meta_ad_id: r.ad_id,
      ad_name: r.ad_name,
      adset_name: r.adset_name ?? null,
      campaign_name: r.campaign_name ?? null,
      start_date: r.date_start,
      end_date: r.date_stop,
      spend_inr: r.spend ? Number(r.spend) : null,
      impressions,
      clicks,
      ctr: r.inline_link_click_ctr ? Number(r.inline_link_click_ctr) : impressions && clicks !== null ? (clicks / impressions) * 100 : null,
      purchases,
      results: purchases ?? leads,
      result_type: purchases !== null ? "purchase" : leads !== null ? "lead" : null,
      cpa_inr: pick(r.cost_per_action_type, PURCHASE) ?? pick(r.cost_per_action_type, LEAD),
      roas: pick(r.purchase_roas, PURCHASE),
      creative_id: creativeByAd.get(r.ad_id) ?? null,
      raw: r,
    };
  });
  for (let i = 0; i < records.length; i += 500) await db.from("past_ads").insert(records.slice(i, i + 500));

  revalidatePath("/brand");
  redirect(`/brand?tab=data&imported=${records.length}&levels=ad:${records.length}&synced=1`);
}
