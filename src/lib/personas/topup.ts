import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { GENERATE_BATCH, GENERATE_CALLS_PER_STEP, PRESETS, VERSIONS } from "@/lib/config";
import { matchesTarget, type AudiencePersona, type Target } from "@/lib/engine/audience";
import { buildPersonas } from "./builder";

/** Starter size for an industry pool (founder, 4 Dec 2026: at least 1,000 real-estate people). */
const RE_SEED_SIZE = 1000;

/** 🔴 Night window (IST) and a per-night ceiling so the agent can't run up cost. */
const WINDOW_IST = [1, 6]; // 1am–6am
const MAX_PER_NIGHT = 600;

function istHour() {
  return (new Date().getUTCHours() + 5 + (new Date().getUTCMinutes() + 30 >= 60 ? 1 : 0)) % 24;
}

/**
 * Nightly agent: builds people for the segments brands asked for that are still thin,
 * so tomorrow's runs find enough people instantly. One small batch per cron tick.
 */
export async function nightlyTopUpTick() {
  const h = istHour();
  const db = createAdminClient();
  // "seed:" rows build the starter pool straight away; everything else waits for the night window
  const night = h >= WINDOW_IST[0] && h < WINDOW_IST[1];
  const since = new Date(Date.now() - 12 * 3600_000).toISOString();
  const { count: builtTonight } = await db.from("personas").select("id", { count: "exact", head: true }).eq("origin", "generated").is("created_by_simulation", null).gte("enriched_at", since);
  if (night && (builtTonight ?? 0) >= MAX_PER_NIGHT) return { skipped: "nightly cap reached" };

  const { data: demand } = await db.from("segment_demand").select("*").order("requests", { ascending: false }).limit(20);
  for (const d of demand ?? []) {
    if (!night && !String(d.segment_key).startsWith("seed:")) continue;
    if (d.last_topped_up_at && Date.now() - new Date(d.last_topped_up_at).getTime() < 20 * 3600_000) continue;
    const target = d.target as Target;
    // Industry seed (e.g. "seed:re-open") builds the whole starter pool; other segments a Deep run's worth
    const want = target.industry && String(d.segment_key).startsWith("seed:") ? RE_SEED_SIZE : target.customer_type === "b2b" ? PRESETS.deep.agentsB2b : PRESETS.deep.agents;
    const { data: pool } = await db.from("personas").select("id, code, age, gender, city, state, tier, languages, income, income_month_inr, meta_interests, profile, persona_type, pool_status, industry_pool").eq("set_version", VERSIONS.personaSet).eq("persona_type", target.customer_type ?? "b2c").in("pool_status", ["provisional", "active"]).limit(5000);
    const have = ((pool ?? []) as AudiencePersona[]).filter((p) => matchesTarget(p, target)).length;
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
