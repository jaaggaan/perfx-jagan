import { BASE_KEYS, PERSONA_FIELDS } from "./schema";

/** Extra columns added after "source" (new in Nov 2026); the first 70 match the master sheet exactly. */
const EXTRA = ["persona_type", "origin", "pool_status", "segment_key", "role", "company_size", "revenue_band", "buying_process", "measured_on", "agency_attitude", "channels_used", "added_at", "built_for", "data_version"] as const;

/** One header for the CSV export and the Google Sheet. */
export const SHEET_HEADER = ["code", ...BASE_KEYS, "income_month_inr", "meta_interests", ...PERSONA_FIELDS.map((f) => f.key), "source", ...EXTRA];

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
