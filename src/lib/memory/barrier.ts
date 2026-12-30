/**
 * Persona brain (memory) barrier rules, 23 Dec 2026. Founder rules, locked:
 *  1. Company barrier: a workspace's memory is never visible to another workspace or user.
 *  2. Ad barrier: an opinion is reused only for the same ad (same ad_key). Similar-ad reuse is phase 2.
 *  3. Sector barrier: memory never crosses sectors.
 * Scope: workspace + sector + ad. Back-tests stay memory-free (refused in code, see assertNotBacktest).
 *
 * Every read must name all three keys. There is no read-all path. The database function (migration 0035)
 * enforces the same rule for the service role, which bypasses RLS.
 */

export type MemoryKey = {
  workspaceId: string;
  sectorId: number;
  adKey: string;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Throws unless all three keys are present and valid. Used before every read and every write. */
export function assertMemoryKey(k: Partial<MemoryKey> | null | undefined): asserts k is MemoryKey {
  if (!k) throw new Error("memory: key missing");
  if (!k.workspaceId || !UUID.test(k.workspaceId)) throw new Error("memory: workspaceId missing or invalid");
  if (!Number.isInteger(k.sectorId) || (k.sectorId as number) < 1) throw new Error("memory: sectorId missing or invalid (no memory without a sector)");
  if (!k.adKey || !/^[0-9a-f]{64}$/.test(k.adKey)) throw new Error("memory: adKey missing or invalid");
}

/** The filter a read must use. Exactly these three columns, always. */
export function memoryFilter(k: MemoryKey): { workspace_id: string; sector_id: number; ad_key: string } {
  assertMemoryKey(k);
  return { workspace_id: k.workspaceId, sector_id: k.sectorId, ad_key: k.adKey };
}

/** Back-tests stay memory-free, permanently (founder rule 4). */
export function assertNotBacktest(sim: { goal?: string | null; source?: string | null }) {
  if (sim.goal === "backtest" || sim.source === "admin_backtest") throw new Error("memory: back-tests run without memory");
}

/**
 * Reference matcher with the same semantics as the database rule: returns only rows whose three keys equal the key.
 * Used by the leak tests (scripts/memory-barrier.test.mts), so the rule is checked even before the table exists.
 */
export function matchRows<T extends { workspace_id: string; sector_id: number; ad_key: string }>(rows: T[], k: MemoryKey): T[] {
  const f = memoryFilter(k);
  return rows.filter((r) => r.workspace_id === f.workspace_id && r.sector_id === f.sector_id && r.ad_key === f.ad_key);
}
