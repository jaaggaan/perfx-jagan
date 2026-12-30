// Step 4: automated leak tests on the real persona_memory table (test rows only; all removed at the end).
// Run: PERFX_MEMORY=on npx tsx --conditions=react-server scripts/memory-leak.test.mts
import assert from "node:assert/strict";
import { createAdminClient } from "../src/lib/supabase/admin";
import { adKey } from "../src/lib/memory/ad-key";
import { loadMemory, memoryKeyFor, saveMemory } from "../src/lib/memory/store";
import { SECTOR_IDS } from "../src/lib/personas/sectors";

const db = createAdminClient();
const tag = `TEST-LEAK-${Date.now()}`;
const results: string[] = [];
const check = (name: string, fn: () => void | Promise<void>) => results.push(name) && (fn as () => unknown);
const log: [string, () => Promise<void>][] = [];
const t = (name: string, fn: () => Promise<void>) => log.push([name, fn]);

let ws = "", wsB = "", brand = "", sim = "", simB = "", opt = "", persona = "";
const FMCG = SECTOR_IDS.fmcg_grocery, FASH = SECTOR_IDS.fashion;
const AD = adKey({ creativeId: "leak-ad", headline: "Maggi ₹5" });
const AD2 = adKey({ creativeId: "leak-ad-2", headline: "Maggi ₹5" });

async function setup() {
  ws = (await db.from("workspaces").insert({ name: tag }).select("id").single()).data!.id;
  wsB = (await db.from("workspaces").insert({ name: tag + "-B" }).select("id").single()).data!.id;
  brand = (await db.from("brands").insert({ workspace_id: ws, name: tag }).select("id").single()).data!.id;
  const base = { brand_id: brand, goal: "pick_winner", preset: "quick", engine_version: "engine-0.9", prompt_version: "react-0.9", persona_set_version: "test-v2", model: "claude-haiku-5-5", agents_per_run: 1, repeat_runs: 1, name: tag, source: "app", target: { sector: "fmcg_grocery" } };
  sim = (await db.from("simulations").insert(base).select("id").single()).data!.id;
  simB = (await db.from("simulations").insert({ ...base, source: "admin_backtest", goal: "backtest" }).select("id").single()).data!.id;
  opt = (await db.from("simulation_options").insert({ simulation_id: sim, position: 1, label: "Maggi" }).select("id").single()).data!.id;
  persona = (await db.from("personas").insert({ code: tag, set_version: "test-v2", persona_type: "b2c", pool_status: "archived", is_test: true }).select("id").single()).data!.id;
}
async function cleanup() {
  if (persona) await db.from("personas").delete().eq("id", persona);
  for (const w of [ws, wsB]) if (w) await db.from("workspaces").delete().eq("id", w);
  const left = await db.from("personas").select("id", { count: "exact", head: true }).like("code", "TEST-LEAK-%");
  const memLeft = await db.from("persona_memory").select("persona_id", { count: "exact", head: true }).in("workspace_id", [ws, wsB].filter(Boolean));
  console.log(`cleanup: test personas left ${left.count}, memory rows left ${memLeft.count ?? 0}`);
}

const keyA = (adKeyV = AD, sector = FMCG) => ({ workspaceId: ws, sectorId: sector, adKey: adKeyV });
const saveOne = (k: ReturnType<typeof keyA>, simId = sim, text = "would try it") =>
  saveMemory(k, [{ persona_id: persona, opinion: text, reaction: { clicked: true }, simulation_id: simId, option_id: opt }]);

