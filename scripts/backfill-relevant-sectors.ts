/**
 * One-off: compute relevant_sectors for every existing persona that doesn't have it yet (migration 0032).
 * Safe to re-run — only touches rows where relevant_sectors is still '{}'.
 *
 *   npx tsx scripts/backfill-relevant-sectors.ts
 */
import { createClient } from "@supabase/supabase-js";
import { relevantSectorsOf } from "../src/lib/personas/sectors";

const PAGE = 1000;

async function main() {
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  let scanned = 0;
  let updated = 0;
  for (;;) {
    const { data: rows, error } = await db
      .from("personas")
      .select("id, meta_interests, profile, shopping, summary")
      .eq("relevant_sectors", "{}")
      .limit(PAGE);
    if (error) throw error;
    if (!rows?.length) break;

    for (const p of rows) {
      const relevant_sectors = relevantSectorsOf(p);
      if (relevant_sectors.length) {
        const { error: updErr } = await db.from("personas").update({ relevant_sectors }).eq("id", p.id);
        if (updErr) throw updErr;
        updated++;
      } else {
        // Nothing relevant: mark it checked so it isn't picked up again, without claiming a sector it isn't in.
        const { error: updErr } = await db.from("personas").update({ relevant_sectors: ["__none__"] }).eq("id", p.id);
        if (updErr) throw updErr;
      }
    }
    scanned += rows.length;
    console.log(`scanned ${scanned}, updated ${updated}`);
    if (rows.length < PAGE) break;
  }
  console.log(`done: scanned ${scanned}, updated ${updated}`);
}

main().then(() => process.exit(0)).catch((e) => {
  console.error(e);
  process.exit(1);
});
