// Step 5: same-ad rerun, local. Run A saves memory; run B (same ads, same company, same sector) reads it.
// Run: PERFX_MEMORY=on PERFX_RUN_ORIGIN=local npx tsx --conditions=react-server scripts/memory-rerun-test.mts
import { createAdminClient } from "../src/lib/supabase/admin";
import { createSimulation, stepSimulation, type NewOption } from "../src/lib/engine/run";

const db = createAdminClient();
const tag = `TEST-RERUN ${new Date().toISOString().slice(0, 16)}`;
const CAP_TOTAL = 120;
// ONLY_WS=<workspace id> reuses an earlier test workspace (so a later run can read its memory). Without it, a new workspace.
const ONLY_WS = process.env.ONLY_WS?.trim();
const ws = ONLY_WS || (await db.from("workspaces").insert({ name: tag }).select("id").single()).data!.id;
const existingBrand = ONLY_WS ? (await db.from("brands").select("id").eq("workspace_id", ws).single()).data?.id : null;
const brand = existingBrand ?? (await db.from("brands").insert({ workspace_id: ws, name: "Test Atta Brand", category: "Food and grocery", brand_stage: "new" }).select("id").single()).data!.id;
const reuseCreatives = ONLY_WS ? (await db.from("creatives").select("id").eq("brand_id", brand).order("created_at")).data?.map((c) => c.id) ?? [] : [];
const ads = [
  { name: "Test ad A: 5 kg value pack", headline: "5 kg atta at ₹249", primary_text: "Soft rotis, bigger pack, same price as last month.", description: "A plain white bag of atta on a kitchen counter with a small price tag." },
  { name: "Test ad B: taste promise", headline: "Tastes like home", primary_text: "Stone-ground wheat for everyday rotis.", description: "A family sitting for dinner with a stack of rotis on a steel plate." },
];
const creativeIds: string[] = [];
if (reuseCreatives.length) creativeIds.push(...reuseCreatives);
else for (const a of ads) creativeIds.push((await db.from("creatives").insert({ brand_id: brand, kind: "image", ...a, tags: {} }).select("id").single()).data!.id);
const options: NewOption[] = ads.map((a, i) => ({ label: a.name, creative_id: creativeIds[i], description: a.description, headline: a.headline, primary_text: a.primary_text, format: "image", tags: {} }));

async function runOnce(label: string) {
  const id = await createSimulation({
    brandId: brand, name: `${tag} · ${label}`, goal: "pick_winner", preset: "quick", costCapInr: 60, createdBy: null,
    source: "app", campaignType: "prospecting", target: { customer_type: "b2c", sector: "fmcg_grocery" }, context: {}, options, prepareNow: false,
  });
  for (let i = 0; i < 300; i++) {
    await stepSimulation(id, { budgetMs: 25_000 }).catch((e) => console.log("step error:", e?.message));
    const { data: s } = await db.from("simulations").select("status, done_calls, total_calls, cost_inr").eq("id", id).single();
    if (i % 5 === 0) console.log(`${label} step ${i}: ${s!.status} ${s!.done_calls}/${s!.total_calls} ₹${Number(s!.cost_inr).toFixed(2)}`);
    if (!["preparing", "running", "aggregating", "diagnosing"].includes(s!.status)) break;
  }
  const { data: s } = await db.from("simulations").select("status, cost_inr").eq("id", id).single();
  console.log(`${label} done: ${s!.status}, ₹${Number(s!.cost_inr).toFixed(2)}`);
  return { id, cost: Number(s!.cost_inr) };
}

const a = ONLY_WS ? { id: "", cost: 0 } : await runOnce("A");
const { count: memRows } = await db.from("persona_memory").select("persona_id", { count: "exact", head: true }).eq("workspace_id", ws);
console.log("memory rows saved by A:", memRows);
if (!ONLY_WS && a.cost > CAP_TOTAL / 2) { console.log("stopping before B: A cost more than half the test budget"); process.exit(0); }
const b = await runOnce("B");
const { data: ra } = a.id ? await db.from("sim_results").select("option_id, rank, click_rate, score").eq("simulation_id", a.id).order("rank") : { data: [] };
const { data: rb } = await db.from("sim_results").select("option_id, rank, click_rate, score").eq("simulation_id", b.id).order("rank");
console.log("A results:", ra);
console.log("B results:", rb);
const { count: bUsed } = await db.from("sim_reactions").select("id", { count: "exact", head: true }).eq("simulation_id", b.id);
const { count: bMem } = await db.from("sim_reactions").select("id", { count: "exact", head: true }).eq("simulation_id", b.id).eq("raw->>memory", "true");
console.log("B reactions that used an earlier view:", bMem);
console.log("B reactions:", bUsed, "| total spend:", (a.cost + b.cost).toFixed(2));
console.log("WORKSPACE", ws);
