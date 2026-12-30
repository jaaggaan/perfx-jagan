/**
 * Exports the Brain for the Brain viewer (brain-viewer/index.html). Read-only: nothing in Supabase changes.
 *
 * Writes two things:
 *  - brain.json: a light index of EVERY active person (what the graph needs: age, tier, sectors, interests,
 *    reaction summary). About 250 bytes a person.
 *  - details/<xx>.json.gz: full records (profile, nature card, opinion bank, recent reactions), split into 256
 *    gzipped files by the first two characters of the person's id. The viewer fetches one file when you click.
 * Phone numbers and brand names are left out.
 *
 *   set -a; source .env.local; set +a
 *   node scripts/export-brain.mjs                # everyone → brain-viewer/
 *   node scripts/export-brain.mjs --sample 2000  # a sample spread across sectors
 *   node scripts/export-brain.mjs --out some/dir
 */
import { createClient } from "@supabase/supabase-js";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

const arg = (name) => { const i = process.argv.indexOf(name); return i > -1 ? process.argv[i + 1] : undefined; };
const SAMPLE = arg("--sample") ? Number(arg("--sample")) : null;
const OUT = arg("--out") ?? "brain-viewer";
const RECENT = 4; // recent reactions kept per person

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY. Run: set -a; source .env.local; set +a");
  process.exit(1);
}
const db = createClient(url, key, { auth: { persistSession: false } });

/** Reads every row by keyset pagination on a unique column (stable, no skipped rows). */
async function allBy(build, col, page = 1000, label = "") {
  const out = [];
  let after = null;
  for (;;) {
    let q = build().order(col).limit(page);
    if (after != null) q = q.gt(col, after);
    const { data, error } = await q;
    if (error) throw error;
    if (!data?.length) break;
    out.push(...data);
    after = data[data.length - 1][col];
    if (label) process.stdout.write(`\r${label}: ${out.length}`);
    if (data.length < page) break;
  }
  if (label) process.stdout.write("\n");
  return out;
}

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
const rate = (list, k) => (list.length ? Math.round((list.filter((r) => r[k]).length / list.length) * 100) : null);
const asList = (v) => (Array.isArray(v) ? v.map(String) : typeof v === "string" ? v.split(/[,;]\s*/).filter(Boolean) : []);

