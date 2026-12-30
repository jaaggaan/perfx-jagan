// Leak tests for the memory barrier logic (no database). Run: npx tsx scripts/memory-barrier.test.mts
import assert from "node:assert/strict";
import { assertMemoryKey, assertNotBacktest, matchRows, memoryFilter, type MemoryKey } from "../src/lib/memory/barrier";
import { adKey } from "../src/lib/memory/ad-key";

const WS_A = "11111111-1111-4111-8111-111111111111";
const WS_B = "22222222-2222-4222-8222-222222222222";
const AD_1 = adKey({ creativeId: "c1", headline: "Maggi ₹5", offer: "none" });
const AD_2 = adKey({ creativeId: "c2", headline: "Maggi ₹5", offer: "none" });
const FASHION = 1, FMCG = 3;
const k = (workspaceId: string, sectorId: number, adKey: string): MemoryKey => ({ workspaceId, sectorId, adKey });

// Rows as the table would hold them
const rows = [
  { id: "r1", workspace_id: WS_A, sector_id: FMCG, ad_key: AD_1, opinion: "would try it" },
  { id: "r2", workspace_id: WS_B, sector_id: FMCG, ad_key: AD_1, opinion: "other company" },
  { id: "r3", workspace_id: WS_A, sector_id: FASHION, ad_key: AD_1, opinion: "other sector" },
  { id: "r4", workspace_id: WS_A, sector_id: FMCG, ad_key: AD_2, opinion: "other ad" },
];
const ids = (rs: { id: string }[]) => rs.map((r) => r.id).sort();

// 1. Company B never sees company A
assert.deepEqual(ids(matchRows(rows, k(WS_B, FMCG, AD_1))), ["r2"]);
assert.deepEqual(ids(matchRows(rows, k(WS_A, FMCG, AD_1))), ["r1"]);
// 2. Same company, other sector: zero rows for that sector
assert.deepEqual(ids(matchRows(rows, k(WS_A, 8, AD_1))), []);
// 3. Same company + sector, other ad: zero rows
assert.deepEqual(ids(matchRows(rows, k(WS_A, FMCG, adKey({ creativeId: "c9" })))), []);
// 4. Same ad, company, sector: the stored row is the only positive case
assert.deepEqual(ids(matchRows(rows, k(WS_A, FMCG, AD_1))), ["r1"]);
// 8. Missing or bad keys are rejected before any read
assert.throws(() => memoryFilter(k("", FMCG, AD_1)), /workspaceId/);
assert.throws(() => memoryFilter(k(WS_A, 0, AD_1)), /sectorId/);
assert.throws(() => memoryFilter(k(WS_A, FMCG, "")), /adKey/);
assert.throws(() => memoryFilter(k(WS_A, FMCG, "not-a-hash")), /adKey/);
assert.throws(() => assertMemoryKey(undefined), /key missing/);
// 5. Back-tests are refused with memory on
assert.throws(() => assertNotBacktest({ goal: "backtest" }), /back-tests/);
assert.throws(() => assertNotBacktest({ source: "admin_backtest" }), /back-tests/);
assert.doesNotThrow(() => assertNotBacktest({ goal: "pick_winner", source: "app" }));
// Ad key: same ad → same key; price change → new key; re-casing/spacing → same key
assert.equal(adKey({ creativeId: "c1", headline: "Maggi ₹5" }), adKey({ creativeId: "c1", headline: "  maggi   ₹5 " }));
assert.notEqual(adKey({ creativeId: "c1", headline: "Maggi ₹5" }), adKey({ creativeId: "c1", headline: "Maggi ₹4" }));
assert.notEqual(adKey({ creativeId: "c1" }), adKey({ creativeId: "c2" }));

console.log("memory barrier tests: 9 groups passed (logic only; SQL rule and cascades are tested after migration 0035 is applied)");
