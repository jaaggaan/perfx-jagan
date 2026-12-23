import "server-only";
import { productsNote } from "@/lib/site-products";
import { MIN_STOPS } from "@/lib/signal";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  MODELS,
  PERSONA_BATCH_SIZE,
  HYBRID_ON,
  ANCHOR_SHARE,
  CARD_BATCH_SIZE,
  DRIFT_TOLERANCE,
  MIN_WIN_CHANCE,
  GENERATE_BATCH,
  GENERATE_CALLS_PER_STEP,
  AUTO,
  MAX_GENERATED_PER_RUN,
  GENERATION_ON,
  PRESETS,
  STEP_CONCURRENCY,
  VERSIONS,
  dailyCapFor,
  costCapFor,
  runOrigin,
  type CampaignType,
  type GoalKey,
  type PresetKey,
} from "@/lib/config";
import {
  assignBrandStates,
  deliveryWeight,
  exposureFor,
  hash01,
  isEngagedShopper,
  placementFor,
  ALL_PLACEMENTS,
  matchesTarget,
  normaliseMix,
  stateLine,
  type AudiencePersona,
  type BrandState,
  type Mix,
  type Target,
} from "./audience";
import { buildPersonas } from "@/lib/personas/builder";
import { balancedPick } from "@/lib/personas/skeleton";
import { SECTOR_RELEVANT_SHARE, SECTOR_VERSION, hasSectorAnswers, isSector, isSectorRelevant, sectorFromCategory, sectorPick, sectorProfileKey, type SectorKey } from "@/lib/personas/sectors";
import { RE_POOL, realEstateFromCategory } from "@/lib/personas/re-skeleton";
import { opinionSetIds } from "@/lib/personas/opinions";
import { enrichSectorAnswers } from "@/lib/personas/sector-enrich";
import { buildNatureCards, hasNature } from "@/lib/personas/nature";
import { adCardText, buildAdCard, isCurrentCard } from "./ad-card";
import { callClaude, extractJson } from "./claude";
import { loadMediaFor, type CreativeMedia } from "./creative-media";
import { familiarityPrompt } from "@/lib/competitors";
import type Anthropic from "@anthropic-ai/sdk";
import { anchorEmbeddings, embedTexts, embeddingsEnabled } from "./embed";
import {
  SCORING_VERSION,
  bootstrapOverall,
  collapseByPerson,
  confidenceLabel,
  intentScore,
  meanDist,
  overallScore,
  ssrDistribution,
  stageScores,
  weightsFor,
  type ScoredReaction,
  type StageKey,
} from "./scoring";
import {
  DIAGNOSIS_SYSTEM,
  REACTION_SYSTEM,
  REACTION_SYSTEM_LEADS,
  REACTION_SYSTEM_CARD,
  REACTION_SYSTEM_LEADS_CARD,
  optionBlock,
  reactionUserPrompt,
  type OptionForPrompt,
  type PersonaForPrompt,
  type SimContext,
} from "./prompts";

export type NewOption = {
  label: string;
  creative_id?: string | null;
  description?: string | null;
  headline?: string | null;
  primary_text?: string | null;
  offer?: string | null;
  language?: string | null;
  format?: string | null;
  tags?: Record<string, unknown>;
  past_ad_id?: string | null;
};


/**
 * Creates the simulation and its options, then prepares the audience. If enough personas match the
 * target, jobs are queued and the run starts; if not, it stays "preparing" and the next steps generate
 * test personas for the target (no long work inside this request). Caller must have checked brand access.
 */
/** All the text we already have about what's being advertised: option fields, tags and the ad card, if built. */
function adContentText(options: NewOption[]): string {
  const bits: unknown[] = [];
  for (const o of options) {
    bits.push(o.headline, o.description, o.primary_text, o.offer);
    const tags = o.tags ?? {};
    bits.push(tags.hook, tags.on_screen_text, tags.proof, tags.angle);
    const card = (tags as { ad_card?: Record<string, unknown> }).ad_card;
    if (card) bits.push(card.product, card.brand, card.price_offer, card.on_screen_text, card.look);
  }
  return bits.filter((v) => typeof v === "string" && v).join(" ");
}

/** A run's target with its industry pool settled: a pool key, or none ("auto" uses the ad and brand's category). */
function resolveIndustry(t: Target | undefined, classifyText: string | null | undefined): Target | undefined {
  if (!t) return t;
  const { industry, ...rest } = t;
  if (t.customer_type === "b2b" || !industry || industry === "none") return rest;
  const key = industry === "auto" ? realEstateFromCategory(classifyText) : industry;
  return key ? { ...rest, industry: key } : rest;
}

/** A run's target with its sector settled: a sector key, or no sector ("auto" uses the ad and brand's category). */
function resolveSector(t: Target | undefined, classifyText: string | null | undefined): Target | undefined {
  if (!t) return t;
  const { sector, ...rest } = t;
  if (t.customer_type === "b2b" || t.industry || !sector || sector === "none") return rest;
  const key = sector === "auto" ? sectorFromCategory(classifyText) : sector;
  return key ? { ...rest, sector: key } : rest;
}

export async function createSimulation(input: {
  brandId: string;
  name: string;
  goal: GoalKey;
  preset: PresetKey;
  context: SimContext;
  options: NewOption[];
  costCapInr?: number;
  createdBy: string | null;
  source?: "app" | "score_api" | "admin_backtest";
  campaignType?: CampaignType;
  target?: Target;
  mix?: Partial<Mix>;
}) {
  const db = createAdminClient();
  const preset = PRESETS[input.preset];
  const size = input.target?.customer_type === "b2b" ? preset.agentsB2b : preset.agents;
  const campaignType = input.campaignType ?? "prospecting";
  const mix = normaliseMix(input.mix, campaignType);

  const { data: brandRow } = await db.from("brands").select("workspace_id, category, workspaces(kind)").eq("id", input.brandId).single();
  // Industry pool, then sector: resolve "auto" from what we already know about the ad (and the brand's category
  // as a fallback) — so a run reuses the matching Excel pool before ever building new people. "none", B2B and
  // industry pools run without a sector.
  const brandCategory = (brandRow as { category?: string | null } | null)?.category;
  const classifyText = [brandCategory, adContentText(input.options)].filter(Boolean).join(" ");
  const target = resolveSector(resolveIndustry(input.target, classifyText), classifyText);
  if (brandRow) {
    const dailyCap = dailyCapFor((brandRow.workspaces as unknown as { kind: string | null } | null)?.kind);
    const { data: spent } = await db.rpc("workspace_spend_since", { ws: brandRow.workspace_id, since: new Date(Date.now() - 86_400_000).toISOString() });
    if (Number(spent ?? 0) >= dailyCap)
      throw new Error(`Daily AI spend limit reached for this workspace (₹${dailyCap.toLocaleString("en-IN")} in 24 hours). Try again later or ask PerfX to raise it.`);
  }

  const { data: anyPersona } = await db.from("personas").select("id, is_test").eq("set_version", VERSIONS.personaSet).limit(1);
  if (!anyPersona?.length) throw new Error(`No personas found for set "${VERSIONS.personaSet}". Run the migrations.`);

  const { data: sim, error } = await db
    .from("simulations")
    .insert({
      brand_id: input.brandId,
      name: input.name,
      goal: input.goal,
      preset: input.preset,
      // origin: which deployment started the run. The cron only steps runs from its own deployment, so a run
      // started on local dev (same database) isn't half-processed by production's older code.
      context: { ...input.context, origin: runOrigin() },
      status: "preparing",
      is_demo: anyPersona.some((p) => p.is_test),
      engine_version: VERSIONS.engine,
      prompt_version: [VERSIONS.reactionPrompt, target?.industry ? VERSIONS.rePool : null, target?.sector ? SECTOR_VERSION : null, HYBRID_ON ? `${VERSIONS.adCard}+${VERSIONS.nature}` : null].filter(Boolean).join("+"),
      scoring_version: SCORING_VERSION,
      persona_set_version: VERSIONS.personaSet,
      model: MODELS.reactions,
      agents_per_run: size,
      repeat_runs: preset.runs,
      sample_size: size,
      campaign_type: campaignType,
      target: target ?? {},
      audience_mix: mix,
      cost_cap_inr: input.costCapInr ?? costCapFor(input.options.length),
      created_by: input.createdBy,
      source: input.source ?? "app",
    })
    .select("id")
    .single();
  if (error) throw error;

  const { error: oErr } = await db.from("simulation_options").insert(
    input.options.map((o, i) => ({
      simulation_id: sim.id,
      position: i + 1,
      label: o.label,
      creative_id: o.creative_id ?? null,
      description: o.description ?? null,
      headline: o.headline ?? null,
      primary_text: o.primary_text ?? null,
      offer: o.offer ?? null,
      language: o.language ?? null,
      format: o.format ?? null,
      tags: o.tags ?? {},
      past_ad_id: o.past_ad_id ?? null,
    })),
  );
  if (oErr) throw oErr;

  await prepareAudience(sim.id, false);
  return sim.id as string;
}

