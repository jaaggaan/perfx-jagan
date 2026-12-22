import { BASE_KEYS, PERSONA_FIELDS, RE_PROFILE_KEYS } from "./schema";

/** Extra columns added after "source" (new in Nov 2026); the first 70 match the master sheet exactly. */
const EXTRA = ["persona_type", "origin", "pool_status", "segment_key", "role", "company_size", "revenue_band", "buying_process", "measured_on", "agency_attitude", "channels_used", "added_at", "built_for", "data_version"] as const;

/** One header for the CSV export and the Google Sheet. */
export const SHEET_HEADER = ["code", ...BASE_KEYS, "income_month_inr", "meta_interests", ...PERSONA_FIELDS.map((f) => f.key), "source", ...EXTRA];

/**
 * Egress (23 Dec 2026): the admin personas tab and the CSV need these columns only. `select("*")` also pulled
 * skeleton, industry_profile, sector lists and the whole generated_for object (~2.7 KB, of which only channel and
 * skeleton_version are read). generated_for comes back as two short aliases and is rebuilt by expandAdminRow.
 */
export const ADMIN_PERSONA_COLS = "id, code, name, age, gender, city, state, tier, languages, occupation, income, education, phone, media_habits, shopping, price_sensitivity, trusts, turn_offs, seasonal, summary, income_month_inr, meta_interests, profile, persona_type, origin, pool_status, segment_key, enriched_at, gen_channel:generated_for->>channel, gen_skill:generated_for->>skeleton_version";

/** Rebuilds generated_for from the two aliases: null when the person was hand-written, else the channel and skeleton version. */
export function expandAdminRow<T extends Record<string, unknown>>(r: T): Record<string, unknown> {
  const { gen_channel, gen_skill, ...rest } = r as Record<string, unknown>;
  const generated = gen_channel || gen_skill ? { channel: gen_channel ?? null, skeleton_version: gen_skill ?? null } : null;
  return { ...rest, generated_for: generated };
}

const cell = (v: unknown) => (v === null || v === undefined ? "" : Array.isArray(v) ? v.join("; ") : String(v));

/** One persona as a sheet row, same columns and order for hand-filled and generated people. */
export function sheetRow(r: Record<string, unknown>): string[] {
  const prof = (r.profile ?? {}) as Record<string, unknown>;
  return [
    r.code,
    ...BASE_KEYS.map((k) => r[k]),
    r.income_month_inr,
    r.meta_interests,
    ...PERSONA_FIELDS.map((f) => prof[f.key]),
    r.generated_for ? "generated" : "hand-filled",
    r.persona_type,
    r.origin,
    r.pool_status,
    r.segment_key,
    prof.role,
    prof.company_size,
    prof.revenue_band,
    prof.buying_process,
    prof.measured_on,
    prof.agency_attitude,
    prof.channels_used,
    r.enriched_at,
    (r.generated_for as { channel?: string } | null)?.channel ?? "",
    (r.generated_for as { skeleton_version?: string } | null)?.skeleton_version ?? "",
  ].map(cell);
}

/** Real-estate pool: same columns as the general pool, then the fixed real-estate facts and the RE answers. */
const RE_FACT_KEYS = ["segment", "intent", "consideration_set", "home_base", "origin_state", "nri_country", "purpose", "property_type", "configuration", "budget_band", "budget_inr_lakh", "stage_pref", "funding", "buying_horizon", "funnel_stage"] as const;
/** Business-buyer columns stay out of the real-estate tab (all RE people are consumers). */
const B2B_ONLY = new Set(["role", "company_size", "revenue_band", "buying_process", "measured_on", "agency_attitude", "channels_used"]);
const RE_KEEP = SHEET_HEADER.map((h, i) => (B2B_ONLY.has(h) ? -1 : i)).filter((i) => i >= 0);
export const RE_SHEET_HEADER = [...RE_KEEP.map((i) => SHEET_HEADER[i]), ...RE_FACT_KEYS.map((k) => `re_${k}`), ...RE_PROFILE_KEYS];

export function reSheetRow(r: Record<string, unknown>): string[] {
  const ip = (r.industry_profile ?? {}) as Record<string, unknown>;
  const base = sheetRow(r);
  return [...RE_KEEP.map((i) => base[i]), ...[...RE_FACT_KEYS, ...RE_PROFILE_KEYS].map((k) => cell(ip[k]))];
}
