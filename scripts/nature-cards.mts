/**
 * Nature cards, 6,000 in total, split evenly across the 12 sectors (500 each, 17 Dec 2026). Real estate picks from
 * people who already have opinion cards; other sectors pick people relevant to the sector. Each person gets one
 * card (stored in personas.profile.nature), so a person can count for more than one sector.
 *
 * Resumable: people who already have a card count toward their sector's 460 and are not picked again. A red
 * checkpoint card is printed and appended to docs/nature-cards/checkpoints.md after every 500 cards. The run stops
 * if the total cost reaches the cap.
 *
 *   set -a; source .env.local; set +a
 *   npx tsx --conditions=react-server scripts/nature-cards.mts
 */
import { createClient } from "@supabase/supabase-js";
import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";
import { buildNatureCards, hasNature } from "../src/lib/personas/nature";
import type { PersonaForPrompt } from "../src/lib/engine/prompts";

const PER_SECTOR = 500; // 12 real sectors (the "general" row has no people of its own) x 500 = 6,000
const CHUNK = 80; // people per chunk: 10 calls of 8, run in parallel
const CHECKPOINT = 500;
const CAP_INR = 300;
const DIR = "docs/nature-cards";
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });

type Cand = { id: string; code: string; relevant_sectors: string[] | null; nature: unknown };

function stableHash(s: string) {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}

/** Active b2c people (same filter the runs use), with their nature card if any. Paged, filtered in JS. */
const BASE = () => db.from("personas").select("id, code, relevant_sectors, nature:profile->nature")
  .eq("set_version", "test-v2").eq("persona_type", "b2c")
  .or("pool_status.is.null,pool_status.not.in.(rejected,archived)");

/** All active b2c people once (keyset pages by id), then sector filters are applied in code. */
let everyone: Cand[] | null = null;
async function loadEveryone(): Promise<Cand[]> {
  if (everyone) return everyone;
  const out: Cand[] = [];
  let after = "00000000-0000-0000-0000-000000000000";
  for (;;) {
    const { data, error } = await BASE().gt("id", after).order("id").limit(1000);
    if (error) throw error;
    out.push(...((data ?? []) as Cand[]));
    if (!data || data.length < 1000) break;
    after = data[data.length - 1].id;
  }
  everyone = out;
  return out;
}

async function candidates(sector: string | null, ids?: string[]): Promise<Cand[]> {
  if (ids) {
    const set = new Set(ids);
    return (await loadEveryone()).filter((c) => set.has(c.id));
  }
  return (await loadEveryone()).filter((c) => !sector || (c.relevant_sectors ?? []).includes(sector));
}

async function realEstateOpinionIds(): Promise<string[]> {
  const ids = new Set<string>();
  for (let from = 0; ; from += 1000) {
    const { data } = await db.from("persona_opinions").select("persona_id").eq("category_id", 1201).order("persona_id").range(from, from + 999);
    for (const r of data ?? []) ids.add(r.persona_id);
    if (!data || data.length < 1000) break;
  }
  return [...ids];
}

const { data: sectorRows } = await db.from("sectors").select("key").order("id");
const sectors = (sectorRows ?? []).map((s) => s.key as string).filter((k) => k !== "general");
const targets: { id: string; sector: string }[] = [];
const taken = new Set<string>();
const existingBySector: Record<string, number> = {};
const picksBySector: Record<string, number> = {};

for (const sector of sectors) {
  const isRE = sector === "real_estate";
  // Real estate: from the people who already have opinion cards. Others: relevant to the sector.
  const pool = isRE ? await candidates(null, await realEstateOpinionIds()) : await candidates(sector);
  const carded = pool.filter((c) => c.nature);
  existingBySector[sector] = carded.length;
  const need = Math.max(0, PER_SECTOR - carded.length);
  const free = pool.filter((c) => !c.nature && !taken.has(c.id)).sort((a, b) => stableHash(a.id) - stableHash(b.id));
  const pick = free.slice(0, need);
  for (const c of pick) { taken.add(c.id); targets.push({ id: c.id, sector }); }
  picksBySector[sector] = pick.length;
}
console.log("plan", JSON.stringify({ sectors: sectors.length, perSectorTarget: PER_SECTOR, toBuild: targets.length }));
for (const s of sectors) console.log(s.padEnd(22), "already", existingBySector[s], "to build", picksBySector[s]);