const AUDIENCE_COLS = "id, code, age, gender, city, state, tier, languages, income, income_month_inr, meta_interests, profile, shopping, summary, relevant_sectors, persona_type, pool_status, industry_pool";

/** Remembers which segments brands ask for, so the nightly agent builds them ahead. */
async function noteDemand(target: Target, weight = 1) {
  const db = createAdminClient();
  const key = JSON.stringify({ ...target, description: undefined });
  const { data } = await db.from("segment_demand").select("requests").eq("segment_key", key).maybeSingle();
  await db.from("segment_demand").upsert({ segment_key: key, target: { ...target, description: undefined }, persona_type: target.customer_type ?? "b2c", requests: (data?.requests ?? 0) + weight, last_requested_at: new Date().toISOString() });
}

/**
 * Egress (23 Dec 2026): for consumer (b2c) targets the pool is read without the full profile (~5 KB a row).
 * Matching and picking read only: relevant_sectors (sector pick), profile.nature.v and .who (hasNature: does this
 * person have a current nature card) and profile.sector_<key> for the run's sector (has sector answers). Those are
 * read on their own and put back into a stub profile. Anyone with no sector list is re-read in full, because sector scoring then falls
 * back to shopping and profile answers. b2b targets match on profile fields and keep the full read. Reactions and
 * nature-card building load full rows by id, so they are unaffected.
 */
const MATCH_LEAN_COLS = "id, code, age, gender, city, state, tier, languages, income, income_month_inr, meta_interests, relevant_sectors, persona_type, pool_status, industry_pool, nature_v:profile->nature->v, nature_who:profile->nature->>who";

type LeanRow = Omit<AudiencePersona, "profile"> & { nature_v?: unknown; nature_who?: string | null; sector_answers?: unknown };

function fromLean(r: LeanRow, sector: SectorKey | null): AudiencePersona {
  const { nature_v, nature_who, sector_answers, ...rest } = r;
  const profile: Record<string, unknown> = {};
  if (nature_v != null || nature_who != null) profile.nature = { v: nature_v, who: nature_who };
  if (sector && sector_answers != null) profile[sectorProfileKey(sector)] = sector_answers;
  return { ...rest, profile } as AudiencePersona;
}

async function matchedPersonas(target: Target) {
  const db = createAdminClient();
  const lean = (target.customer_type ?? "b2c") === "b2c";
  const sector = isSector(target.sector) ? target.sector : null;
  const cols = !lean ? AUDIENCE_COLS : sector ? `${MATCH_LEAN_COLS}, sector_answers:profile->${sectorProfileKey(sector)}` : MATCH_LEAN_COLS;
  const all: AudiencePersona[] = [];
  for (let from = 0; ; from += 1000) {
    // Pool, type and status filtered in the database (8 Dec 2026): the full table is ~30,000 people across
    // pools, and loading all of them with their profiles made every prepare step slow
    let q = db
      .from("personas")
      .select(cols)
      .eq("set_version", VERSIONS.personaSet)
      .eq("persona_type", target.customer_type ?? "b2c")
      .or("pool_status.is.null,pool_status.not.in.(rejected,archived)");
    q = target.industry ? q.eq("industry_pool", target.industry) : q.is("industry_pool", null);
    const { data } = await q.order("code").range(from, from + 999);
    all.push(...(lean ? ((data ?? []) as unknown as LeanRow[]).map((r) => fromLean(r, sector)) : ((data ?? []) as unknown as AudiencePersona[])));
    if (!data || data.length < 1000) break;
  }
  if (lean) {
    // No sector list: sector scoring falls back to shopping and profile answers, so read those people in full
    // (0 people on 23 Dec 2026; every person built since 9 Dec has the list)
    const noSectors = all.filter((p) => !p.relevant_sectors?.length).map((p) => p.id);
    for (let i = 0; i < noSectors.length; i += 200) {
      const { data } = await db.from("personas").select(AUDIENCE_COLS).in("id", noSectors.slice(i, i + 200));
      const full = new Map(((data ?? []) as unknown as AudiencePersona[]).map((r) => [r.id, r]));
      for (let j = 0; j < all.length; j++) if (full.has(all[j].id)) all[j] = full.get(all[j].id)!;
    }
  }
  return all.filter((p) => matchesTarget(p, target));
}

/** The general pool behind a target: same pool (general or real estate) and customer type, no other filters. */
function generalTarget(t: Target): Target {
  return { customer_type: t.customer_type, ...(t.industry === RE_POOL ? { industry: RE_POOL } : {}) };
}

/** Generation off: tops a short audience up from the general pool, in the data's proportions. */
async function generalFill(target: Target, exclude: Set<string>, count: number, seed: string) {
  if (count <= 0) return { ids: [] as string[], people: [] as AudiencePersona[] };
  const wide = generalTarget(target);
  const people = (await matchedPersonas(wide)).filter((p) => !exclude.has(p.id));
  return { ids: balancedPick(people, wide, count, seed), people };
}

/**
 * Preparing phase: match the target; generate more test personas if short (only when allowed,
 * i.e. from a step, never inside the request that created the run); then sample, assign brand
 * states and queue one job per persona × option × run.
 */
export async function prepareAudience(simulationId: string, allowGenerate: boolean) {
  const db = createAdminClient();
  // Claim the preparing step so the open page and the background runner never prepare twice.
  const stale = new Date(Date.now() - 120_000).toISOString();
  const { data: claimed } = await db
    .from("simulations")
    .update({ prepare_locked_at: new Date().toISOString() })
    .eq("id", simulationId)
    .eq("status", "preparing")
    .or(`prepare_locked_at.is.null,prepare_locked_at.lt."${stale}"`)
    .select("*");
  const sim = claimed?.[0];
  if (!sim) return;
  try {
    await prepareClaimed(sim, allowGenerate);
  } finally {
    await db.from("simulations").update({ prepare_locked_at: null }).eq("id", simulationId);
  }
}

/**
 * Hybrid engine (9 Dec 2026): a seeded share of each run's people are "anchors" who see the real image with their
 * full profile, one per call (the old path). Everyone else reads the ad card with their nature card, several per
 * call. Seeded by run + person, so the same people are anchors for every ad in the run.
 */
function isAnchor(simulationId: string, personaId: string) {
  return !HYBRID_ON || hash01(simulationId, personaId, "anchor") < ANCHOR_SHARE;
}

/** Job batches for a set of people: anchors one per call, the card group CARD_BATCH_SIZE per call. */
function jobBatches(simulationId: string, ids: string[]) {
  const anchors = ids.filter((id) => isAnchor(simulationId, id));
  const card = ids.filter((id) => !isAnchor(simulationId, id));
  const out: string[][] = [];
  for (let i = 0; i < anchors.length; i += PERSONA_BATCH_SIZE) out.push(anchors.slice(i, i + PERSONA_BATCH_SIZE));
  for (let i = 0; i < card.length; i += CARD_BATCH_SIZE) out.push(card.slice(i, i + CARD_BATCH_SIZE));
  return out;
}

/**
 * Before people react (hybrid engine): every ad gets its ad card (described once), and every card-group person
 * gets their nature card (described once). Returns true if it did work this step (the next step continues).
 */
