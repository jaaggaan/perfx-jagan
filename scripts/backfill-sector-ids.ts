/**
 * One-off (after migration 0033): fills sector_ids / primary_sector_id for every person, and copies any opinion
 * bank stored in profile.opinions into persona_opinions rows. Safe to re-run: unchanged people are skipped.
 *
 *   set -a; source .env.local; set +a
 *   npx tsx --conditions=react-server scripts/backfill-sector-ids.ts
 */
import { createClient } from "@supabase/supabase-js";
import { sectorIdsOf } from "../src/lib/personas/sectors";
import { hasOpinions, saveOpinionRows, type OpinionBank } from "../src/lib/personas/opinions";

const PAGE = 200;
const PARALLEL = 8; // gentle on the database: live runs share it
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });

type Row = { id: string; meta_interests: string[] | null; profile: Record<string, unknown> | null; shopping: string | null; summary: string | null; industry_pool: string | null; sector_ids: number[] | null; primary_sector_id: number | null };

async function main() {
  let scanned = 0;
  let updated = 0;
  let opinions = 0;
  let after = "00000000-0000-0000-0000-000000000000";
  for (;;) {
    // Keyset paging (id > last seen) stays fast deep into the table; a timed-out read is retried
    let rows: Row[] = [];
    for (let attempt = 0; ; attempt++) {
      const { data, error } = await db.from("personas").select("id, meta_interests, profile, shopping, summary, industry_pool, sector_ids, primary_sector_id").gt("id", after).order("id").limit(PAGE);
      if (!error) {
        rows = (data ?? []) as Row[];
        break;
      }
      if (attempt >= 4) throw error;
      await new Promise((r) => setTimeout(r, 3000 * (attempt + 1)));
    }
    if (!rows.length) break;
    after = rows[rows.length - 1].id;
    for (let i = 0; i < rows.length; i += PARALLEL) {
      await Promise.all(
        rows.slice(i, i + PARALLEL).map(async (p) => {
          const next = sectorIdsOf(p);
          if (JSON.stringify(next.sector_ids) !== JSON.stringify(p.sector_ids ?? []) || next.primary_sector_id !== p.primary_sector_id) {
            const { error: e } = await db.from("personas").update(next).eq("id", p.id);
            if (e) throw e;
            updated++;
          }
          if (hasOpinions(p.profile)) {
            const err = await saveOpinionRows(p.id, p.profile!.opinions as OpinionBank);
            if (err) throw new Error(err);
            opinions++;
          }
        }),
      );
    }
    scanned += rows.length;
    if (scanned % 5000 < PAGE) console.log(`scanned ${scanned}, updated ${updated}, opinion banks copied ${opinions}`);
    if (rows.length < PAGE) break;
  }
  console.log(`done: scanned ${scanned}, updated ${updated}, opinion banks copied ${opinions}`);
}

main().then(() => process.exit(0)).catch((e) => {
  console.error(e);
  process.exit(1);
});
