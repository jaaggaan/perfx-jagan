import "server-only";
import { randomBytes } from "crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { GENERATE_BATCH, MODELS, VERSIONS } from "@/lib/config";
import { callClaude, extractJson } from "@/lib/engine/claude";
import { ENRICH_SYSTEM, GENERATE_SYSTEM, personaLine, questionSetSpec, type PersonaForPrompt } from "@/lib/engine/prompts";
import { META_INTERESTS, PERSONA_GROUPS, PROFILE_KEYS, QUESTION_SET_VERSION, parseIncomeMonth } from "./schema";
import { describeTarget, type Target } from "@/lib/engine/audience";

const SPEC = questionSetSpec(PERSONA_GROUPS);

function cleanProfile(raw: unknown) {
  const p = (raw ?? {}) as Record<string, unknown>;
  return Object.fromEntries(PROFILE_KEYS.map((k) => [k, p[k] === undefined || p[k] === null ? null : String(p[k]).slice(0, 200)]));
}
function cleanInterests(raw: unknown) {
  return (Array.isArray(raw) ? raw : []).map(String).filter((x) => (META_INTERESTS as readonly string[]).includes(x)).slice(0, 4);
}

/** Fills the question-set profile for up to `limit` personas in the active set that don't have one yet. */
export async function enrichNext(limit = 10) {
  const db = createAdminClient();
  const { data: todo } = await db
    .from("personas")
    .select("*")
    .eq("set_version", VERSIONS.personaSet)
    .is("enriched_at", null)
    .order("code")
    .limit(limit);
  let cost = 0;
  let done = 0;
  await Promise.all(
    (todo ?? []).map(async (p) => {
      try {
        const res = await callClaude({
          model: MODELS.reactions,
          system: ENRICH_SYSTEM,
          content: `QUESTION SET\n${SPEC}\n\nTHE PERSONA\n${personaLine(p as PersonaForPrompt)}\n\nReturn the JSON now.`,
          maxTokens: 2200,
        });
        cost += res.costInr;
        const out = extractJson<{ profile: unknown; meta_interests: unknown; income_month_inr: unknown }>(res.text);
        await db
          .from("personas")
          .update({
            profile: cleanProfile(out.profile),
            meta_interests: cleanInterests(out.meta_interests),
            income_month_inr: Number(out.income_month_inr) || parseIncomeMonth(p.income),
            question_set_version: QUESTION_SET_VERSION,
            enriched_at: new Date().toISOString(),
          })
          .eq("id", p.id);
        done++;
      } catch {
        // left for the next call
      }
    }),
  );
  const { count: remaining } = await db
    .from("personas")
    .select("id", { count: "exact", head: true })
    .eq("set_version", VERSIONS.personaSet)
    .is("enriched_at", null);
  return { done, remaining: remaining ?? 0, costInr: cost };
}

/** Generates `count` new test personas (complete, with profile) that fit a target segment. */
export async function generatePersonas(target: Target, count: number, simulationId: string | null) {
  const db = createAdminClient();
  const segment = describeTarget(target);
  let cost = 0;
  let made = 0;

  const calls = Math.ceil(count / GENERATE_BATCH);
  await Promise.all(
    Array.from({ length: calls }, async (_, i) => {
      const n = Math.min(GENERATE_BATCH, count - i * GENERATE_BATCH);
      try {
        const res = await callClaude({
          model: MODELS.reactions,
          system: GENERATE_SYSTEM,
          content: `AUDIENCE SEGMENT: ${segment}\n(age range, gender, city tier, interests and languages must fit; vary everything else)\nVariety seed: ${simulationId ?? "admin"}-${i}-${Date.now()}\n\nQUESTION SET\n${SPEC}\n\nCreate ${n} personas. Return the JSON now.`,
          maxTokens: 2600 * n,
        });
        cost += res.costInr;
        const out = extractJson<{ personas: Record<string, unknown>[] }>(res.text);
        const rows = (out.personas ?? []).slice(0, n).map((p) => {
          const str = (k: string) => (p[k] === undefined || p[k] === null ? null : String(p[k]).slice(0, 400));
          return {
            code: `TG-${randomBytes(4).toString("hex").toUpperCase()}`, // generated; random so parallel runs never clash
            set_version: VERSIONS.personaSet,
            is_test: true,
            name: str("name"),
            age: Number(p.age) || null,
            gender: str("gender"),
            city: str("city"),
            state: str("state"),
            tier: str("tier"),
            languages: str("languages"),
            occupation: str("occupation"),
            income: str("income"),
            education: str("education"),
            phone: str("phone"),
            media_habits: str("media_habits"),
            shopping: str("shopping"),
            price_sensitivity: str("price_sensitivity"),
            trusts: str("trusts"),
            turn_offs: str("turn_offs"),
            seasonal: str("seasonal"),
            summary: str("summary"),
            income_month_inr: Number(p.income_month_inr) || parseIncomeMonth(str("income")),
            meta_interests: cleanInterests(p.meta_interests),
            profile: cleanProfile(p.profile),
            question_set_version: QUESTION_SET_VERSION,
            enriched_at: new Date().toISOString(),
            generated_for: { target, prompt_version: VERSIONS.generatePrompt, model: MODELS.reactions },
            created_by_simulation: simulationId,
          };
        });
        if (rows.length) {
          const { error } = await db.from("personas").insert(rows);
          if (!error) made += rows.length;
        }
      } catch {
        // fewer personas this round; the caller retries
      }
    }),
  );
  return { made, costInr: cost };
}