type PrepSim = { id: string; prepare_attempts: number | string; cost_inr: number | string; cost_cap_inr: number | string };
async function prepareCards(sim: PrepSim, sample: string[], byId: Map<string, AudiencePersona>, allowGenerate: boolean): Promise<boolean> {
  if (!HYBRID_ON || Number(sim.prepare_attempts) >= 30 || Number(sim.cost_inr) >= Number(sim.cost_cap_inr)) return false;
  const db = createAdminClient();
  const simulationId = sim.id as string;
  const bump = async (costInr: number, extra: Record<string, unknown> = {}) => {
    await db.from("simulations").update({ prepare_attempts: Number(sim.prepare_attempts) + 1, ...extra }).eq("id", simulationId);
    if (costInr) await db.rpc("add_sim_progress", { sim: simulationId, calls: 0, cost: costInr });
  };

  // 1. Ad cards (a card made at upload is reused; a failed card means that ad uses the image path for everyone)
  const { data: optRows } = await db.from("simulation_options").select("id, creative_id, tags").eq("simulation_id", simulationId);
  const needCard = (optRows ?? []).filter((o) => {
    const t = (o.tags ?? {}) as Record<string, unknown>;
    return o.creative_id && !isCurrentCard(t.ad_card) && !t.ad_card_failed;
  });
  if (needCard.length) {
    if (!allowGenerate) return true;
    let cost = 0;
    await Promise.all(
      needCard.slice(0, 6).map(async (o) => {
        const { data: cr } = await db.from("creatives").select("*").eq("id", o.creative_id).single();
        const existing = (cr?.tags as Record<string, unknown> | null)?.ad_card;
        let card = isCurrentCard(existing) ? existing : null;
        if (!card && cr) {
          const r = await buildAdCard(cr).catch(() => ({ card: null, costInr: 0 }));
          card = r.card;
          cost += r.costInr;
        }
        const tags = { ...((o.tags ?? {}) as Record<string, unknown>), ...(card ? { ad_card: card } : { ad_card_failed: true }) };
        await db.from("simulation_options").update({ tags }).eq("id", o.id);
      }),
    );
    await bump(cost);
    return true;
  }

  // 2. Nature cards for the card group (people without one fall back to their full profile, so this can stop early)
  const missing = sample.filter((id) => !isAnchor(simulationId, id) && !hasNature(byId.get(id)?.profile as Record<string, unknown> | null));
  if (!missing.length) return false;
  if (!allowGenerate) return true;
  const { data: full } = await db.from("personas").select("*").in("id", missing.slice(0, 96));
  const { costInr } = await buildNatureCards((full ?? []) as (PersonaForPrompt & { id: string })[], 12);
  // Nature cards describe people already matched from the pool, not new people — personas_needed stays 0 so
  // the progress page never says "building N more people" for this (fast, cheap, one-time) enrichment step.
  await bump(costInr, { personas_needed: 0 });
  return true;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function prepareClaimed(sim: any, allowGenerate: boolean) {
  const db = createAdminClient();
  const simulationId = sim.id as string;
  const target = (sim.target ?? {}) as Target;
  const need = Number(sim.sample_size ?? sim.agents_per_run);
  const matched = await matchedPersonas(target);
  // Coverage before any building: ready (enough people) / topped_up (half or more) / new_audience (built mostly from data)
  let quality = sim.audience_quality as string | null;
  if (!quality) {
    quality = matched.length >= need ? "ready" : matched.length >= need / 2 ? "topped_up" : "new_audience";
    await db.from("simulations").update({ audience_quality: quality }).eq("id", simulationId);
  }

  const short = need - matched.length;
  const canGenerate = GENERATION_ON && Number(sim.generated_count) < MAX_GENERATED_PER_RUN && Number(sim.prepare_attempts) < 30 && Number(sim.cost_inr) < Number(sim.cost_cap_inr);
  // A matched crowd big enough this time clears any "N more people needed" left over from an earlier, smaller
  // count (matchedPersonas can vary slightly call to call) — otherwise the progress page keeps saying "building"
  // long after the real work (ad cards, nature cards) has moved on and nothing is actually being generated.
  if (short <= 0 && Number(sim.personas_needed) > 0) {
    await db.from("simulations").update({ personas_needed: 0 }).eq("id", simulationId);
  }
  if (short > 0 && canGenerate) {
    await db.from("simulations").update({ personas_needed: short }).eq("id", simulationId);
    if (!allowGenerate) return; // the next step (run page or background) generates
    const count = Math.min(short, GENERATE_BATCH * GENERATE_CALLS_PER_STEP, MAX_GENERATED_PER_RUN - Number(sim.generated_count));
    const { made, costInr } = await buildPersonas(target, count, simulationId);
    await db
      .from("simulations")
      .update({ generated_count: Number(sim.generated_count) + made, prepare_attempts: Number(sim.prepare_attempts) + 1 })
      .eq("id", simulationId);
    if (costInr) await db.rpc("add_sim_progress", { sim: simulationId, calls: 0, cost: costInr });
    if (made < short) return; // more next step
    return; // enough people now; the next step handles the sector top-up and the pick (one build per step keeps it under the time limit)
  }

  // Sector layer: existing people first (CTO, 9 Dec 2026). The run never builds just because few matched people are
  // sector shoppers: sectorPick fills the gap from the wider target. The gap is recorded as demand instead, so the
  // nightly top-up grows that sector's shoppers without slowing this run. (Building only happens above, when the
  // whole matched crowd is smaller than the run needs.)
  const sector = isSector(target.sector) ? target.sector : null;
  const shortRelevant = sector && matched.length ? Math.round(need * SECTOR_RELEVANT_SHARE) - matched.filter((p) => isSectorRelevant(p, sector)).length : 0;

  // Real-estate opinion set (founder, 15 Dec 2026): when the audience has enough people with written opinions, the
  // run uses only them. Otherwise it uses everyone matched and the general fill below covers the rest.
  let pool = matched;
  let inSetCount = 0;
  if (target.industry === RE_POOL) {
    const setIds = await opinionSetIds();
    const inSet = matched.filter((p) => setIds.has(p.id));
    inSetCount = inSet.length;
    if (inSet.length >= need) pool = inSet;
  }

  // Pick people in the proportions the real data expects for this target (no group over-represented)
  // Brand panel (founder, 16 Nov 2026): the same brand + same buyer always starts from the same people, so tests
  // across days are comparable. Auto adds the next people in the same fixed order.
  const panel = panelKey(sim.brand_id, target, sim.campaign_type);
  let sample: string[];
  const context: Record<string, unknown> = { ...((sim.context as Record<string, unknown>) ?? {}) };
  if (sector) {
    // Sector layer: most people relevant to the brand's sector, the rest from the wider target (sectors.ts)
    const picked = sectorPick(pool, target, need, panel, sector);
    sample = picked.ids;
    // Sector answers: people picked for the first time in this sector answer its questions first (stored on the
    // person, so later runs reuse them). A few batches per step; the pick is the same next step (fixed panel order).
    if (Number(sim.prepare_attempts) < 30 && Number(sim.cost_inr) < Number(sim.cost_cap_inr)) {
      const byId = new Map(matched.map((p) => [p.id, p]));
      const missing = sample.filter((id) => !hasSectorAnswers(byId.get(id)?.profile, sector));
      if (missing.length) {
        if (!allowGenerate) return;
        const { data: full } = await db.from("personas").select("*").in("id", missing.slice(0, 48));
        const { costInr } = await enrichSectorAnswers((full ?? []) as (PersonaForPrompt & { id: string })[], sector);
        // Sector answers describe people already matched from the pool, not new people — personas_needed stays 0
        // so the progress page never says "building N more people" for this (fast, cheap, one-time) enrichment step.
        await db.from("simulations").update({ prepare_attempts: Number(sim.prepare_attempts) + 1, personas_needed: 0 }).eq("id", simulationId);
        if (costInr) await db.rpc("add_sim_progress", { sim: simulationId, calls: 0, cost: costInr });
        return;
      }
    }
    context.sector_mix = { sector, relevant: picked.relevantPicked, total: picked.ids.length, available: picked.relevantAvailable };
  } else {
    sample = balancedPick(pool, target, need, panel);
  }
  if (target.industry === RE_POOL) context.opinion_set = { in_set: inSetCount, used: pool !== matched ? sample.length : 0 };
  // Generation off: the exact audience comes first, the general pool makes up any shortfall (same panel order every step)
  const byId = new Map(matched.map((p) => [p.id, p]));
  let filled = 0;
  if (!GENERATION_ON && sample.length < need) {
    const extra = await generalFill(target, new Set(sample), need - sample.length, `${panel}|general`);
    for (const p of extra.people) byId.set(p.id, p);
    sample = [...sample, ...extra.ids];
    filled = extra.ids.length;
    context.general_fill = { exact: sample.length - filled, general: filled };
  }
  if (!sample.length) {
    await db.from("simulations").update({ status: "failed", error: "No people in the pool match this audience." }).eq("id", simulationId);
    return;
  }
  await db.from("simulations").update({ context }).eq("id", simulationId);
  // Hybrid engine: ad cards and nature cards first (the pick is the same next step: fixed panel order)
  if (await prepareCards(sim, sample, byId, allowGenerate)) return;

  // Demand for the nightly agent, once per run (here, when the jobs are queued, not on every prepare step).
  // Pool too thin (under half the people needed were already there): it builds this segment first.
  // Few sector shoppers among the matched people: extra weight so it grows them.
  await noteDemand(target, (quality === "new_audience" ? 5 : 1) + (shortRelevant > 0 ? Math.max(1, Math.round(shortRelevant / 20)) : 0));

  const states = assignBrandStates(sample, sim.audience_mix as Mix, panel);
  await db.from("sim_audience").insert(states.map((s) => ({ simulation_id: simulationId, ...s })));

  const { data: opts } = await db.from("simulation_options").select("id").eq("simulation_id", simulationId);
  const batches = jobBatches(simulationId, sample);
  const jobs = [];
  for (let run = 1; run <= sim.repeat_runs; run++)
    for (const o of opts ?? []) for (const b of batches) jobs.push({ simulation_id: simulationId, option_id: o.id, run_no: run, persona_ids: b });
  for (let i = 0; i < jobs.length; i += 500) {
    const { error: jErr } = await db.from("sim_jobs").insert(jobs.slice(i, i + 500));
    if (jErr) throw jErr;
  }
  const note = filled
    ? `Only ${sample.length - filled} people matched this exact audience, so ${filled} more came from the general ${target.industry === RE_POOL ? "real-estate" : "consumer"} pool.`
    : sample.length < need
      ? `Only ${sample.length} people matched this audience (target ${need}); results are less steady.`
      : null;
  await db
    .from("simulations")
    .update({ status: "running", total_calls: jobs.length, matched_count: matched.length, agents_per_run: sample.length, personas_needed: 0, error: note })
    .eq("id", simulationId);
}

/** Marks the last image block for prompt caching, so repeat calls for the same ad read the images from cache. */
function withCache(blocks: Anthropic.ContentBlockParam[]): Anthropic.ContentBlockParam[] {
  const out = [...blocks];
  const last = out.length - 1;
  if (last >= 0) out[last] = { ...(out[last] as Anthropic.ImageBlockParam), cache_control: { type: "ephemeral" } } as Anthropic.ContentBlockParam;
  return out;
}

type SimJob = { id: string; option_id: string; run_no: number; persona_ids: string[]; attempts: number };

type Reaction = {
  code: string;
  stopped: boolean;
  watched: boolean;
  clicked: boolean;
  carted: boolean;
  bought: boolean;
  reason?: string;
  intent?: string;
  noticed_first?: string;
  understood?: string;
  doubt?: string;
  stop_chance?: number | null;
  watch_chance?: number | null;
  click_chance?: number | null;
  buy_chance?: number | null;
  /** The model's own clicked / carted / bought answers, before the outcome is drawn from its chances. */
  stated?: { clicked: boolean; carted: boolean; bought: boolean };
};

/** 0–100 chance → 0..1, or null if missing / not a number. */
function chance(x: unknown) {
  const n = Number(x);
  return x === null || x === undefined || x === "" || !Number.isFinite(n) ? null : Math.max(0, Math.min(100, n));
}

type AudienceRow = { persona_id: string; brand_state: BrandState; state_detail: string | null };

/**
 * Enforce the ladder: a later step can't be true if an earlier one is false.
 *
 * Click / cart / buy outcomes are drawn from the person's own stated chances (8 Dec 2026). Asked "did they click?",
 * the model answers the most likely outcome, so someone with a 15% click chance is almost always "no": the first
 * 5-poster test got 1 firm click in 1,000 reactions, although the chances averaged about 9%. Drawing from the chance
 * gives the expected number of clicks instead. The draw is seeded by run / ad / person, so re-scoring is repeatable.
 * Stop and watch stay as the model said (its quotes, doubts and intent text depend on them). The model's own
 * answers are kept in raw.stated for audit. Without chances (older prompts), the model's answers are used.
 */
function normalise(r: Reaction, seed: string): Reaction {
  const stopped = Boolean(r.stopped);
  const watched = stopped && Boolean(r.watched);
  const clickP = chance(r.click_chance);
  const buyP = chance(r.buy_chance);
  const clicked = watched && (clickP === null ? Boolean(r.clicked) : hash01(seed, "click") < clickP / 100);
  let carted: boolean;
  let bought: boolean;
  if (clicked && buyP !== null) {
    // P(cart | click) = min(1, 2·buy), then P(buy | cart) chosen so that P(buy | click) = buy_chance
    const b = buyP / 100;
    const cartP = Math.min(1, 2 * b);
    carted = hash01(seed, "cart") < cartP;
    bought = carted && cartP > 0 && hash01(seed, "buy") < b / cartP;
  } else {
    carted = clicked && Boolean(r.carted);
    bought = carted && Boolean(r.bought);
  }
  const stated = { clicked: Boolean(r.clicked), carted: Boolean(r.carted), bought: Boolean(r.bought) };
  const intent = watched ? String(r.intent ?? "").trim().slice(0, 300) : "";
  const noticed_first = String(r.noticed_first ?? "").trim().slice(0, 120);
  const u = String(r.understood ?? "").trim().toLowerCase();
  const understood = stopped && ["yes", "partly", "no"].includes(u) ? u : "";
  const doubt = watched ? String(r.doubt ?? "").trim().slice(0, 160) : "";
  return { ...r, stated, stopped, watched, clicked, carted, bought, intent, noticed_first, understood, doubt, stop_chance: chance(r.stop_chance), watch_chance: chance(r.watch_chance), click_chance: chance(r.click_chance), buy_chance: chance(r.buy_chance) };
}

/** SSR step: free-text intent → 1–5 spread → 0..1 score. Returns nulls if embeddings are unavailable. */
async function scoreIntents(texts: string[], kind: "buy" | "lead" = "buy"): Promise<{ dist: number[] | null; score: number | null }[]> {
  const empty = texts.map(() => ({ dist: null, score: null }));
  const idx = texts.map((t, i) => (t ? i : -1)).filter((i) => i >= 0);
  if (!idx.length || !embeddingsEnabled()) return empty;
  try {
    const [anchors, vecs] = await Promise.all([anchorEmbeddings(kind), embedTexts(idx.map((i) => texts[i]))]);
    const out = [...empty] as { dist: number[] | null; score: number | null }[];
    idx.forEach((i, j) => {
      const dist = ssrDistribution(vecs[j], anchors);
      out[i] = { dist, score: intentScore(dist) };
    });
    return out;
  } catch (e) {
    // Logged so a broken embedding setup (secret, function) shows up in server logs instead of silently using the fallback
    console.error("SSR embeddings failed, buy stage uses the fallback:", e instanceof Error ? e.message : e);
    return empty;
  }
}

const ACTIVE = ["preparing", "running", "diagnosing"];

/**
 * Runs the next few jobs of a simulation. Called by the open run page and by the background cron,
 * so no single request runs long (works within Vercel function time limits).
 */
export async function stepSimulation(simulationId: string) {
  const db = createAdminClient();
  const { data: sim } = await db.from("simulations").select("*, brands(name, category, brand_stage, aov_inr, cod_share_pct, products)").eq("id", simulationId).single();
  if (!sim) throw new Error("Simulation not found");
  if (!ACTIVE.includes(sim.status)) return progress(sim);
  if (sim.status === "preparing") {
    await prepareAudience(simulationId, true);
    const { data: fresh } = await db.from("simulations").select("*").eq("id", simulationId).single();
    return progress(fresh);
  }
  if (sim.status === "diagnosing") {
    await diagnoseStep(simulationId);
    const { data: fresh } = await db.from("simulations").select("*").eq("id", simulationId).single();
    return progress(fresh);
  }

  if (Number(sim.cost_inr) >= Number(sim.cost_cap_inr)) {
    await db
      .from("simulations")
      .update({ was_capped: true, error: "Cost cap reached; results use the reactions collected so far." })
      .eq("id", simulationId);
    await aggregateSimulation(simulationId);
    const { data: fresh } = await db.from("simulations").select("*").eq("id", simulationId).single();
    return progress(fresh);
  }

  const { data: claimed, error } = await db.rpc("claim_sim_jobs", { sim: simulationId, n: STEP_CONCURRENCY });
  if (error) throw error;
  const jobs = (claimed ?? []) as SimJob[];

  if (!jobs.length) {
    const { count } = await db
      .from("sim_jobs")
      .select("id", { count: "exact", head: true })
      .eq("simulation_id", simulationId)
      .in("status", ["pending", "working"])
      .lt("attempts", 3);
    if (!count) {
      // Only one caller ends the round: parallel step workers (and the cron) all get here at the same time.
      // running → aggregating is the lock; whoever wins it grows the sample or ranks, the rest just report progress.
      const { data: won } = await db.from("simulations").update({ status: "aggregating" }).eq("id", simulationId).eq("status", "running").select("id");
      if (won?.length) {
        await db.from("sim_jobs").update({ status: "failed" }).eq("simulation_id", simulationId).in("status", ["pending", "working"]);
        // Auto: if the winner isn't clear yet, add more people and keep going instead of finishing
        const grew = await growAutoSample(sim).catch(() => false);
        if (grew) await db.from("simulations").update({ status: "running" }).eq("id", simulationId).eq("status", "aggregating");
        else await aggregateSimulation(simulationId, true);
      }
    }
    const { data: fresh } = await db.from("simulations").select("*").eq("id", simulationId).single();
    return progress(fresh);
  }

  const brand = sim.brands as { name: string; category: string | null; brand_stage: string | null; aov_inr: number | null; cod_share_pct: number | null; products: { name: string; price: number | null }[] | null } | null;
  const aovNote = brand?.aov_inr ? `Typical order value about ₹${brand.aov_inr}.${brand.cod_share_pct ? ` About ${brand.cod_share_pct}% of orders are COD.` : ""}` : "";
  const priceNote = [productsNote(brand?.products), aovNote].filter(Boolean).join(" ") || undefined;
  const ctx: SimContext = {
    ...(sim.context as SimContext),
    brand_name: brand?.name,
    category: brand?.category ?? undefined,
    brand_familiarity: (sim.context as SimContext)?.brand_familiarity ?? (brand?.brand_stage === "known" ? "known brand" : "new / little-known brand"),
    price_note: priceNote,
    sector: isSector((sim.target as Target | null)?.sector) ? ((sim.target as Target).sector as SectorKey) : undefined,
  };

  const optionIds = [...new Set(jobs.map((j) => j.option_id))];
  const personaIds = [...new Set(jobs.flatMap((j) => j.persona_ids as string[]))];
  const [{ data: options }, { data: personas }, { data: audience }] = await Promise.all([
    db.from("simulation_options").select("*").in("id", optionIds),
    db.from("personas").select("*").in("id", personaIds),
    db.from("sim_audience").select("persona_id, brand_state, state_detail").eq("simulation_id", simulationId).in("persona_id", personaIds),
  ]);
  const optionById = new Map((options ?? []).map((o) => [o.id, o]));
  // The audience SEES the ad: image or video key frames, read once per step and shared by every persona call
  const mediaByCreative = await loadMediaFor((options ?? []).map((o) => o.creative_id as string).filter(Boolean)).catch(() => new Map<string, CreativeMedia>());
  const personaById = new Map((personas ?? []).map((p) => [p.id, p]));
  const stateById = new Map(((audience ?? []) as AudienceRow[]).map((a) => [a.persona_id, a]));
  const campaign = (sim.campaign_type ?? "prospecting") as CampaignType;

  const results = await Promise.all(
    jobs.map(async (job) => {
      const option = optionById.get(job.option_id) as OptionForPrompt & { id: string };
      // Competitor's ad (tagged in the wizard): shown as that brand's ad; nobody has a relationship with it
      const compTags = (option.tags ?? {}) as Record<string, unknown>;
      const isCompetitor = compTags.competitor === true;
      // Competitor benchmark: shown as that brand (as well-known as the brand set it), without our brand's price note
      const optCtx = isCompetitor
        ? { ...ctx, brand_name: String(compTags.competitor_brand || "another brand in the same category"), brand_familiarity: familiarityPrompt(compTags.competitor_familiarity), price_note: undefined }
        : ctx;
      const batch = (job.persona_ids as string[]).map((id) => personaById.get(id)).filter(Boolean) as (PersonaForPrompt & { id: string })[];
      // Per persona: brand relationship, how many times they've seen this ad, and how likely Meta would show it to them.
      const situ = new Map(
        batch.map((p) => {
          const a = stateById.get(p.id);
          const state: BrandState = isCompetitor ? "cold" : (a?.brand_state ?? "cold");
          const exposure = exposureFor(campaign, simulationId, p.id, job.option_id);
          const weight = deliveryWeight({
            personaInterests: p.meta_interests ?? null,
            adInterests: ((option.tags as Record<string, unknown>)?.meta_interests as string[] | undefined) ?? null,
            brandState: state,
            engagedShopper: isEngagedShopper(p.profile ?? null),
          });
          const where = ctx.placement === ALL_PLACEMENTS ? `; sees it in ${placementFor(simulationId, p.id, (p.profile as Record<string, unknown>) ?? null)}` : "";
          return [p.id, { state, exposure, weight, line: stateLine(state, a?.state_detail ?? null, exposure) + where }];
        }),
      );
      try {
        // Hybrid engine: card-group people read the ad card (text); anchors, and any ad without a card, see the image
        const cardObj = (option.tags as Record<string, unknown> | null)?.ad_card;
        const card = batch.length && !isAnchor(simulationId, batch[0].id) && isCurrentCard(cardObj) ? adCardText(cardObj) : null;
        const media = !card && (option as { creative_id?: string | null }).creative_id ? mediaByCreative.get((option as { creative_id?: string | null }).creative_id!) : undefined;
        const text = reactionUserPrompt(optCtx, option, batch, Object.fromEntries(batch.map((p) => [p.code, situ.get(p.id)!.line])), media, card);
        // Images first and cached (same for every person shown this ad), then the person-specific text
        const prompt: string | Anthropic.ContentBlockParam[] = media?.blocks.length ? [...withCache(media.blocks), { type: "text", text }] : text;
        // ~6% of replies used to fail as cut-off or non-JSON text (16 Nov 2026): more room, and a stricter nudge on retries
        const strict = "Reply with ONLY the JSON array described above. No other text before or after it.";
        const content = job.attempts > 1 ? (typeof prompt === "string" ? `${prompt}\n\n${strict}` : [...prompt, { type: "text" as const, text: strict }]) : prompt;
        const res = await callClaude({
          model: sim.model,
          system: card ? (sim.goal === "get_leads" ? REACTION_SYSTEM_LEADS_CARD : REACTION_SYSTEM_CARD) : sim.goal === "get_leads" ? REACTION_SYSTEM_LEADS : REACTION_SYSTEM,
          content,
          maxTokens: card ? 350 * batch.length + 500 : 450 * batch.length + 700,
        });
        const raw = extractJson<Reaction[] | Reaction>(res.text);
        const parsed = Array.isArray(raw) ? raw : [raw];
        const seedFor = (code: string) => `${simulationId}|${job.option_id}|${job.run_no}|${code}`;
        const byCode = new Map(parsed.map((r) => [r.code, normalise(r, seedFor(r.code))]));
        // A lone reply without a code belongs to the only person in a batch of one
        if (batch.length === 1 && !byCode.has(batch[0].code) && parsed.length === 1) byCode.set(batch[0].code, normalise(parsed[0], seedFor(batch[0].code)));
        const matched = batch.map((p) => ({ p, r: byCode.get(p.code) })).filter((x): x is { p: typeof x.p; r: Reaction } => Boolean(x.r));
        if (!matched.length) throw new Error("Reply had no usable reactions");
        // Batched reply missing more than half the people: retry the whole job rather than lose them
        if (matched.length * 2 < batch.length && job.attempts < 3) throw new Error(`Reply covered only ${matched.length} of ${batch.length} people`);
        const intents = await scoreIntents(matched.map((x) => x.r.intent ?? ""), sim.goal === "get_leads" ? "lead" : "buy");
        const rows = matched.map(({ p, r }, i) => ({
          simulation_id: simulationId,
          option_id: job.option_id,
          persona_id: p.id,
          job_id: job.id,
          run_no: job.run_no,
          stopped: r.stopped,
          watched: r.watched,
          clicked: r.clicked,
          carted: r.carted,
          bought: r.bought,
          reason: (r.reason ?? "").slice(0, 300),
          intent_text: r.intent || null,
          intent_dist: intents[i].dist,
          intent_score: intents[i].score,
          brand_state: situ.get(p.id)!.state,
          exposure: situ.get(p.id)!.exposure,
          delivery_weight: situ.get(p.id)!.weight,
          raw: { ...r, mode: card ? "card" : "image" },
        }));
        if (rows.length) await db.from("sim_reactions").insert(rows);
        await db
          .from("sim_jobs")
          .update({ status: "done", input_tokens: res.inputTokens, output_tokens: res.outputTokens, cost_inr: res.costInr, error: null })
          .eq("id", job.id);
        return { ok: true, cost: res.costInr };
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e);
        // Rate limits / overload are not the job's fault: put it back without using up an attempt.
        const status = (e as { status?: number }).status;
        const busy = status === 429 || status === 529;
        await db
          .from("sim_jobs")
          .update(
            busy
              ? { status: "pending", attempts: Math.max(0, job.attempts - 1), error: `API busy (${status}), will retry` }
              : { status: job.attempts >= 3 ? "failed" : "pending", error: message.slice(0, 500) },
          )
          .eq("id", job.id);
        return { ok: false, cost: 0 };
      }
    }),
  );

  const doneCalls = results.filter((r) => r.ok).length;
  const cost = results.reduce((s, r) => s + r.cost, 0);
  await db.rpc("add_sim_progress", { sim: simulationId, calls: doneCalls, cost });

  const { data: fresh } = await db.from("simulations").select("*").eq("id", simulationId).single();
  return progress(fresh);
}

