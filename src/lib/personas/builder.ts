import "server-only";
import { randomBytes } from "crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { GENERATE_BATCH, MODELS, VERSIONS } from "@/lib/config";
import { callClaudeStructured } from "@/lib/engine/claude";
import { questionSetSpec } from "@/lib/engine/prompts";
import { embedTexts, embeddingsEnabled } from "@/lib/engine/embed";
import { describeTarget, type Target } from "@/lib/engine/audience";
import { META_INTERESTS, PERSONA_GROUPS, PROFILE_KEYS, QUESTION_SET_VERSION, RE_GROUPS, RE_PROFILE_KEYS, RE_QUESTION_SET_VERSION } from "./schema";
import { RE_POOL, RE_SKELETON_VERSION } from "./re-skeleton";
import { CHANNEL, SKELETON_VERSION, buildCells, rngFrom, sampleSkeleton, segmentKey, type Skeleton } from "./skeleton";
import { matchesTarget, type AudiencePersona } from "@/lib/engine/audience";
import { SECTORS, SECTOR_QSET_VERSION, SECTOR_QUESTIONS, isSector, relevantSectorsOf, sectorIdsOf, sectorProfileKey, sectorQuestionSpec, type SectorDef, type SectorKey } from "./sectors";

const SPEC = questionSetSpec(PERSONA_GROUPS);
const RE_SPEC = questionSetSpec(RE_GROUPS);
const B2B_KEYS = ["role", "company_size", "revenue_band", "industry", "buying_process", "measured_on", "agency_attitude", "channels_used"] as const;
/** 🔴 Two personas whose summaries are this similar count as duplicates. */
const DUPLICATE_SIMILARITY = 0.93;

const BUILD_SYSTEM = `You write realistic Indian personas for an ad-simulation panel. Each person comes with FIXED FACTS sampled from population data.
Rules:
- Never change a fixed fact (age, gender, city, state, tier, languages, income, occupation, and for business buyers: role, company size, industry when given).
- Write the rest so it is consistent with those facts: a ₹20K/month household does not buy ₹5K dresses weekly; a 19-year-old student is not a CMO.
- Make each person specific and different from the others: habits, apps, worries, what they trust, what turns them off. Avoid stereotypes and "average Indian" answers.
- Realistic Indian names. Never include religion, caste, health conditions, politics or sexuality.
- Business buyers: write them as the decision-maker at work (how they buy services, what they are measured on, how they judge agencies and tools), plus their personal media habits.`;

const RE_SYSTEM = `${BUILD_SYSTEM}
- Real-estate pool: these people are in the market for property (or browsing / helping someone decide). Never change their real-estate facts (segment, places they'd consider, budget, property type, funding, stage, horizon).
- The places they'd consider are a preference, not a rule: write how they would really react to projects elsewhere (most ignore them; investors may look if the numbers are strong; hometown ties pull).
- Give each person their own view of the market and their own temperament. People in the same segment must NOT think alike: some are eager, some sceptical, some just looking.
- Do not invent a probability of buying; describe the person, not an outcome.`;

const str = { type: "string" };
const SCHEMA = {
  type: "object",
  properties: {
    personas: {
      type: "array",
      items: {
        type: "object",
        properties: {
          ref: { type: "integer", description: "the number of the fixed-facts block this persona is for" },
          name: str, education: str, phone: str, media_habits: str, shopping: str,
          price_sensitivity: { type: "string", enum: ["Low", "Medium", "High"] },
          trusts: str, turn_offs: str, seasonal: str, summary: { type: "string", description: "2 sentences" },
          meta_interests: { type: "array", items: { type: "string", enum: [...META_INTERESTS] } },
          profile: { type: "object", properties: Object.fromEntries(PROFILE_KEYS.map((k) => [k, { type: "string" }])), required: [...PROFILE_KEYS], description: "every question-set key (and business keys for business buyers): answer, max 15 words" },
          re_profile: { type: "object", properties: Object.fromEntries(RE_PROFILE_KEYS.map((k) => [k, { type: "string" }])), description: "real-estate pool only: every real-estate key, max 20 words" },
        },
        required: ["ref", "name", "education", "phone", "media_habits", "shopping", "price_sensitivity", "trusts", "turn_offs", "seasonal", "summary", "meta_interests", "profile"],
      },
    },
  },
  required: ["personas"],
} as const;