if (process.env.PLAN_ONLY === "1") { console.log("plan only, nothing built"); process.exit(0); }
mkdirSync(DIR, { recursive: true });
const log = `${DIR}/checkpoints.md`;
writeFileSync(log, `# Nature cards: checkpoints\n\nStarted ${new Date().toISOString()}. Target ${PER_SECTOR} per sector, ${sectors.length} sectors.\n\n`);

const bar = "\x1b[41m\x1b[97m";
const reset = "\x1b[0m";
function checkpoint(n: number, total: number, cost: number, blockCost: number, failed: number, perSector: Record<string, number>) {
  const lines = [
    `CHECKPOINT: ${n} nature cards saved`,
    `This block of ${CHECKPOINT}: ₹${blockCost.toFixed(2)} · cost per card ₹${(blockCost / CHECKPOINT).toFixed(3)}`,
    `Total so far: ₹${cost.toFixed(2)} for ${n} cards (${failed} failed so far)`,
    `Remaining: ${total - n} cards`,
    `Per sector: ${sectors.map((s) => `${s} ${perSector[s] ?? 0}`).join(", ")}`,
  ];
  const w = Math.max(...lines.map((l) => l.length)) + 4;
  const body = [`${bar}${" ".repeat(w)}${reset}`, ...lines.map((l) => `${bar}  ${l.padEnd(w - 2)}${reset}`), `${bar}${" ".repeat(w)}${reset}`].join("\n");
  console.log("\n" + body + "\n");
  appendFileSync(log, `## 🔴 ${lines[0]}\n\n- ${lines.slice(1).join("\n- ")}\n\n`);
}

const sectorDone: Record<string, number> = Object.fromEntries(sectors.map((s) => [s, 0]));
let saved = 0, failed = 0, cost = 0, lastCheckpoint = 0, blockStart = 0, emptyChunks = 0;
for (let i = 0; i < targets.length; i += CHUNK) {
  const chunk = targets.slice(i, i + CHUNK);
  const { data: rows, error } = await db.from("personas").select("*").in("id", chunk.map((t) => t.id));
  if (error) throw error;
  const people = (rows ?? []) as (PersonaForPrompt & { id: string })[];
  const res = await buildNatureCards(people, 10);
  cost += res.costInr;
  for (const p of people) {
    const sector = chunk.find((t) => t.id === p.id)?.sector;
    if (hasNature(p.profile as Record<string, unknown> | null) && sector) { saved++; sectorDone[sector]++; }
  }
  failed += people.length - people.filter((p) => hasNature(p.profile as Record<string, unknown> | null)).length;
  emptyChunks = people.some((p) => hasNature(p.profile as Record<string, unknown> | null)) ? 0 : emptyChunks + 1;
  if (emptyChunks >= 2) { console.log('STOPPED: two chunks in a row saved nothing'); break; }
  console.log(`chunk ${i / CHUNK + 1}: saved ${saved}/${targets.length}, ₹${cost.toFixed(2)} so far, failed ${failed}`);
  while (saved >= lastCheckpoint + CHECKPOINT) {
    lastCheckpoint += CHECKPOINT;
    checkpoint(lastCheckpoint, targets.length, cost, cost - blockStart, failed, sectorDone);
    blockStart = cost;
  }
  if (cost >= CAP_INR) { console.log(`STOPPED: cost ₹${cost.toFixed(2)} reached the cap ₹${CAP_INR}`); break; }
}
const summary = `\n## Done\n\n- Saved ${saved} of ${targets.length} planned cards, ${failed} failed.\n- Total cost ₹${cost.toFixed(2)}, ₹${(saved ? cost / saved : 0).toFixed(3)} per card.\n- Per sector: ${sectors.map((s) => `${s} ${sectorDone[s]}`).join(", ")}.\n`;
appendFileSync(log, summary);
console.log(summary);