function progress(sim: { id: string; status: string; total_calls: number; done_calls: number; cost_inr: number; cost_cap_inr: number; error?: string | null } | null) {
  if (!sim) return null;
  return {
    id: sim.id,
    status: sim.status,
    totalCalls: sim.total_calls,
    doneCalls: sim.done_calls,
    costInr: Number(sim.cost_inr),
    costCapInr: Number(sim.cost_cap_inr),
    error: sim.error ?? null,
  };
}

type ReactionRow = ScoredReaction & {
  option_id: string;
  persona_id: string;
  reason: string | null;
  intent_dist: number[] | null;
  brand_state: string | null;
  delivery_weight: number | null;
  raw?: { noticed_first?: string; understood?: string; doubt?: string; stop_chance?: number | null; watch_chance?: number | null; click_chance?: number | null; buy_chance?: number | null } | null;
};

/**
 * Turns reactions into ranked results: stage scores, goal-weighted overall score,
 * 90% range, chance of being #1, confidence label and segment splits.
 * Then hands over to the why + fix phase (or finishes, for API / back-test / capped runs).
 */
/** Stable key for a brand's panel: brand + the buyer definition (+ campaign type, which sets the brand-relationship mix). */
function panelKey(brandId: string, target: Target, campaignType: string | null) {
  const norm = (v: unknown): unknown => (Array.isArray(v) ? [...v].map(String).sort() : v);
  const t = Object.fromEntries(Object.entries(target ?? {}).filter(([k, v]) => k !== "description" && v !== null && v !== undefined && !(Array.isArray(v) && !v.length)).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => [k, norm(v)]));
  return `panel:${brandId}:${campaignType ?? "prospecting"}:${JSON.stringify(t)}`;
}