function facts(s: Skeleton, i: number, notes?: string) {
  const fixed = factsOnly(s, i);
  return notes ? `${fixed}\n  Life notes (keep the spirit, not the name; ignore anything that clashes with the fixed facts): ${notes}` : fixed;
}

function factsOnly(s: Skeleton, i: number) {
  const base = `#${i}: ${s.gender === "F" ? "woman" : "man"}, ${s.age}, ${s.city} (${s.state}, ${s.tier}), speaks ${s.languages}, household income ₹${s.income_month_inr.toLocaleString("en-IN")}/month at 2020-21 prices (PRICE "${s.income_class}" class), ${s.occupation}`;
  if (s.re) {
    const r = s.re;
    const where = s.tier === "Overseas" ? `${s.city}, ${s.state} (NRI)` : `${s.city} (${s.state}, ${s.tier})`;
    return `#${i}: ${s.gender === "F" ? "woman" : "man"}, ${s.age}, lives in ${where}, speaks ${s.languages}, household income ₹${s.income_month_inr.toLocaleString("en-IN")}/month (2024-25 rupees), ${s.occupation}.
  Real estate: ${r.segment} (${r.intent}); ${r.purpose}; would consider ${r.consideration_set.join(", ")} (first = most likely); ${r.home_base}; roots in ${r.origin_state}; ${r.property_type}, ${r.configuration}; budget ~₹${r.budget_inr_lakh} lakh (${r.budget_band}); ${r.funding}; prefers ${r.stage_pref}; horizon ${r.buying_horizon}; now: ${r.funnel_stage}. Choose a realistic life stage for this age, income and purpose.`;
  }
  return s.persona_type === "b2b"
    ? `${base}. Business: ${s.role} at a ${s.company_size} company${s.industry ? ` in ${s.industry}` : " (choose a realistic industry for this city)"}.`
    : `${base}. Choose a realistic life stage (marriage, kids, household) for this age, city and income.`;
}

/** Built for a sector run: carry the sector's main Meta interest. */
function withSectorInterest(sector: SectorKey | null, xs: string[]) {
  if (!sector) return xs;
  const def: SectorDef = SECTORS[sector];
  return xs.some((x) => def.interests.includes(x)) ? xs : [def.interests[0], ...xs].slice(0, 4);
}

function sectorRule(sector: SectorKey) {
  return `- Sector: these people shop for ${SECTORS[sector].label.toLowerCase()} (this is why they are in the panel). Show it naturally and specifically in what they buy online ("categories"), "brands_liked" and "recent_signals" (real products, Indian brands, prices that fit their income). They must not all be keen: some buy often, some rarely, some only in sales.`;
}

/** The build schema with the sector question set added as "sector_profile". */
function withSectorSchema(sector: SectorKey) {
  const keys = SECTOR_QUESTIONS[sector].map((qq) => qq.key);
  const item = SCHEMA.properties.personas.items;
  return {
    ...SCHEMA,
    properties: {
      personas: {
        ...SCHEMA.properties.personas,
        items: {
          ...item,
          properties: { ...item.properties, sector_profile: { type: "object", properties: Object.fromEntries(keys.map((k) => [k, { type: "string" }])), required: keys, description: "every sector key: answer, max 15 words" } },
          required: [...item.required, "sector_profile"],
        },
      },
    },
  };
}