t("1 company B reads company A's memory → none", async () => {
  await saveOne(keyA());
  const got = await loadMemory({ ...keyA(), workspaceId: wsB }, [persona], "other-sim");
  assert.equal(got.size, 0);
});
t("2 same company, other sector → none", async () => {
  const got = await loadMemory(keyA(AD, FASH), [persona], "other-sim");
  assert.equal(got.size, 0);
});
t("3 same company + sector, other ad → none", async () => {
  const got = await loadMemory(keyA(AD2), [persona], "other-sim");
  assert.equal(got.size, 0);
});
t("4 same ad, company, sector → the stored view (only positive case)", async () => {
  const got = await loadMemory(keyA(), [persona], "other-sim");
  assert.equal(got.get(persona), "would try it");
});
t("5 back-test run gets no memory key", async () => {
  const k = memoryKeyFor({ id: simB, goal: "backtest", source: "admin_backtest", target: { sector: "fmcg_grocery" } }, ws, { id: opt, creative_id: "x" }, { competitor: false, otherBrand: false });
  assert.equal(k, null);
});
t("6 competitor ad and other-brand ad get no memory key", async () => {
  const sm = { id: sim, goal: "pick_winner", source: "app", target: { sector: "fmcg_grocery" } };
  assert.equal(memoryKeyFor(sm, ws, { id: opt }, { competitor: true, otherBrand: false }), null);
  assert.equal(memoryKeyFor(sm, ws, { id: opt }, { competitor: false, otherBrand: true }), null);
});
t("7 a run never reads its own earlier rows back", async () => {
  const got = await loadMemory(keyA(), [persona], sim);
  assert.equal(got.size, 0);
});
t("8 missing or bad key is rejected before any read", async () => {
  await assert.rejects(loadMemory({ workspaceId: ws, sectorId: 0, adKey: AD }, [persona], "x"), /sectorId/);
  await assert.rejects(loadMemory({ workspaceId: "", sectorId: FMCG, adKey: AD }, [persona], "x"), /workspaceId/);
  await assert.rejects(saveMemory({ workspaceId: ws, sectorId: FMCG, adKey: "bad" }, []), /adKey/);
});
t("9 upsert: saving twice keeps one row", async () => {
  await saveOne(keyA(), sim, "changed view");
  const { count } = await db.from("persona_memory").select("persona_id", { count: "exact", head: true }).eq("workspace_id", ws);
  assert.equal(count, 1);
});
t("10 workspace delete removes its memory", async () => {
  await db.from("workspaces").delete().eq("id", ws);
  const { count } = await db.from("persona_memory").select("persona_id", { count: "exact", head: true }).eq("persona_id", persona);
  assert.equal(count, 0);
  ws = "";
});
t("11 person delete removes memory", async () => {
  // a fresh workspace for this case
  ws = (await db.from("workspaces").insert({ name: tag + "-C" }).select("id").single()).data!.id;
  const b2 = (await db.from("brands").insert({ workspace_id: ws, name: tag + "-C" }).select("id").single()).data!.id;
  sim = (await db.from("simulations").insert({ brand_id: b2, goal: "pick_winner", preset: "quick", engine_version: "engine-0.9", prompt_version: "react-0.9", persona_set_version: "test-v2", model: "claude-haiku-5-5", agents_per_run: 1, repeat_runs: 1, name: tag + "-C", source: "app", target: { sector: "fmcg_grocery" } }).select("id").single()).data!.id;
  opt = (await db.from("simulation_options").insert({ simulation_id: sim, position: 1, label: "Maggi" }).select("id").single()).data!.id;
  await saveOne(keyA());
  await db.from("personas").delete().eq("id", persona);
  const { count } = await db.from("persona_memory").select("persona_id", { count: "exact", head: true }).eq("workspace_id", ws);
  assert.equal(count, 0);
  persona = "";
});

(async () => {
  let failed = 0;
  try {
    await setup();
    for (const [name, fn] of log) {
      try {
        await fn();
        console.log("PASS", name);
      } catch (e) {
        failed++;
        console.log("FAIL", name, "→", e instanceof Error ? e.message : e);
      }
    }
  } finally {
    await cleanup();
  }
  console.log(failed ? `${failed} FAILED` : `all ${log.length} leak tests passed`);
  process.exit(failed ? 1 : 0);
})();
