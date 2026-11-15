import "server-only";
import { randomBytes } from "crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { GENERATE_BATCH, MODELS, VERSIONS } from "@/lib/config";
import { callClaudeStructured } from "@/lib/engine/claude";
import { questionSetSpec } from "@/lib/engine/prompts";
import { embedTexts, embeddingsEnabled } from "@/lib/engine/embed";
import { describeTarget, type Target } from "@/lib/engine/audience";
import { META_INTERESTS, PERSONA_GROUPS, PROFILE_KEYS, QUESTION_SET_VERSION } from "./schema";
import { CHANNEL, SKELETON_VERSION, buildCells, rngFrom, sampleSkeleton, segmentKey, type Skeleton } from "./skeleton";
import { matchesTarget, type AudiencePersona } from "@/lib/engine/audience";

const SPEC = questionSetSpec(PERSONA_GROUPS);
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
        },
        required: ["ref", "name", "education", "phone", "media_habits", "shopping", "price_sensitivity", "trusts", "turn_offs", "seasonal", "summary", "meta_interests", "profile"],
      },
    },
  },
  required: ["personas"],
} as const;

function facts(s: Skeleton, i: number) {
  const base = `#${i}: ${s.gender === "F" ? "woman" : "man"}, ${s.age}, ${s.city} (${s.state}, ${s.tier}), speaks ${s.languages}, household income ₹${s.income_month_inr.toLocaleString("en-IN")}/month at 2020-21 prices (PRICE "${s.income_class}" class), ${s.occupation}`;
  return s.persona_type === "b2b"
    ? `${base}. Business: ${s.role} at a ${s.company_size} company${s.industry ? ` in ${s.industry}` : " (choose a realistic industry for this city)"}.`
    : `${base}. Choose a realistic life stage (marriage, kids, household) for this age, city and income.`;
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
  if (s.income_month_inr < 30000 && /(luxury|designer label|iphone 1[5-9] pro|weekly shopping spree)/.test(text)) return "spending far above income";
  if (s.age < 22 && /(cmo|vice president|ceo of)/.test(text)) return "role too senior for age";
  return null;
}

/**
 * Builds `count` new people for `target`: sample fixed facts from data (favouring the thinnest cells),
 * let the LLM write the life story, run quality checks, save as provisional members of the shared pool.
 */
export async function buildPersonas(target: Target, count: number, simulationId: string | null) {
  const db = createAdminClient();
  const type = target.customer_type === "b2b" ? "b2b" : "b2c";
  const rnd = rngFrom(`${simulationId ?? "pool"}-${Date.now()}`);

  // Who we already have in this segment (for the gap plan and duplicate checks)
  const { data: existing } = await db
    .from("personas")
    .select("id, code, gender, age, tier, summary, languages, income, income_month_inr, meta_interests, profile, persona_type, pool_status")
    .eq("set_version", VERSIONS.personaSet)
    .eq("persona_type", type)
    .in("pool_status", ["provisional", "active"])
    .limit(2000);
  // Fill the cells where this target's pool is furthest below the real data mix
  const inTarget = ((existing ?? []) as unknown as AudiencePersona[]).filter((p) => matchesTarget(p, { ...target, customer_type: type }));
  const plan = buildCells({ ...target, customer_type: type }, inTarget, count);
  const skeletons: Skeleton[] = Array.from({ length: count }, (_, i) => sampleSkeleton({ ...target, customer_type: type }, rnd, plan[i]));

  let cost = 0;
  const built: { s: Skeleton; p: Record<string, unknown> }[] = [];
  const rejected: string[] = [];
  const calls = Math.ceil(count / GENERATE_BATCH);
  await Promise.all(
    Array.from({ length: calls }, async (_, c) => {
      const batch = skeletons.slice(c * GENERATE_BATCH, (c + 1) * GENERATE_BATCH);
      try {
        const res = await callClaudeStructured<{ personas: Record<string, unknown>[] }>({
          model: MODELS.reactions,
          system: BUILD_SYSTEM,
          content: `AUDIENCE: ${describeTarget(target)}${target.description ? `\nThe brand describes its customer as: "${target.description.slice(0, 400)}"` : ""}

FIXED FACTS (one persona per block, keep "ref" = the block number)
${batch.map((s, i) => facts(s, i + 1)).join("\n")}

QUESTION SET (fill every key in "profile")
${SPEC}${type === "b2b" ? `\nBusiness keys to add in "profile": ${B2B_KEYS.join(", ")}` : ""}`,
          schema: SCHEMA as unknown as Parameters<typeof callClaudeStructured>[0]["schema"],
          maxTokens: 2600 * batch.length,
        });
        cost += res.costInr;
        for (const p of res.data.personas ?? []) {
          const s = batch[Number(p.ref) - 1];
          if (!s) continue;
          const why = inconsistent(s, p);
          if (why) rejected.push(why);
          else built.push({ s, p });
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

  const rows = keep.map(({ s, p }) => {
    const t = (k: string) => (p[k] === undefined || p[k] === null ? null : String(p[k]).slice(0, 400));
    const prof = (p.profile ?? {}) as Record<string, unknown>;
    const keys: readonly string[] = type === "b2b" ? [...PROFILE_KEYS, ...B2B_KEYS] : PROFILE_KEYS;
    const profile = Object.fromEntries(keys.map((k) => [k, prof[k] === undefined || prof[k] === null ? null : String(prof[k]).slice(0, 200)]));
    if (type === "b2b") Object.assign(profile, { role: s.role, company_size: s.company_size, revenue_band: s.company_size, industry: s.industry ?? profile.industry });
    return {
      code: `TG-${randomBytes(4).toString("hex").toUpperCase()}`,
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
      income: `₹${Math.round(s.income_month_inr / 1000)}K`,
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
      meta_interests: withTargetInterest((Array.isArray(p.meta_interests) ? p.meta_interests : []).map(String).filter((x) => (META_INTERESTS as readonly string[]).includes(x)).slice(0, 4), target),
      profile,
      question_set_version: QUESTION_SET_VERSION,
      enriched_at: new Date().toISOString(),
      generated_for: { target, prompt_version: VERSIONS.generatePrompt, model: MODELS.reactions, skeleton_version: SKELETON_VERSION, channel: CHANNEL },
      created_by_simulation: simulationId,
      origin: "generated",
      pool_status: "provisional",
      persona_type: type,
      segment_key: segmentKey({ persona_type: type, gender: s.gender, age: s.age, tier: s.tier }),
      skeleton: s,
    };
  });
  let made = 0;
  if (rows.length) {
    const { error } = await db.from("personas").insert(rows);
    if (!error) made = rows.length;
  }
  return { made, costInr: cost, rejected: rejected.length };
}