/** The person was built for this target, so they must carry at least one of its interests. */
function withTargetInterest(xs: string[], t: Target) {
  if (!t.interests?.length || xs.some((x) => t.interests!.includes(x))) return xs;
  return [t.interests[0], ...xs].slice(0, 4);
}

function cosine(a: number[], b: number[]) {
  let d = 0, x = 0, y = 0;
  for (let i = 0; i < a.length; i++) {
    d += a[i] * b[i];
    x += a[i] * a[i];
    y += b[i] * b[i];
  }
  return d / (Math.sqrt(x * y) || 1);
}

/** Basic consistency checks on top of the fixed facts. Returns a reason to reject, or null. */
function inconsistent(s: Skeleton, p: Record<string, unknown>) {
  const text = JSON.stringify(p).toLowerCase();
  if (!p.summary || String(p.summary).length < 20) return "no summary";
  // Same completeness as the hand-written 100: every base field and (almost) every question-set answer
  const base = ["name", "education", "phone", "media_habits", "shopping", "price_sensitivity", "trusts", "turn_offs", "seasonal"];
  if (base.some((k) => !p[k] || String(p[k]).trim().length < 2)) return "missing base field";
  const prof = (p.profile ?? {}) as Record<string, unknown>;
  const filled = PROFILE_KEYS.filter((k) => prof[k] && String(prof[k]).trim().length > 1).length;
  if (filled < Math.ceil(PROFILE_KEYS.length * 0.95)) return "question set incomplete";
  if (s.re) {
    const rp = (p.re_profile ?? {}) as Record<string, unknown>;
    const reFilled = RE_PROFILE_KEYS.filter((k) => rp[k] && String(rp[k]).trim().length > 1).length;
    if (reFilled < Math.ceil(RE_PROFILE_KEYS.length * 0.95)) return "real-estate set incomplete";
    if (/\b\d{1,3}\s?% (chance|probability|likely to buy)/.test(text)) return "invented a buy probability";
  }
  if (s.income_month_inr < 30000 && /(luxury|designer label|iphone 1[5-9] pro|weekly shopping spree)/.test(text)) return "spending far above income";
  if (s.age < 22 && /(cmo|vice president|ceo of)/.test(text)) return "role too senior for age";
  return null;
}

/**
 * Builds `count` new people for `target`: sample fixed facts from data (favouring the thinnest cells),
 * let the LLM write the life story, run quality checks, save as provisional members of the shared pool.
 */
/** Optional grounding from an outside dataset: life notes per skeleton, recorded in generated_for. */
export type BuildSource = {
  name: string;
  bucket?: string;
  match: (s: Skeleton) => { id: string; notes: string } | null;
};

