// Early cross-ad-set back-test (22 Dec 2026): all eligible Digimuse past ads in ONE comparison group.
// Weak test (different ad sets/objectives). Marked grouping "campaign" so it stays out of the main accuracy score.
// Usage: npx tsx --conditions=react-server scripts/backtest-early.mts [--plan]
import { createAdminClient } from "../src/lib/supabase/admin";
import { loadBacktestAds } from "../src/lib/backtest-data";
import { ineligibleReason, type BacktestMeta } from "../src/lib/backtest";
import { createSimulation, stepSimulation, type NewOption } from "../src/lib/engine/run";
import { runBaseline } from "../src/lib/engine/baseline";
import { brandTarget } from "../src/lib/icp";

const PLAN = process.argv.includes("--plan");
const db = createAdminClient();
const { data: brand } = await db.from("brands").select("*").eq("name", "Digimuse").single();
const ads = await loadBacktestAds(brand.id);
const G = "All Digimuse ads (cross-ad-set)";
const ok: string[] = [];
const excluded: NonNullable<BacktestMeta["excluded"]> = [];
for (const a of ads) {
  const why = ineligibleReason(a, "ctr", Boolean(a.creativeId));
  if (why) excluded.push({ adName: a.adName, group: G, reason: why });
  else ok.push(a.pastAdId);
}
console.log("eligible:", ok.map((id) => { const a = ads.find((x) => x.pastAdId === id)!; return `${a.adName} [${a.group}] ctr ${a.ctr} impr ${a.impressions} clicks ${a.clicks}`; }));
console.log("excluded:", excluded.length);
if (PLAN || ok.length < 2) process.exit(0);

const { data: creatives } = await db.from("creatives").select("id, name, kind, description, headline, primary_text, offer, language, tags").in("id", ok.map((id) => ads.find((a) => a.pastAdId === id)!.creativeId!));
const cById = new Map((creatives ?? []).map((c) => [c.id, c]));
const options: NewOption[] = ok.map((id) => {
  const a = ads.find((x) => x.pastAdId === id)!;
  const c = cById.get(a.creativeId!)!;
  return { label: a.adName, creative_id: c.id, description: c.description, headline: c.headline, primary_text: c.primary_text, offer: c.offer, language: c.language, format: c.kind, tags: c.tags ?? {}, past_ad_id: id };
});
const actual: BacktestMeta["actual"] = {};
for (const a of ads) if (ok.includes(a.pastAdId)) actual[a.pastAdId] = { pastAdId: a.pastAdId, adName: a.adName, group: G, campaign: G, impressions: a.impressions, clicks: a.clicks, spend: a.spend, results: a.results, roas: a.roas, ctr: a.ctr, cpa: a.cpa };

const simId = await createSimulation({
  brandId: brand.id, name: `Back-test · Digimuse · EARLY cross-ad-set · ${new Date().toLocaleDateString("en-IN")}`,
  goal: "backtest", preset: "quick", costCapInr: 300, createdBy: null, source: "admin_backtest", campaignType: "prospecting",
  target: brandTarget(brand), context: {}, options, prepareNow: false,
});
const meta: BacktestMeta = { version: 1, kpi: "ctr", grouping: "campaign", groups: { [G]: ok }, actual, brand_picks: {}, excluded, locked_at: new Date().toISOString(), baseline: { status: "running" } };
await db.from("simulations").update({ backtest: meta }).eq("id", simId);
console.log("simulation:", simId);
const base = runBaseline(simId).then(() => console.log("baseline done"), (e) => console.log("baseline failed:", e?.message));
for (let i = 0; i < 200; i++) {
  await stepSimulation(simId, { budgetMs: 25_000 }).catch((e) => console.log("step error:", e?.message));
  const { data: s } = await db.from("simulations").select("status, done_calls, total_calls, cost_inr").eq("id", simId).single();
  console.log(`step ${i}: ${s!.status} ${s!.done_calls}/${s!.total_calls} ₹${Number(s!.cost_inr).toFixed(2)}`);
  if (!["preparing", "running", "aggregating", "diagnosing"].includes(s!.status)) break;
}
await base;
