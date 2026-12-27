import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { VERSIONS } from "@/lib/config";
import { SECTOR_IDS, isSector } from "@/lib/personas/sectors";
import { RE_POOL } from "@/lib/personas/re-skeleton";
import { adKey } from "./ad-key";
import { assertMemoryKey, assertNotBacktest, memoryFilter, type MemoryKey } from "./barrier";

/**
 * Persona memory, read and write (Steps 2–3, 23 Dec 2026). Off unless PERFX_MEMORY=on.
 * Memory is only used for app runs of a real brand: never back-tests, never competitor ads, never ads that show
 * another brand (their earlier views would be about the wrong brand). Opinions from the same run are not read
 * back into that run (so the repeat runs of one test stay independent).
 */
export const MEMORY_ON = process.env.PERFX_MEMORY === "on";

type SimLike = { goal?: string | null; source?: string | null; target?: unknown; id: string };
type OptionLike = {
  id: string;
  creative_id?: string | null;
  headline?: string | null;
  primary_text?: string | null;
  offer?: string | null;
  language?: string | null;
  tags?: Record<string, unknown> | null;
};

/** The memory key of one ad in one run, or null if this run/ad must not use memory. */
export function memoryKeyFor(sim: SimLike, workspaceId: string | null | undefined, option: OptionLike, opts: { competitor: boolean; otherBrand: boolean }): MemoryKey | null {
  if (!MEMORY_ON || !workspaceId) return null;
  try {
    assertNotBacktest(sim);
  } catch {
    return null;
  }
  if (sim.source !== "app" || opts.competitor || opts.otherBrand) return null;
  const t = (sim.target ?? {}) as { sector?: unknown; industry?: unknown };
  const sectorId = t.industry === RE_POOL ? SECTOR_IDS.real_estate : isSector(t.sector) ? SECTOR_IDS[t.sector] : null;
  if (!sectorId) return null;
  const card = ((option.tags ?? {}) as { ad_card?: Record<string, unknown> }).ad_card ?? {};
  const key: MemoryKey = {
    workspaceId,
    sectorId,
    adKey: adKey({
      creativeId: option.creative_id ?? option.id,
      headline: option.headline,
      primaryText: option.primary_text,
      offer: option.offer,
      language: option.language,
      onScreenText: typeof card.on_screen_text === "string" ? card.on_screen_text : null,
      priceOffer: typeof card.price_offer === "string" ? card.price_offer : null,
    }),
  };
  try {
    assertMemoryKey(key);
  } catch {
    return null;
  }
  return key;
}

/** Earlier views of this ad by these people, from other runs of the same company and sector. */
export async function loadMemory(key: MemoryKey, personaIds: string[], currentSimId: string): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  if (!personaIds.length) return out;
  const f = memoryFilter(key);
  const { data, error } = await createAdminClient().rpc("persona_memory_read", {
    ws: f.workspace_id,
    sector: f.sector_id,
    ad: f.ad_key,
    who: personaIds,
  });
  if (error) return out; // memory is optional: a failed read means no earlier view, never a failed run
  for (const r of (data ?? []) as { persona_id: string; opinion: string; simulation_id: string | null }[]) {
    if (r.simulation_id === currentSimId) continue;
    out.set(r.persona_id, r.opinion);
  }
  return out;
}

/** Saves each person's short view of this ad. Upserts on the unique key, so a retried job never duplicates. */
export async function saveMemory(
  key: MemoryKey,
  rows: { persona_id: string; opinion: string; reaction: Record<string, unknown>; simulation_id: string; option_id: string }[],
) {
  assertMemoryKey(key);
  const usable = rows.filter((r) => r.opinion && r.opinion.trim().length > 0);
  if (!usable.length) return 0;
  const f = memoryFilter(key);
  const { error } = await createAdminClient()
    .from("persona_memory")
    .upsert(
      usable.map((r) => ({
        persona_id: r.persona_id,
        workspace_id: f.workspace_id,
        sector_id: f.sector_id,
        ad_key: f.ad_key,
        opinion: r.opinion.slice(0, 300),
        reaction: r.reaction,
        simulation_id: r.simulation_id,
        option_id: r.option_id,
        engine_version: VERSIONS.engine,
        prompt_version: VERSIONS.reactionPrompt,
      })),
      { onConflict: "workspace_id,sector_id,ad_key,persona_id" },
    );
  if (error) throw new Error(`memory save: ${error.message}`);
  return usable.length;
}