async function loadReactions(simulationId: string) {
  const db = createAdminClient();
  const reactions: ReactionRow[] = [];
  for (let from = 0; ; from += 1000) {
    const { data } = await db
      .from("sim_reactions")
      .select("option_id, persona_id, stopped, watched, clicked, carted, bought, reason, intent_score, intent_dist, brand_state, delivery_weight, raw")
      .eq("simulation_id", simulationId)
      .range(from, from + 999);
    reactions.push(
      ...((data ?? []) as ReactionRow[]).map((r) => ({
        ...r,
        intent_score: r.intent_score === null ? null : Number(r.intent_score),
        w: r.delivery_weight === null || r.delivery_weight === undefined ? 1 : Number(r.delivery_weight),
        // Scoring v0.3: 0–100 chances from the reply (older runs: null → yes/no counts are used)
        p_stop: r.raw?.stop_chance === null || r.raw?.stop_chance === undefined ? null : Number(r.raw.stop_chance) / 100,
        p_hold: r.raw?.watch_chance === null || r.raw?.watch_chance === undefined ? null : Number(r.raw.watch_chance) / 100,
        p_click: r.raw?.click_chance === null || r.raw?.click_chance === undefined ? null : Number(r.raw.click_chance) / 100,
        // react-0.8: chance to buy / submit IF they tapped (runs before 8 Dec 2026: null)
        p_buy: r.raw?.buy_chance === null || r.raw?.buy_chance === undefined ? null : Number(r.raw.buy_chance) / 100,
      })),
    );
    if (!data || data.length < 1000) break;
  }
  return reactions;
}