async function main() {
  const [{ data: sectors }, { data: categories }] = await Promise.all([
    db.from("sectors").select("id, key, label").order("id"),
    db.from("opinion_categories").select("id, sector_id, key, label").order("id"),
  ]);

  // Opinions and reactions are small enough to read whole, then join in memory
  // persona_opinions has a composite key, so page by offset over the full key order
  const opinionRows = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from("persona_opinions").select("persona_id, category_id, position, opinion")
      .order("persona_id").order("category_id").order("position").range(from, from + 999);
    if (error) throw error;
    opinionRows.push(...(data ?? []));
    process.stdout.write(`\ropinions: ${opinionRows.length}`);
    if (!data || data.length < 1000) break;
  }
  process.stdout.write("\n");
  const reactionRows = await allBy(
    () => db.from("sim_reactions").select("id, persona_id, simulation_id, stopped, watched, clicked, bought, reason, intent_text, created_at"),
    "id", 1000, "reactions",
  );
  // Persona memory (Step 7, 23 Dec 2026): earlier views per person. Company ids are NOT exported, only sector, a short ad id and the text.
  const memRows = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from("persona_memory")
      .select("persona_id, sector_id, ad_key, opinion, engine_version, created_at")
      .order("workspace_id").order("sector_id").order("ad_key").order("persona_id")
      .range(from, from + 999);
    if (error) throw new Error(`persona_memory read failed: ${error.message}`);
    memRows.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  const memBy = new Map();
  for (const m of memRows) {
    if (!memBy.has(m.persona_id)) memBy.set(m.persona_id, []);
    memBy.get(m.persona_id).push({ sector: m.sector_id, ad: String(m.ad_key).slice(0, 8), opinion: m.opinion, engine: m.engine_version, at: m.created_at });
  }
  const opBy = new Map();
  for (const o of opinionRows) {
    if (!opBy.has(o.persona_id)) opBy.set(o.persona_id, new Map());
    opBy.get(o.persona_id).set(`${o.category_id}:${o.position}`, { c: o.category_id, p: o.position, t: o.opinion });
  }
  const reBy = new Map();
  for (const r of reactionRows) { if (!reBy.has(r.persona_id)) reBy.set(r.persona_id, []); reBy.get(r.persona_id).push(r); }
  for (const list of reBy.values()) list.sort((a, b) => (a.created_at < b.created_at ? 1 : -1));

  // Which people: everyone, or a sample spread across main sectors (richer people first)
  let ids = null;
  if (SAMPLE) {
    const light = await allBy(() => db.from("personas").select("id, primary_sector_id, set_version").in("pool_status", ["provisional", "active"]), "id", 1000, "people index");
    const chosen = new Set(light.filter((p) => p.set_version === "test-v1").map((p) => p.id));
    const bySector = new Map();
    for (const p of light) {
      if (chosen.has(p.id)) continue;
      const k = p.primary_sector_id ?? 0;
      if (!bySector.has(k)) bySector.set(k, { rich: [], plain: [] });
      (opBy.has(p.id) || reBy.has(p.id) ? bySector.get(k).rich : bySector.get(k).plain).push(p.id);
    }
    const queues = [...bySector.values()].map((q) => [...shuffle(q.rich), ...shuffle(q.plain)]);
    while (chosen.size < SAMPLE && queues.some((q) => q.length)) for (const q of queues) if (q.length && chosen.size < SAMPLE) chosen.add(q.shift());
    ids = chosen;
  }

  const cols =
    "id, code, set_version, name, age, gender, city, state, tier, languages, occupation, income, education, summary, profile, meta_interests, industry_pool, industry_profile, sector_ids, primary_sector_id, persona_type, segment_key";
  const rows = (await allBy(() => db.from("personas").select(cols).in("pool_status", ["provisional", "active"]), "id", 500, "people"))
    .filter((r) => !ids || ids.has(r.id));

  const index = [];
  const shards = new Map();
  for (const r of rows) {
    const profile = { ...(r.profile ?? {}) };
    const nature = profile.nature ?? null;
    delete profile.nature;
    const re = reBy.get(r.id) ?? [];
    const ops = [...(opBy.get(r.id)?.values() ?? [])].sort((a, b) => a.c - b.c || a.p - b.p);
    const interests = asList(r.meta_interests);
    const reactions = {
      n: re.length,
      runs: new Set(re.map((x) => x.simulation_id)).size,
      stop: rate(re, "stopped"), watch: rate(re, "watched"), click: rate(re, "clicked"), buy: rate(re, "bought"),
      recent: re.slice(0, RECENT).map((x) => ({ at: x.created_at, stopped: x.stopped, clicked: x.clicked, bought: x.bought, reason: x.reason, intent: x.intent_text })),
    };

    // Light index row (short keys keep the file small)
    const row = { id: r.id, c: r.code, n: r.name, a: r.age, g: r.gender, ci: r.city, t: r.tier, s: r.primary_sector_id, ss: r.sector_ids ?? [], i: interests.slice(0, 3) };
    if (ops.length) row.o = ops.length;
    if (re.length) row.r = [re.length, reactions.stop, reactions.click, reactions.buy];
    if (r.industry_pool) row.pl = r.industry_pool;
    index.push(row);

    // Full record in its shard
    const sk = r.id.slice(0, 2);
    if (!shards.has(sk)) shards.set(sk, {});
    shards.get(sk)[r.id] = {
      set: r.set_version, state: r.state, languages: r.languages, occupation: r.occupation, income: r.income,
      education: r.education, summary: r.summary, pool: r.industry_pool, type: r.persona_type,
      segment: r.segment_key ?? r.industry_profile?.segment ?? null, interests, nature, profile, opinions: ops, reactions,
      memory: memBy.get(r.id) ?? [],
    };
  }

  const sectorCounts = {};
  for (const r of rows) sectorCounts[r.primary_sector_id ?? 0] = (sectorCounts[r.primary_sector_id ?? 0] ?? 0) + 1;
  const snapshot = {
    meta: {
      format: 2,
      exported_at: new Date().toISOString(),
      total_people: rows.length,
      with_opinions: index.filter((x) => x.o).length,
      with_reactions: index.filter((x) => x.r).length,
      sample: SAMPLE ? rows.length : null,
      details: "details",
      sector_counts: sectorCounts,
    },
    sectors: sectors ?? [],
    categories: categories ?? [],
    people: index,
  };

  mkdirSync(OUT, { recursive: true });
  const detailDir = join(OUT, "details");
  rmSync(detailDir, { recursive: true, force: true });
  mkdirSync(detailDir, { recursive: true });
  let detailBytes = 0;
  for (const [sk, obj] of shards) {
    const gz = gzipSync(JSON.stringify(obj), { level: 9 });
    detailBytes += gz.length;
    writeFileSync(join(detailDir, `${sk}.json.gz`), gz);
  }
  const json = JSON.stringify(snapshot);
  writeFileSync(join(OUT, "brain.json"), json);
  console.log(`wrote ${join(OUT, "brain.json")} (${(json.length / 1e6).toFixed(1)} MB, ${rows.length} people) + ${shards.size} detail files (${(detailBytes / 1e6).toFixed(1)} MB gzipped)`);
}

main().catch((e) => { console.error(e.message ?? e); process.exit(1); });