export async function buildPersonas(target: Target, count: number, simulationId: string | null, source?: BuildSource) {
  const db = createAdminClient();
  const type = target.customer_type === "b2b" ? "b2b" : "b2c";
  const rnd = rngFrom(`${simulationId ?? "pool"}-${Date.now()}`);

  // Who we already have in this segment (for the gap plan and duplicate checks)
  const isRe = target.industry === RE_POOL;
  // Sector layer, adaptive build: people made for a sector run actively shop in that sector and answer its questions
  const sector = !isRe && type === "b2c" && isSector(target.sector) ? target.sector : null;
  const schema = sector ? withSectorSchema(sector) : SCHEMA;
  let q = db
    .from("personas")
    .select("id, code, gender, age, city, state, tier, summary, languages, income, income_month_inr, meta_interests, profile, persona_type, pool_status, industry_pool")
    .eq("set_version", VERSIONS.personaSet)
    .eq("persona_type", type)
    .in("pool_status", ["provisional", "active"]);
  q = isRe ? q.eq("industry_pool", RE_POOL) : q.is("industry_pool", null);
  const { data: existing } = await q.limit(2000);
  // Fill the cells where this target's pool is furthest below the real data mix
  const inTarget = ((existing ?? []) as unknown as AudiencePersona[]).filter((p) => matchesTarget(p, { ...target, customer_type: type }));
  const plan = buildCells({ ...target, customer_type: type }, inTarget, count);
  const skeletons: Skeleton[] = Array.from({ length: count }, (_, i) => sampleSkeleton({ ...target, customer_type: type }, rnd, plan[i]));
  const grounding = skeletons.map((s) => source?.match(s) ?? null);

  let cost = 0;
  const built: { s: Skeleton; p: Record<string, unknown>; g: { id: string } | null }[] = [];
  const rejected: string[] = [];
  const calls = Math.ceil(count / GENERATE_BATCH);
  await Promise.all(
    Array.from({ length: calls }, async (_, c) => {
      const batch = skeletons.slice(c * GENERATE_BATCH, (c + 1) * GENERATE_BATCH);
      const batchGrounding = grounding.slice(c * GENERATE_BATCH, (c + 1) * GENERATE_BATCH);
      try {
        const res = await callClaudeStructured<{ personas: Record<string, unknown>[] }>({
          model: MODELS.reactions,
          system: isRe ? RE_SYSTEM : sector ? `${BUILD_SYSTEM}\n${sectorRule(sector)}` : BUILD_SYSTEM,
          content: `AUDIENCE: ${describeTarget(target)}${target.description ? `\nThe brand describes its customer as: "${target.description.slice(0, 400)}"` : ""}

FIXED FACTS (one persona per block, keep "ref" = the block number)
${batch.map((s, i) => facts(s, i + 1, batchGrounding[i]?.notes)).join("\n")}

QUESTION SET (fill every key in "profile")
${SPEC}${type === "b2b" ? `\nBusiness keys to add in "profile": ${B2B_KEYS.join(", ")}` : ""}${isRe ? `\n\nREAL-ESTATE QUESTION SET (fill every key in "re_profile")\n${RE_SPEC}` : ""}${sector ? `\n\n${SECTORS[sector].label.toUpperCase()} QUESTION SET (fill every key in "sector_profile")\n${sectorQuestionSpec(sector)}` : ""}`,
          schema: schema as unknown as Parameters<typeof callClaudeStructured>[0]["schema"],
          maxTokens: (isRe ? 3400 : sector ? 3000 : 2600) * batch.length,
        });
        cost += res.costInr;
        for (const p of res.data.personas ?? []) {
          const s = batch[Number(p.ref) - 1];
          if (!s) continue;
          const why = inconsistent(s, p);
          if (why) rejected.push(why);
          else built.push({ s, p, g: batchGrounding[Number(p.ref) - 1] });
        }
      } catch {
        // this batch is skipped; the caller tops up again next step
      }
    }),
  );

  // Duplicate check: against each other and against people we already have
  let keep = built;
  if (embeddingsEnabled() && built.length) {
    try {
      const pool = (existing ?? []).map((e) => String(e.summary ?? "")).filter(Boolean).slice(-300);
      const vecs = await embedTexts([...built.map((b) => String(b.p.summary)), ...pool]);
      const mine = vecs.slice(0, built.length);
      const theirs = vecs.slice(built.length);
      keep = built.filter((_, i) => {
        const dupe = theirs.some((v) => cosine(mine[i], v) > DUPLICATE_SIMILARITY) || mine.slice(0, i).some((v) => cosine(mine[i], v) > DUPLICATE_SIMILARITY);
        if (dupe) rejected.push("duplicate");
        return !dupe;
      });
    } catch {
      // embeddings down: keep the build, the consistency checks still ran
    }
  }

  const rows = keep.map(({ s, p, g }) => {
    const t = (k: string) => (p[k] === undefined || p[k] === null ? null : String(p[k]).slice(0, 400));
    const prof = (p.profile ?? {}) as Record<string, unknown>;
    const keys: readonly string[] = type === "b2b" ? [...PROFILE_KEYS, ...B2B_KEYS] : PROFILE_KEYS;
    const profile = Object.fromEntries(keys.map((k) => [k, prof[k] === undefined || prof[k] === null ? null : String(prof[k]).slice(0, 200)]));
    if (sector) {
      const sp = (p.sector_profile ?? {}) as Record<string, unknown>;
      const answers = Object.fromEntries(SECTOR_QUESTIONS[sector].filter((qq) => sp[qq.key]).map((qq) => [qq.key, String(sp[qq.key]).slice(0, 200)]));
      if (Object.keys(answers).length) Object.assign(profile, { [sectorProfileKey(sector)]: { ...answers, v: SECTOR_QSET_VERSION } });
    }
    if (type === "b2b") Object.assign(profile, { role: s.role, company_size: s.company_size, revenue_band: s.company_size, industry: s.industry ?? profile.industry });
    const rp = (p.re_profile ?? {}) as Record<string, unknown>;
    const industryProfile = s.re ? { ...s.re, ...Object.fromEntries(RE_PROFILE_KEYS.map((k) => [k, rp[k] === undefined || rp[k] === null ? null : String(rp[k]).slice(0, 240)])), question_set_version: RE_QUESTION_SET_VERSION } : null;
    const metaInterests = withSectorInterest(sector, withTargetInterest((Array.isArray(p.meta_interests) ? p.meta_interests : []).map(String).filter((x) => (META_INTERESTS as readonly string[]).includes(x)).slice(0, 4), target));
    return {
      code: `${s.re ? "RE" : "TG"}-${randomBytes(4).toString("hex").toUpperCase()}`,
      industry_pool: s.re ? RE_POOL : null,
      industry_profile: industryProfile,
      set_version: VERSIONS.personaSet,
      is_test: true,
      name: t("name"),
      age: s.age,
      gender: s.gender,
      city: s.city,
      state: s.state,
      tier: s.tier,
      languages: s.languages,
      occupation: s.occupation,
      income: s.re && s.income_month_inr >= 100000 ? `₹${(s.income_month_inr / 100000).toFixed(1).replace(/\.0$/, "")}L` : `₹${Math.round(s.income_month_inr / 1000)}K`,
      income_month_inr: s.income_month_inr,
      education: t("education"),
      phone: t("phone"),
      media_habits: t("media_habits"),
      shopping: t("shopping"),
      price_sensitivity: t("price_sensitivity"),
      trusts: t("trusts"),
      turn_offs: t("turn_offs"),
      seasonal: t("seasonal"),
      summary: t("summary"),
      meta_interests: metaInterests,
      relevant_sectors: relevantSectorsOf({ meta_interests: metaInterests, profile, shopping: t("shopping"), summary: t("summary") }),
      ...sectorIdsOf({ meta_interests: metaInterests, profile, shopping: t("shopping"), summary: t("summary"), industry_pool: s.re ? RE_POOL : null }),
      profile,
      question_set_version: QUESTION_SET_VERSION,
      enriched_at: new Date().toISOString(),
      generated_for: {
        target, prompt_version: VERSIONS.generatePrompt, model: MODELS.reactions, skeleton_version: s.re ? RE_SKELETON_VERSION : SKELETON_VERSION, channel: CHANNEL,
        ...(source ? { source: source.name, source_id: g?.id ?? null, bucket: source.bucket ?? null } : {}),
      },
      created_by_simulation: simulationId,
      origin: "generated",
      pool_status: "provisional",
      persona_type: type,
      segment_key: (s.re ? "re|" : "") + segmentKey({ persona_type: type, gender: s.gender, age: s.age, tier: s.tier }),
      skeleton: s,
    };
  });
  let made = 0;
  let insertError: string | null = null;
  if (rows.length) {
    const { error } = await db.from("personas").insert(rows);
    if (!error) made = rows.length;
    else insertError = error.message;
  }
  return { made, costInr: cost, rejected: rejected.length, insertError };
}
