/**
 * Slim input for opinion cards (29 Dec 2026): 32 fields instead of the whole profile.
 * 8 basic facts + nature card + the person's own sector answers + 10 of the 48 parameters
 * (the nature card already sums up the rest). Reads the view persona_opinion_input (migration 0036);
 * until that view is applied, reads the same fields straight from personas, so results are identical.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

export const OPINION_INPUT_VERSION = "opinion-input-0.1";
export const OPINION_INPUT_FIELDS = ["price_band", "payment", "offer_response", "worries", "objections", "pre_purchase_questions", "influencers", "brands_liked", "ad_tone", "ad_language_script"] as const;
const BASE = ["age", "gender", "occupation", "city", "tier", "income", "languages", "price_sensitivity"] as const;
const SECTOR_KEYS: Record<number, string> = { 0: "general", 1: "fashion", 2: "beauty_personal_care", 3: "fmcg_grocery", 4: "food_beverage", 5: "electronics", 6: "home_kitchen", 7: "health_fitness", 8: "education", 9: "finance", 10: "travel", 11: "auto", 12: "real_estate" };

export type OpinionInput = {
  id: string; code: string; primary_sector: string | null;
  age: number | null; gender: string | null; occupation: string | null; city: string | null; tier: string | null;
  income: string | null; languages: string | null; price_sensitivity: string | null;
  nature: Record<string, string> | null; sector_answers: Record<string, string> | null; property: Record<string, unknown> | null;
} & Partial<Record<(typeof OPINION_INPUT_FIELDS)[number], string | null>>;

const VIEW_COLS = ["id", "code", "primary_sector", ...BASE, "nature", "sector_answers", "property", ...OPINION_INPUT_FIELDS].join(",");

/** Slim inputs for these people: the view if it exists, else the same fields from personas. */
export async function fetchOpinionInputs(db: SupabaseClient, ids: string[]): Promise<OpinionInput[]> {
  const v = await db.from("persona_opinion_input").select(VIEW_COLS).in("id", ids);
  if (!v.error) return (v.data ?? []) as unknown as OpinionInput[];
  const cols = ["id", "code", "primary_sector_id", "industry_pool", "industry_profile", ...BASE, "nature:profile->nature", ...OPINION_INPUT_FIELDS.map((k) => `${k}:profile->>${k}`), "profile"].join(",");
  const { data, error } = await db.from("personas").select(cols).in("id", ids);
  if (error) throw error;
  return ((data ?? []) as unknown as Record<string, any>[]).map((r) => {
    const sector = r.primary_sector_id == null ? null : SECTOR_KEYS[r.primary_sector_id] ?? null;
    const out: Record<string, unknown> = { ...r, primary_sector: sector, sector_answers: sector && sector !== "general" && sector !== "real_estate" ? r.profile?.[`sector_${sector}`] ?? null : null, property: r.industry_pool === "real_estate" ? r.industry_profile : null };
    delete out.profile; delete out.industry_profile; delete out.primary_sector_id; delete out.industry_pool;
    return out as OpinionInput;
  });
}

const list = (o: Record<string, unknown> | null | undefined) => (o ? Object.entries(o).filter(([k, v]) => k !== "v" && v != null && v !== "").map(([k, v]) => `${k.replace(/_/g, " ")}: ${Array.isArray(v) ? v.join(", ") : String(v)}`).join("; ") : "");

/** One person as the opinion builder reads them. */
export function opinionInputLine(p: OpinionInput) {
  const lines = [`${p.code}: ${p.age ?? "?"}${p.gender ?? ""}, ${p.occupation ?? ""}, ${p.city ?? ""} (${p.tier ?? ""}); income/month ${p.income ?? ""}; languages ${p.languages ?? ""}; price sensitivity ${p.price_sensitivity ?? ""}`];
  if (p.nature) lines.push(`nature: ${list(p.nature)}`);
  if (p.sector_answers) lines.push(`${(p.primary_sector ?? "").replace(/_/g, " ")}: ${list(p.sector_answers)}`);
  if (p.property) lines.push(`property: ${list(p.property)}`);
  const f = OPINION_INPUT_FIELDS.filter((k) => p[k]).map((k) => `${k.replace(/_/g, " ")}: ${p[k]}`);
  if (f.length) lines.push(f.join("; "));
  return lines.join("\n  ");
}
