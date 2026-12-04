import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { VERSIONS } from "@/lib/config";
import { appendRows, ensureTab, getRow1, setRow1, sheetsConfigured } from "@/lib/google-sheets";
import { RE_SHEET_HEADER, SHEET_HEADER, reSheetRow, sheetRow } from "./sheet-row";

const SHEET_ID = process.env.PERSONA_SHEET_ID ?? "1E3RCZV-6JBfx9u45FJTTN3Ip8DtDppBaz76GoBFTi-8"; // PerfX Master Sheet
const TAB = process.env.PERSONA_SHEET_TAB ?? "Audience Pool"; // data-built people; "Test Personas" = archived first 100
const RE_TAB = process.env.PERSONA_SHEET_RE_TAB ?? "Real Estate Personas"; // industry pool: real estate

/**
 * Copies every persona not yet in the master sheet (built during runs or by the nightly agent) to the
 * "Test Personas" tab, same columns as the hand-filled ones. Runs from the background cron; safe to repeat.
 */
export async function syncPendingPersonas(limit = 200) {
  if (!sheetsConfigured()) return { skipped: "sheet not connected" };
  const db = createAdminClient();
  const { data } = await db.from("personas").select("*").eq("set_version", VERSIONS.personaSet).is("sheet_synced_at", null).in("pool_status", ["provisional", "active"]).order("enriched_at").limit(limit);
  if (!data?.length) return { synced: 0 };
  // General pool → Audience Pool tab; real-estate pool → its own tab with the extra RE columns
  const groups: [string, string[], (r: Record<string, unknown>) => string[], Record<string, unknown>[]][] = [
    [TAB, SHEET_HEADER, sheetRow, data.filter((p) => !p.industry_pool)],
    [RE_TAB, RE_SHEET_HEADER, reSheetRow, data.filter((p) => p.industry_pool)],
  ];
  for (const [tab, wanted, toRow, rows] of groups) {
    if (!rows.length) continue;
    await ensureTab(SHEET_ID, tab);
    const header = await getRow1(SHEET_ID, tab);
    if (!header.length) await setRow1(SHEET_ID, tab, wanted);
    // Only ever extend the header (new columns at the end); never reorder what's there
    else if (header.length < wanted.length && wanted.slice(0, header.length).every((h, i) => h === header[i] || i === 9)) await setRow1(SHEET_ID, tab, [...header, ...wanted.slice(header.length)]);
    await appendRows(SHEET_ID, tab, rows.map(toRow));
  }
  await db.from("personas").update({ sheet_synced_at: new Date().toISOString() }).in("id", data.map((p) => p.id));
  return { synced: data.length };
}
