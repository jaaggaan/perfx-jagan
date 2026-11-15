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
