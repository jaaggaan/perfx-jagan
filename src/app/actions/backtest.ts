"use server";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireBacktest } from "@/lib/context";
import { createSimulation, type NewOption } from "@/lib/engine/run";
import { runBaseline } from "@/lib/engine/baseline";
import { brandTarget } from "@/lib/icp";
import { CAMPAIGN_TYPES, OPTIONS_MAX, PRESETS, type CampaignType, type PresetKey } from "@/lib/config";
import { GROUPINGS, KPIS, compareGroup, ineligibleReason, type BacktestMeta, type Grouping, type Kpi } from "@/lib/backtest";
import { loadBacktestAds } from "@/lib/backtest-data";

const BACK = "/admin?tab=backtest";
function problem(message: string): never {
  redirect(`${BACK}&bt_error=${encodeURIComponent(message.slice(0, 400))}`);
}

/**
 * Back-test v2 (29 Nov 2026): one simulation over the chosen ad sets. Each ad is judged on its own by the
 * same panel, so scores compare across ads; matchups are only scored inside an ad set (ads that really ran
 * against each other). Real results are snapshotted on the simulation (never sent to the audience), and the
 * plain-AI baseline runs in the background straight after.
 */
export async function startBacktestV2(formData: FormData) {
  const ctx = await requireBacktest();
  const db = createAdminClient();
  const brandId = String(formData.get("brand_id") ?? "");
  if (ctx.sandbox && !ctx.brands.some((b) => b.id === brandId)) problem("Pick a brand from this sandbox.");
  const { data: brand } = await db.from("brands").select("*").eq("id", brandId).maybeSingle();
  if (!brand) problem("Pick a brand first.");

  const { error: colErr } = await db.from("simulations").select("backtest").limit(1);
  if (colErr) problem("Run migration 0027_backtest.sql in Supabase first (adds the back-test fields).");

  const kpi = String(formData.get("kpi") ?? "ctr") as Kpi;
  if (!(kpi in KPIS)) problem("Unknown metric.");
  const preset = String(formData.get("preset") ?? "quick") as PresetKey;
  if (!(preset in PRESETS)) problem("Unknown preset.");
  const campaignType = String(formData.get("campaign_type") ?? "prospecting") as CampaignType;
  if (!(campaignType in CAMPAIGN_TYPES)) problem("Unknown campaign type.");
  const grouping = String(formData.get("grouping") ?? "adset") as Grouping;
  if (!(grouping in GROUPINGS)) problem("Unknown grouping.");
  const chosen = new Set(formData.getAll("group").map(String));
  if (!chosen.size) problem("Tick at least one ad set.");

  const ads = await loadBacktestAds(brandId);
  const groups: Record<string, string[]> = {};
  const excluded: NonNullable<BacktestMeta["excluded"]> = [];
  for (const a of ads) {
    const g = compareGroup(a, grouping);
    if (!chosen.has(g)) continue;
    const why = ineligibleReason(a, kpi, Boolean(a.creativeId));
    if (why) excluded.push({ adName: a.adName, group: g, reason: why });
    else (groups[g] ??= []).push(a.pastAdId);
  }
  for (const [g, ids] of Object.entries(groups))
    if (ids.length < 2) {
      excluded.push(...ids.map((id) => ({ adName: ads.find((a) => a.pastAdId === id)!.adName, group: g, reason: "only ad left in its ad set" })));
      delete groups[g];
    }
  const ids = Object.values(groups).flat();
  if (ids.length < 2) problem("No ad set has 2+ ads that can be scored. Check the data table: each ad needs a creative and enough delivery.");
  if (ids.length > OPTIONS_MAX) problem(`That's ${ids.length} ads; one back-test takes up to ${OPTIONS_MAX}. Tick fewer ad sets and run the rest as a second back-test.`);

  const { data: creatives } = await db.from("creatives").select("id, name, kind, description, headline, primary_text, offer, language, tags").in("id", ids.map((id) => ads.find((a) => a.pastAdId === id)!.creativeId!));
  const cById = new Map((creatives ?? []).map((c) => [c.id, c]));
  const options: NewOption[] = ids.map((id) => {
    const a = ads.find((x) => x.pastAdId === id)!;
    const c = cById.get(a.creativeId!)!;
    return { label: a.adName, creative_id: c.id, description: c.description, headline: c.headline, primary_text: c.primary_text, offer: c.offer, language: c.language, format: c.kind, tags: c.tags ?? {}, past_ad_id: id };
  });
  // Tag any untagged ads now (in parallel) instead of sending the user to do it by hand
  const untagged = options.filter((o) => !o.description && !Object.keys(o.tags ?? {}).length);
  if (untagged.length) {
    const { autoTagCreative } = await import("@/lib/engine/tagging");
    const done = await Promise.all(untagged.map((o) => autoTagCreative(o.creative_id!).catch(() => null)));
    untagged.forEach((o, i) => {
      const d = done[i];
      if (d) {
        o.tags = d.tags;
        o.description = o.description || d.description || null;
      }
    });
  }
  const noSee = options.filter((o) => !o.description && !Object.keys(o.tags ?? {}).length);
  if (noSee.length) problem(`These ads have no description or tags yet, so the audience can't "see" them: ${noSee.map((o) => o.label).join(", ")}. Auto-tag failed for them just now: open each in Ad Creative and press Re-run auto-tag to see why.`);

  const brandPicks: Record<string, string> = {};
  for (const g of Object.keys(groups)) {
    const pick = String(formData.get(`pick__${g}`) ?? "");
    if (pick && groups[g].includes(pick)) brandPicks[g] = pick;
  }
  const actual: BacktestMeta["actual"] = {};
  for (const a of ads)
    if (ids.includes(a.pastAdId))
      actual[a.pastAdId] = { pastAdId: a.pastAdId, adName: a.adName, group: a.group, campaign: a.campaign ?? null, impressions: a.impressions, clicks: a.clicks, spend: a.spend, results: a.results, roas: a.roas, ctr: a.ctr, cpa: a.cpa };

  const capRaw = Number(formData.get("cost_cap_inr"));
  let simId: string;
  try {
    simId = await createSimulation({
      brandId,
      name: String(formData.get("name") ?? "").trim() || `Back-test · ${brand.name}${grouping === "campaign" ? " · cross-ad-set" : ""} · ${new Date().toLocaleDateString("en-IN")}`,
      goal: "backtest",
      preset,
      costCapInr: capRaw > 0 ? Math.min(capRaw, 2000) : 1000,
      createdBy: ctx.userId,
      source: "admin_backtest",
      campaignType,
      target: brandTarget(brand),
      context: {},
      options,
    });
  } catch (e) {
    problem(e instanceof Error ? e.message : "Couldn't start the back-test.");
  }
  const meta: BacktestMeta = { version: 1, kpi, grouping, groups, actual, brand_picks: brandPicks, excluded, locked_at: new Date().toISOString(), baseline: { status: "running" } };
  await db.from("simulations").update({ backtest: meta }).eq("id", simId);
  after(() => runBaseline(simId));
  redirect(`/admin/backtest/${simId}`);
}

/** Runs (or re-runs) the plain-AI baseline for a back-test. */
export async function rerunBaseline(formData: FormData) {
  const ctx = await requireBacktest();
  const id = String(formData.get("simulation_id") ?? "");
  if (ctx.sandbox) {
    const { data: s } = await createAdminClient().from("simulations").select("brand_id").eq("id", id).maybeSingle();
    if (!s || !ctx.brands.some((b) => b.id === s.brand_id)) return;
  }
  await runBaseline(id);
  revalidatePath(`/admin/backtest/${id}`);
}