export type LiveRow = { option_id: string; n: number; stop: number; hold: number; click: number; buy: number; overall: number };

/** Live leaderboards computed in the last 2 s, per server instance (the run page polls every 2.5 s, maybe from several tabs). */
const liveCache = new Map<string, { at: number; rows: LiveRow[] }>();

/**
 * Provisional ranking while a run is going (8 Dec 2026): same maths as the final ranking (one answer per person,
 * stage scores, goal-weighted overall score) on the reactions collected so far. No re-draws, so no ranges or
 * confidence; the final results replace it when the run ends.
 */
export async function liveLeaderboard(simulationId: string, goal: string): Promise<LiveRow[]> {
  const hit = liveCache.get(simulationId);
  if (hit && Date.now() - hit.at < 2000) return hit.rows;
  const reactions = await loadReactions(simulationId);
  const w = weightsFor(goal);
  const byOption = new Map<string, ReactionRow[]>();
  for (const r of reactions) byOption.set(r.option_id, [...(byOption.get(r.option_id) ?? []), r]);
  const rows: LiveRow[] = [...byOption.entries()].map(([option_id, rs0]) => {
    const rs = collapseByPerson(rs0);
    const { scores } = stageScores(rs, false);
    return { option_id, n: rs.length, ...scores, overall: overallScore(scores, w) };
  });
  rows.sort((a, b) => b.overall - a.overall);
  if (liveCache.size > 200) liveCache.clear();
  liveCache.set(simulationId, { at: Date.now(), rows });
  return rows;
}

/**
 * Auto sample size. When a round finishes: if the top ad wins in fewer than AUTO.winTarget of 400 re-draws,
 * add AUTO.step more matching people (not already in this run), build them if the pool is short, and queue their
 * reactions. Stops at AUTO.max people, near the cost cap, or when no more people can be found.
 * Returns true if it added people (the run keeps going), false if the run should finish now.
 */
async function growAutoSample(sim: any): Promise<boolean> {
  // Auto grows until the winner is clear (AUTO.winTarget). Quick and Deep grow only up to the certainty floor
  // (9 Dec 2026): the winner must win at least MIN_WIN_CHANCE of re-draws, or the run says the ads are level.
  if (sim.was_capped || sim.source === "admin_backtest" || sim.source === "score_api") return false;
  const isAuto = sim.preset === "auto";
  const winTarget = isAuto ? AUTO.winTarget : MIN_WIN_CHANCE;
  const db = createAdminClient();
  const target = (sim.target ?? {}) as Target;
  const b2b = target.customer_type === "b2b";
  const current = Number(sim.agents_per_run);
  const max = b2b ? AUTO.maxB2b : AUTO.max;
  if (current >= max) return false;
  if (Number(sim.cost_inr) >= Number(sim.cost_cap_inr) * AUTO.costShare) return false;

  const reactions = await loadReactions(sim.id);
  const { data: options } = await db.from("simulation_options").select("id").eq("simulation_id", sim.id);
  const groups = (options ?? []).map((o) => collapseByPerson(reactions.filter((r) => r.option_id === o.id)));
  if (groups.length < 2) return false;
  const boots = bootstrapOverall(groups, weightsFor(sim.goal ?? "pick_winner"), 400, false);
  const topWin = Math.max(...boots.map((b) => b.winChance ?? 0));
  if (topWin >= winTarget) return false;

  // More people who match, not already in this run
  const { data: usedRows } = await db.from("sim_audience").select("persona_id").eq("simulation_id", sim.id);
  const used = new Set((usedRows ?? []).map((r) => r.persona_id as string));
  const step = Math.min(b2b ? AUTO.stepB2b : AUTO.step, max - current);
  let fresh = (await matchedPersonas(target)).filter((p) => !used.has(p.id));
  const canGenerate = GENERATION_ON && Number(sim.generated_count) < MAX_GENERATED_PER_RUN && Number(sim.cost_inr) < Number(sim.cost_cap_inr);
  if (fresh.length < step && canGenerate) {
    const count = Math.min(step - fresh.length, GENERATE_BATCH * GENERATE_CALLS_PER_STEP, MAX_GENERATED_PER_RUN - Number(sim.generated_count));
    const { made, costInr } = await buildPersonas(target, count, sim.id);
    await db.from("simulations").update({ generated_count: Number(sim.generated_count) + made }).eq("id", sim.id);
    if (costInr) await db.rpc("add_sim_progress", { sim: sim.id, calls: 0, cost: costInr });
    fresh = (await matchedPersonas(target)).filter((p) => !used.has(p.id));
  }
  const panel = panelKey(sim.brand_id, target, sim.campaign_type);
  // Same sector mix as the first round when the run has a sector
  let add = isSector(target.sector) ? sectorPick(fresh, target, step, panel, target.sector).ids : balancedPick(fresh, target, step, panel);
  // Generation off: when the exact audience is used up and the winner still isn't clear, widen to the general pool
  if (!GENERATION_ON && add.length < step) {
    const extra = await generalFill(target, new Set([...used, ...add]), step - add.length, `${panel}|general:${current}`);
    fresh = [...fresh, ...extra.people];
    add = [...add, ...extra.ids];
  }
  if (!add.length) return false;
  // Claim this growth step (29 Nov 2026): the open page and the background runner can both reach here at once.
  // Only the step that moves agents_per_run from `current` adds people; the other just keeps the run going.
  const { data: claimed } = await db.from("simulations").update({ agents_per_run: current + add.length }).eq("id", sim.id).eq("agents_per_run", current).select("id");
  if (!claimed?.length) return true;
  // Nature cards for the new card-group people (up to 96 now; anyone left reads with their full profile)
  if (HYBRID_ON) {
    const noNature = fresh.filter((p) => add.includes(p.id) && !isAnchor(sim.id, p.id) && !hasNature(p.profile as Record<string, unknown> | null)).map((p) => p.id);
    if (noNature.length) {
      const { data: full } = await db.from("personas").select("*").in("id", noNature.slice(0, 96));
      const { costInr } = await buildNatureCards((full ?? []) as (PersonaForPrompt & { id: string })[], 12).catch(() => ({ costInr: 0 }));
      if (costInr) await db.rpc("add_sim_progress", { sim: sim.id, calls: 0, cost: costInr });
    }
  }
  const states = assignBrandStates(add, sim.audience_mix as Mix, `${panel}:auto:${current}`);
  await db.from("sim_audience").insert(states.map((st) => ({ simulation_id: sim.id, ...st })));
  const jobs = [];
  for (let run = 1; run <= sim.repeat_runs; run++)
    for (const o of options ?? []) for (const b of jobBatches(sim.id, add)) jobs.push({ simulation_id: sim.id, option_id: o.id, run_no: run, persona_ids: b });
  for (let i = 0; i < jobs.length; i += 500) {
    const { error } = await db.from("sim_jobs").insert(jobs.slice(i, i + 500));
    if (error) throw error;
  }
  const { data: freshSim } = await db.from("simulations").select("total_calls").eq("id", sim.id).single();
  await db
    .from("simulations")
    .update({
      total_calls: Number(freshSim?.total_calls ?? sim.total_calls) + jobs.length,
      error: isAuto
        ? `Auto: the top ad won ${Math.round(topWin * 100)}% of re-draws with ${current} people, so ${add.length} more were added.`
        : `The top ad won only ${Math.round(topWin * 100)}% of re-draws with ${current} people, so ${add.length} more were added to reach at least ${Math.round(MIN_WIN_CHANCE * 100)}%.`,
    })
    .eq("id", sim.id);
  return true;
}

