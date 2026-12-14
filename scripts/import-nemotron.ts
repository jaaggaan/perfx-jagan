/**
 * Builds PerfX personas grounded in NVIDIA Nemotron-Personas-India, in five labelled buckets.
 * Fetches people through Hugging Face's rows API (no 9 GB download), pairs each PerfX skeleton with a
 * matching Nemotron person, and lets the normal persona builder fill in shopping, media and Meta fields.
 * Resumable: counts what each bucket already has (generated_for.source/bucket) and only builds the rest.
 *
 *   set -a; source .env.local; set +a
 *   npx tsx --conditions=react-server scripts/import-nemotron.ts --per-bucket 5000 --max-inr 2000 [--buckets fmcg,general]
 */
import { createClient } from "@supabase/supabase-js";
import { buildPersonas } from "../src/lib/personas/builder";
import { NEMOTRON_ROWS, NEMOTRON_SOURCE, NemotronPool, fetchNemotronPage, lifeNotes } from "../src/lib/personas/nemotron";
import { RE_POOL } from "../src/lib/personas/re-skeleton";
import { SECTOR_KEYS, type SectorKey } from "../src/lib/personas/sectors";
import type { Target } from "../src/lib/engine/audience";

const arg = (name: string, fallback: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const PER_BUCKET = Number(arg("per-bucket", "5000"));
const MAX_INR = Number(arg("max-inr", "500"));
const CHUNK = Number(arg("chunk", "36")); // people per builder call (12 parallel AI calls of 3)
const POOL_MIN = 1500; // keep this many unused Nemotron people on hand for matching

const OTHER_SECTORS = SECTOR_KEYS.filter((k) => k !== "fmcg_grocery");
const BUCKETS: Record<string, (i: number) => Target> = {
  real_estate: () => ({ customer_type: "b2c", industry: RE_POOL }),
  fmcg: () => ({ customer_type: "b2c", sector: "fmcg_grocery" }),
  others: (i) => ({ customer_type: "b2c", sector: OTHER_SECTORS[i % OTHER_SECTORS.length] as SectorKey }),
  general: () => ({ customer_type: "b2c" }),
  mixed: (i) => {
    const k = i % (SECTOR_KEYS.length + 1);
    return k === SECTOR_KEYS.length ? { customer_type: "b2c" } : { customer_type: "b2c", sector: SECTOR_KEYS[k] };
  },
};
const WANTED = arg("buckets", Object.keys(BUCKETS).join(",")).split(",");

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });

async function usedIds() {
  const used = new Set<string>();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from("personas").select("generated_for").eq("generated_for->>source", NEMOTRON_SOURCE).range(from, from + 999);
    if (error) throw error;
    for (const r of data ?? []) {
      const id = (r.generated_for as { source_id?: string } | null)?.source_id;
      if (id) used.add(id);
    }
    if (!data || data.length < 1000) break;
  }
  return used;
}

async function have(bucket: string) {
  const { count, error } = await db.from("personas").select("id", { count: "exact", head: true }).eq("generated_for->>source", NEMOTRON_SOURCE).eq("generated_for->>bucket", bucket);
  if (error) throw error;
  return count ?? 0;
}

async function main() {
  const pool = new NemotronPool(await usedIds());
  const refill = async () => {
    while (pool.size < POOL_MIN) {
      const pages = await Promise.all(Array.from({ length: 5 }, () => fetchNemotronPage(Math.floor(Math.random() * (NEMOTRON_ROWS / 100)) * 100)));
      pages.forEach((p) => pool.add(p));
    }
  };
  let spent = 0;
  let matched = 0;
  let unmatched = 0;
  let emptyRounds = 0;

  for (const bucket of WANTED) {
    const targetOf = BUCKETS[bucket];
    if (!targetOf) throw new Error(`unknown bucket ${bucket}`);
    let done = await have(bucket);
    let round = done;
    console.log(`[${bucket}] already ${done}/${PER_BUCKET}`);
    while (done < PER_BUCKET) {
      if (spent >= MAX_INR) {
        console.log(`budget reached: ₹${spent.toFixed(2)} of ₹${MAX_INR}`);
        return summary();
      }
      await refill();
      const target = targetOf(Math.floor(round / CHUNK));
      round += CHUNK;
      const res = await buildPersonas(target, Math.min(CHUNK, PER_BUCKET - done), null, {
        name: NEMOTRON_SOURCE,
        bucket,
        match: (s) => {
          const r = pool.match(s);
          if (!r) {
            unmatched++;
            return null;
          }
          matched++;
          return { id: r.uuid, notes: lifeNotes(r) };
        },
      });
      spent += res.costInr;
      done += res.made;
      emptyRounds = res.made ? 0 : emptyRounds + 1;
      if (emptyRounds >= 3) throw new Error(`[${bucket}] three builder calls in a row saved nobody: stopping`);
      console.log(`[${bucket}] +${res.made} (rejected ${res.rejected}${res.insertError ? `, insert error: ${res.insertError}` : ""}) → ${done}/${PER_BUCKET} · ₹${spent.toFixed(2)} spent · ${target.sector ?? target.industry ?? "general"}`);
    }
  }
  summary();

  function summary() {
    console.log(`done · ₹${spent.toFixed(2)} spent · Nemotron-matched ${matched}, no match ${unmatched}`);
  }
}

main().then(() => process.exit(0)).catch((e) => {
  console.error(e);
  process.exit(1);
});
