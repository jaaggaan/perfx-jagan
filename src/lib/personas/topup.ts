import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { GENERATE_BATCH, GENERATE_CALLS_PER_STEP, GENERATION_ON, PRESETS, VERSIONS } from "@/lib/config";
import { SECTOR_RELEVANT_SHARE, isSector, isSectorRelevant } from "./sectors";
import { matchesTarget, type AudiencePersona, type Target } from "@/lib/engine/audience";
import { buildPersonas } from "./builder";

/** Starter size for an industry pool (founder, 4 Dec 2026: at least 1,000 real-estate people). */
const RE_SEED_SIZE = 1000;

/** 🔴 Night window (IST) and a per-night ceiling so the agent can't run up cost. */
const WINDOW_IST = [1, 6]; // 1am–6am
const MAX_PER_NIGHT = 600;
/**
 * Hard ceiling on background building across ALL hours (seeds included), rolling 24 hours.
 * Added 8 Dec 2026 after the real-estate seed kept building all day: the seed path skipped the
 * night cap, and its pool count could never reach the target. 🔴 600 ≈ a few hundred ₹ a day at most.
 */
const MAX_PER_DAY = 600;
/**
 * Background building is OFF by default (founder, 15 Dec 2026: stop daily persona building).
 * It runs only if PERFX_TOPUP_ON=1 is set in Vercel on purpose. PERFX_TOPUP_OFF=1 always wins.
 */
const TOPUP_OFF = process.env.PERFX_TOPUP_ON !== "1" || process.env.PERFX_TOPUP_OFF === "1";

function istHour() {
  return (new Date().getUTCHours() + 5 + (new Date().getUTCMinutes() + 30 >= 60 ? 1 : 0)) % 24;
}

/**
 * Nightly agent: builds people for the segments brands asked for that are still thin,
 * so tomorrow's runs find enough people instantly. One small batch per cron tick.
 */
export async function nightlyTopUpTick() {
  if (TOPUP_OFF) return { skipped: "background building off (set PERFX_TOPUP_ON=1 to enable)" };
  if (!GENERATION_ON) return { skipped: "persona generation off (PERFX_GENERATE)" };
  const h = istHour();
  const db = createAdminClient();
  // "seed:" rows build the starter pool straight away; everything else waits for the night window
  const night = h >= WINDOW_IST[0] && h < WINDOW_IST[1];
  const builtSince = async (hours: number) => {
    const since = new Date(Date.now() - hours * 3600_000).toISOString();
    const { count, error } = await db.from("personas").select("id", { count: "exact", head: true }).eq("origin", "generated").is("created_by_simulation", null).gte("enriched_at", since);
    // If we can't count, don't build: an unknown spend is treated as over the cap
    return error ? Number.POSITIVE_INFINITY : (count ?? 0);
  };
  if ((await builtSince(24)) >= MAX_PER_DAY) return { skipped: "daily cap reached" };
  if (night && (await builtSince(12)) >= MAX_PER_NIGHT) return { skipped: "nightly cap reached" };

  const { data: demand } = await db.from("segment_demand").select("*").order("requests", { ascending: false }).limit(20);
  for (const d of demand ?? []) {
    if (!night && !String(d.segment_key).startsWith("seed:")) continue;
    if (d.last_topped_up_at && Date.now() - new Date(d.last_topped_up_at).getTime() < 20 * 3600_000) continue;
    const target = d.target as Target;
    // Industry seed (e.g. "seed:re-open") builds the whole starter pool; other segments a Deep run's worth
    const isIndustrySeed = Boolean(target.industry) && String(d.segment_key).startsWith("seed:");
    let want = isIndustrySeed ? RE_SEED_SIZE : target.customer_type === "b2b" ? PRESETS.deep.agentsB2b : PRESETS.deep.agents;
    let have: number;
    if (isIndustrySeed) {
      // Count the industry pool in the database. Loading a mixed batch and counting in code
      // never reached the target (row limits), so the seed kept building (bug, 4–8 Dec 2026).
      const { count, error } = await db.from("personas").select("id", { count: "exact", head: true }).eq("set_version", VERSIONS.personaSet).eq("industry_pool", target.industry as string).in("pool_status", ["provisional", "active"]);
      if (error) continue; // can't count = don't build
      have = count ?? 0;
    } else {
      let q = db.from("personas").select("id, code, age, gender, city, state, tier, languages, income, income_month_inr, meta_interests, profile, shopping, summary, relevant_sectors, persona_type, pool_status, industry_pool").eq("set_version", VERSIONS.personaSet).eq("persona_type", target.customer_type ?? "b2c").in("pool_status", ["provisional", "active"]);
      q = target.industry ? q.eq("industry_pool", target.industry) : q.is("industry_pool", null);
      const { data: pool, error } = await q.limit(1000);
      if (error) continue;
      const inTarget = ((pool ?? []) as AudiencePersona[]).filter((p) => matchesTarget(p, target));
      // Sector segments: count the people relevant to the sector, and want the sector share of a Deep run
      const sector = isSector(target.sector) ? target.sector : null;
      have = sector ? inTarget.filter((p) => isSectorRelevant(p, sector)).length : inTarget.length;
      if (sector) want = Math.round(want * SECTOR_RELEVANT_SHARE);
    }
    if (have >= want) {
      await db.from("segment_demand").update({ last_topped_up_at: new Date().toISOString() }).eq("segment_key", d.segment_key);
      continue;
    }
    const count = Math.min(want - have, GENERATE_BATCH * GENERATE_CALLS_PER_STEP);
    const res = await buildPersonas(target, count, null);
    return { segment: d.segment_key, have, built: res.made };
  }
  return { idle: true };
}