/**
 * "First impression": what viewers say caught their eye first, grouped into simple buckets.
 * This is the model's guess per persona, NOT eye-tracking (an attention model is the next step).
 */
const FIRST_BUCKETS: [string, RegExp][] = [
  ["nothing", /\b(nothing|didn'?t notice|scrolled|skipped|ignored)\b/],
  ["price / offer", /(₹|\brs\.?\s?\d|\brupees?\b|\bprices?\b|\boff\b|\bdiscount|\boffers?\b|\bsale\b|\bfree\b|\bdeals?\b|%)/],
  ["face / person", /\b(face|woman|man|girl|boy|guy|lady|person|people|model|creator|influencer|founder|smile|eyes|kid|child|mom|mother|women|men|kids|children)\b/],
  ["text / headline", /\b(text|headline|words|caption|title|quote|written|letters|line)\b/],
  ["logo / brand", /\b(logo|brand name|brand)\b/],
  ["product", /\b(product|bottle|pack|packet|box|shoe|dress|phone|jar|tube|bag|watch|serum|cream|food|dish|device|kit)s?\b/],
  ["colour / visual", /\b(colou?r|bright|background|red|yellow|green|blue|pink|visual|design|animation|motion|graphic)\b/],
];
function bucketOf(text: string) {
  const t = text.toLowerCase();
  for (const [k, re] of FIRST_BUCKETS) if (re.test(t)) return k;
  return "other";
}
function firstImpression(rs: ReactionRow[]) {
  const said = rs.map((r) => String(r.raw?.noticed_first ?? "").trim()).filter(Boolean);
  if (!said.length) return null;
  const counts: Record<string, number> = {};
  for (const x of said) counts[bucketOf(x)] = (counts[bucketOf(x)] ?? 0) + 1;
  const buckets = Object.entries(counts)
    .map(([key, n]) => ({ key, share: n / said.length }))
    .sort((a, b) => b.share - a.share);
  const top = buckets.find((b) => b.key !== "nothing" && b.key !== "other")?.key;
  const examples = [...new Set(said.filter((x) => bucketOf(x) === top))].slice(0, 3);
  return { n: said.length, buckets, examples };
}
function understoodRate(rs: ReactionRow[]) {
  const xs = rs.map((r) => String(r.raw?.understood ?? "")).filter((u) => u === "yes" || u === "partly" || u === "no");
  if (!xs.length) return null;
  return xs.reduce((s, u) => s + (u === "yes" ? 1 : u === "partly" ? 0.5 : 0), 0) / xs.length;
}

export async function aggregateSimulation(simulationId: string, alreadyClaimed = false) {
  const db = createAdminClient();
  if (!alreadyClaimed) {
    // Lock: only the caller that moves the run from running to aggregating ranks it (results are deleted and
    // re-inserted below, so two at once would duplicate them)
    const { data: won } = await db.from("simulations").update({ status: "aggregating" }).eq("id", simulationId).eq("status", "running").select("id");
    if (!won?.length) return;
  }
  const { data: sim } = await db.from("simulations").select("goal, source, was_capped, context").eq("id", simulationId).single();
  const weights = weightsFor(sim?.goal ?? "pick_winner");

  const reactions = await loadReactions(simulationId);

  // Only this run's people, in chunks: the unfiltered read returned just the first 1,000 of the whole pool,
  // so most people were missing from the segment splits (8 Dec 2026)
  const runPersonaIds = [...new Set(reactions.map((r) => r.persona_id))];
  const personaChunks = await Promise.all(
    Array.from({ length: Math.ceil(runPersonaIds.length / 300) }, (_, i) =>
      db.from("personas").select("id, tier, gender, price_sensitivity").in("id", runPersonaIds.slice(i * 300, (i + 1) * 300)),
    ),
  );
  const personas = personaChunks.flatMap((c) => c.data ?? []);
  const { data: options } = await db.from("simulation_options").select("id").eq("simulation_id", simulationId);
  const personaById = new Map(personas.map((p) => [p.id, p]));
  const rate = (xs: boolean[]) => (xs.length ? xs.filter(Boolean).length / xs.length : 0);

  const opts = options ?? [];
  // One reaction per person per ad: Deep asks each person twice, averaged here (people, not answers, are re-sampled)
  const groups = opts.map((o) => collapseByPerson(reactions.filter((r) => r.option_id === o.id)));
  // Main score: the target audience with everyone counted equally (how survey panels and Aaru-style simulations report).
  // The Meta-delivery-weighted score is kept only as an experimental number until real delivery data calibrates it (V0).
  const boots = bootstrapOverall(groups, weights, 400, false);
  const signal = groups.some((rs) => rs.filter((r) => r.stopped).length >= MIN_STOPS);

  const rows = opts.map((o, i) => {
    const rs = groups[i];
    const { scores, buySource } = stageScores(rs, false);
    const score = overallScore(scores, weights);
    const delivered = stageScores(rs, true).scores;
    const byState = Object.fromEntries(
      (["cold", "warm", "past_buyer"] as const)
        .map((k) => [k, rs.filter((r) => r.brand_state === k)] as const)
        .filter(([, xs]) => xs.length)
        .map(([k, xs]) => [k, { n: xs.length, click_rate: rate(xs.map((r) => r.clicked)) }]),
    );

    // 90% range on raw click rate (kept for the ledger and back-tests)
    const clicks = rs.map((r) => r.clicked);
    let seed = 7;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
    const cb: number[] = [];
    for (let b = 0; b < 400 && clicks.length; b++) {
      let c = 0;
      for (let k = 0; k < clicks.length; k++) if (clicks[Math.floor(rnd() * clicks.length)]) c++;
      cb.push(c / clicks.length);
    }
    cb.sort((a, b) => a - b);

    const segment = (key: "tier" | "gender" | "price_sensitivity") => {
      const g: Record<string, boolean[]> = {};
      for (const r of rs) {
        const v = (personaById.get(r.persona_id)?.[key] as string) ?? "unknown";
        (g[v] ??= []).push(r.clicked);
      }
      return Object.fromEntries(Object.entries(g).map(([k, v]) => [k, { n: v.length, click_rate: rate(v) }]));
    };
    const pick = (filter: (r: ReactionRow) => boolean, n: number) =>
      rs.filter(filter).map((r) => r.reason).filter((x): x is string => Boolean(x)).slice(0, n);

    return {
      simulation_id: simulationId,
      option_id: o.id,
      n: rs.length,
      stop_rate: rate(rs.map((r) => r.stopped)),
      watch_rate: rate(rs.map((r) => r.watched)),
      click_rate: rate(clicks),
      cart_rate: rate(rs.map((r) => r.carted)),
      buy_rate: rate(rs.map((r) => r.bought)),
      click_low: cb.length ? cb[Math.floor(0.05 * cb.length)] : 0,
      click_high: cb.length ? cb[Math.min(cb.length - 1, Math.floor(0.95 * cb.length))] : 0,
      hold_rate: scores.hold / 100,
      click_given_hold: scores.click / 100,
      stage_scores: scores,
      delivered_score: overallScore(delivered, weights),
      delivered_stage_scores: delivered,
      by_brand_state: byState,
      buy_source: buySource,
      intent_dist: meanDist(rs.filter((r) => r.watched && r.intent_dist).map((r) => r.intent_dist as number[])),
      score,
      score_low: boots[i].low,
      score_high: boots[i].high,
      stage_ranges: boots[i].stages,
      // Without enough reaction, "chance of being #1" is noise: don't claim it
      win_chance: signal ? boots[i].winChance : null,
      confidence: signal ? confidenceLabel(boots[i].low, boots[i].high, boots[i].winChance) : "low",
      top_reasons: [
        ...pick((r) => r.clicked, 3).map((t) => ({ kind: "for", text: t })),
        ...pick((r) => !r.stopped, 2).map((t) => ({ kind: "against", text: t })),
      ],
      segments: { tier: segment("tier"), gender: segment("gender"), price_sensitivity: segment("price_sensitivity") },
      first_impression: firstImpression(rs),
      understood_rate: understoodRate(rs),
      diagnosis_status: "pending",
    };
  });

  // Hybrid drift check (9 Dec 2026): for each ad, card-group vs anchor-group (real image) stage scores.
  // A big gap means the ad card misses something people see in the image. Team-only; saved on the run.
  const cardDrift = cardDriftCheck(opts.map((o) => o.id), groups, weights);
  if (cardDrift) {
    const context = { ...((sim?.context as Record<string, unknown>) ?? {}), card_drift: cardDrift };
    await db.from("simulations").update({ context }).eq("id", simulationId);
  }

  // Skip the why + fix notes for API and back-test runs (cost and speed). B12: capped runs still get them
  // (one small call per ad, about ₹0.5 🔴), so a brand never gets a ranking without the reasons.
  const skipDiagnosis = sim?.source === "score_api" || sim?.source === "admin_backtest";
  rows.sort((a, b) => b.score - a.score);
  const ranked = rows.map((r, i) => ({ ...r, rank: i + 1, diagnosis_status: skipDiagnosis ? "skipped" : "pending" }));
  await db.from("sim_results").delete().eq("simulation_id", simulationId);
  if (ranked.length) {
    const { error: insErr } = await db.from("sim_results").insert(ranked);
    // Before migration 0017 the two new columns don't exist: save without them rather than lose the run
    // Before migration 0028 stage_ranges doesn't exist: save without it (stage winners then show as leaders only)
    if (insErr) {
      const { error: e2 } = await db.from("sim_results").insert(ranked.map(({ stage_ranges, ...r }) => (void stage_ranges, r)));
      if (e2) await db.from("sim_results").insert(ranked.map(({ first_impression, understood_rate, stage_ranges, ...r }) => (void first_impression, void understood_rate, void stage_ranges, r)));
    }
  }

  if (skipDiagnosis) await finishSimulation(simulationId);
  else await db.from("simulations").update({ status: "diagnosing" }).eq("id", simulationId);
}

type StageTriple = { stop: number; hold: number; click: number };
export type CardDrift = {
  tolerance: number;
  anchor_n: number;
  card_n: number;
  same_top: boolean | null;
  per_ad: { option_id: string; anchor_n: number; card_n: number; card: StageTriple; anchor: StageTriple; gap: number; flagged: boolean }[];
};

/**
 * Card group vs anchor group, per ad. Flags an ad when a stage differs by more than DRIFT_TOLERANCE (relative)
 * and the anchor group has at least 30 people on it (fewer is too noisy to judge). Also checks whether both groups
 * pick the same top ad. Returns null for runs without both groups (hybrid off, or older runs).
 */
function cardDriftCheck(optionIds: string[], groups: ReactionRow[][], weights: ReturnType<typeof weightsFor>): CardDrift | null {
  const modeOf = (r: ReactionRow) => (r.raw as { mode?: string } | null)?.mode;
  const triple = (rs: ReactionRow[]): StageTriple => {
    const { scores } = stageScores(rs, false);
    return { stop: scores.stop, hold: scores.hold, click: scores.click };
  };
  const per_ad = optionIds.map((option_id, i) => {
    const card = groups[i].filter((r) => modeOf(r) === "card");
    const anchor = groups[i].filter((r) => modeOf(r) === "image");
    const c = triple(card), a = triple(anchor);
    const gap = Math.max(...(["stop", "hold", "click"] as const).map((k) => Math.abs(c[k] - a[k]) / Math.max(a[k], 1)));
    return { option_id, anchor_n: anchor.length, card_n: card.length, card: c, anchor: a, gap: Math.round(gap * 100) / 100, flagged: anchor.length >= 30 && gap > DRIFT_TOLERANCE };
  });
  const anchor_n = Math.min(...per_ad.map((x) => x.anchor_n));
  const card_n = Math.min(...per_ad.map((x) => x.card_n));
  if (!per_ad.length || !anchor_n || !card_n) return null;
  const top = (k: "card" | "anchor") => {
    const ranked = optionIds.map((id, i) => ({ id, s: overallScore(stageScores(groups[i].filter((r) => modeOf(r) === (k === "card" ? "card" : "image")), false).scores, weights) }));
    return ranked.sort((x, y) => y.s - x.s)[0]?.id;
  };
  return { tolerance: DRIFT_TOLERANCE, anchor_n, card_n, same_top: optionIds.length > 1 ? top("card") === top("anchor") : null, per_ad };
}

async function finishSimulation(simulationId: string) {
  const db = createAdminClient();
  const { data: sim } = await db.from("simulations").select("was_capped").eq("id", simulationId).single();
  await db
    .from("simulations")
    .update({ status: sim?.was_capped ? "capped" : "done", completed_at: new Date().toISOString() })
    .eq("id", simulationId);
}

type Diagnosis = { verdict: string; won_because: string[]; lost_because: string[]; weakest_stage: StageKey; fix: string };

/** Writes the why + fix note for a few options per call; finishes the run when all are written. */
export async function diagnoseStep(simulationId: string) {
  const db = createAdminClient();
  const staleBefore = new Date(Date.now() - 120_000).toISOString();
  const { data: candidates } = await db
    .from("sim_results")
    .select("id")
    .eq("simulation_id", simulationId)
    .or(`diagnosis_status.eq.pending,and(diagnosis_status.eq.working,diagnosis_claimed_at.lt."${staleBefore}")`)
    .order("rank")
    .limit(STEP_CONCURRENCY);
  const ids = (candidates ?? []).map((c) => c.id);

  if (ids.length) {
    const { data: claimed } = await db
      .from("sim_results")
      .update({ diagnosis_status: "working", diagnosis_claimed_at: new Date().toISOString() })
      .in("id", ids)
      .or(`diagnosis_status.eq.pending,and(diagnosis_status.eq.working,diagnosis_claimed_at.lt."${staleBefore}")`)
      .select("*");
    if (claimed?.length) {
      const { data: all } = await db.from("sim_results").select("stage_scores").eq("simulation_id", simulationId);
      const median = (k: StageKey) => {
        const xs = (all ?? []).map((r) => Number((r.stage_scores as Record<StageKey, number>)?.[k] ?? 0)).sort((a, b) => a - b);
        return xs.length ? xs[Math.floor(xs.length / 2)] : 0;
      };
      const med = { stop: median("stop"), hold: median("hold"), click: median("click"), buy: median("buy") };
      const { data: sim } = await db.from("simulations").select("goal").eq("id", simulationId).single();
      const w = weightsFor(sim?.goal ?? "pick_winner");

      let cost = 0;
      await Promise.all(
        claimed.map(async (row) => {
          try {
            const [{ data: option }, { data: rs }] = await Promise.all([
              db.from("simulation_options").select("*").eq("id", row.option_id).single(),
              db.from("sim_reactions").select("stopped, watched, clicked, reason, intent_text, raw").eq("option_id", row.option_id).limit(400),
            ]);
            const quotes = (f: (r: NonNullable<typeof rs>[number]) => boolean, field: "reason" | "intent_text", n = 6) =>
              (rs ?? []).filter(f).map((r) => r[field]).filter(Boolean).slice(0, n).map((t) => `- "${t}"`).join("\n") || "- (none)";
            const rawOf = (r: NonNullable<typeof rs>[number]) => (r.raw ?? {}) as { noticed_first?: string; understood?: string; doubt?: string };
            const fi = row.first_impression as { buckets?: { key: string; share: number }[] } | null;
            const firstLine = fi?.buckets?.length ? fi.buckets.slice(0, 4).map((b) => `${b.key} ${Math.round(b.share * 100)}%`).join(", ") : "not recorded";
            const doubts = (rs ?? []).map((r) => rawOf(r).doubt).filter(Boolean).slice(0, 6).map((t) => `- "${t}"`).join("\n") || "- (none)";
            const s = row.stage_scores as Record<StageKey, number>;
            const stages = (["stop", "hold", "click", "buy"] as StageKey[])
              .filter((k) => w[k] > 0)
              .map((k) => `${k}: ${Math.round(s[k])} (test median ${Math.round(med[k])})`)
              .join("; ");
            const content = `THE AD (ranked #${row.rank} of ${all?.length ?? "?"})
${optionBlock(option as OptionForPrompt)}

STAGE SCORES: ${stages}
FIRST IMPRESSION (what viewers say they noticed first): ${firstLine}
UNDERSTOOD what is sold + the offer (of those who stopped): ${row.understood_rate === null || row.understood_rate === undefined ? "not recorded" : `${Math.round(Number(row.understood_rate) * 100)}%`}

Scrolled past (did not stop):
${quotes((r) => !r.stopped, "reason")}
Stopped but did not keep watching:
${quotes((r) => r.stopped && !r.watched, "reason")}
Watched but did not click:
${quotes((r) => r.watched && !r.clicked, "reason")}
Clicked:
${quotes((r) => r.clicked, "reason")}
What watchers said about buying:
${quotes((r) => r.watched, "intent_text", 8)}
Main doubts:
${doubts}`;
            const res = await callClaude({ model: MODELS.diagnosis, system: DIAGNOSIS_SYSTEM, content, maxTokens: 600 });
            cost += res.costInr;
            const d = extractJson<Diagnosis>(res.text);
            await db
              .from("sim_results")
              .update({
                diagnosis: { ...d, model: MODELS.diagnosis, prompt_version: VERSIONS.diagnosisPrompt },
                diagnosis_status: "done",
              })
              .eq("id", row.id);
          } catch {
            await db.from("sim_results").update({ diagnosis_status: "failed" }).eq("id", row.id);
          }
        }),
      );
      if (cost) await db.rpc("add_sim_progress", { sim: simulationId, calls: 0, cost });
    }
  }

  const { count } = await db
    .from("sim_results")
    .select("id", { count: "exact", head: true })
    .eq("simulation_id", simulationId)
    .in("diagnosis_status", ["pending", "working"]);
  if (!count) await finishSimulation(simulationId);
}
