/**
 * Builds sector opinion banks (sector-opinions.ts) for general-pool people with a nature card, for their primary
 * sector (1–11). Reads the slim view persona_opinion_input, one person per Haiku call, checks every card, saves to
 * profile.opinions + persona_opinions. Resumable (skips people who already have a bank). Hard cost cap.
 *   node --env-file=.env.local --experimental-strip-types scripts/build-sector-opinions.mts --cap 1150 [--per-sector 5] [--apply]
 */
import { createClient } from "@supabase/supabase-js";
import Anthropic from "@anthropic-ai/sdk";
import fs from "fs";
import { SECTOR_OPINION_TOPICS, SECTOR_OPINIONS_VERSION, sectorOpinionCategoryId } from "../src/lib/personas/sector-opinions.ts";
import { opinionInputLine, OPINION_INPUT_FIELDS, type OpinionInput } from "../src/lib/personas/opinion-input.ts";

const arg = (n: string, d: string) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const CAP = Number(arg("cap", "1150")), PER = Number(arg("per-sector", "0")), CONC = Number(arg("conc", "16"));
const APPLY = process.argv.includes("--apply");
const REDO = arg("redo", ""); // sector key: rebuild that sector's cards with under 18 lines
const MODEL = "claude-haiku-5-5", IN_USD = 0.1, OUT_USD = 0.5, INR = 88;
const LOG = "scripts/out/sector-opinions.log", FAILS = "scripts/out/sector-opinions-failed.json";
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
const client = new Anthropic({ maxRetries: 6 });
const log = (s: string) => { const line = `${new Date().toISOString().slice(11, 19)} ${s}`; console.log(line); fs.appendFileSync(LOG, line + "\n"); };

// 1. Category rows (data only; table from migration 0033)
const catRows = Object.entries(SECTOR_OPINION_TOPICS).flatMap(([sector, d]) => Object.keys(d.topics).map((k) => ({ id: sectorOpinionCategoryId(sector, k)!, sector_id: d.id, key: k, label: k.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase()) })));
if (APPLY) { const { error } = await db.from("opinion_categories").upsert(catRows, { onConflict: "id" }); if (error) throw new Error("categories: " + error.message); }
log(`categories ready: ${catRows.length}`);

// 2. Who needs a bank
// Bulk read from personas (same fields as view persona_opinion_input; paging the view over 17k rows times out).
// Per sector (indexed primary_sector_id), keyset paging by id.
const SECTOR_IDS: Record<string, number> = Object.fromEntries(Object.entries(SECTOR_OPINION_TOPICS).map(([k, d]) => [k, d.id]));
const all: (OpinionInput & { has_opinions: boolean })[] = [];
for (const [sec, sid] of Object.entries(SECTOR_IDS)) {
  const cols = ["id", "code", "age", "gender", "occupation", "city", "tier", "income", "languages", "price_sensitivity", "nature:profile->nature", `sector_answers:profile->sector_${sec}`, "has_op:profile->opinions->>v", ...OPINION_INPUT_FIELDS.map((k) => `${k}:profile->>${k}`)].join(",");
  let last = "00000000-0000-0000-0000-000000000000";
  for (;;) {
    let r: any;
    for (let t = 0; t < 5; t++) { r = await db.from("personas").select(cols).eq("set_version", "test-v2").eq("persona_type", "b2c").is("industry_pool", null).eq("primary_sector_id", sid).or("pool_status.is.null,pool_status.not.in.(rejected,archived)").gt("id", last).order("id").limit(500); if (!r.error) break; await new Promise((x) => setTimeout(x, 2000)); }
    if (r.error) throw new Error(`${sec}: ${r.error.message}`);
    for (const x of r.data) all.push({ ...x, primary_sector: sec, property: null, has_opinions: !!x.has_op });
    if (r.data.length < 500) break;
    last = r.data[r.data.length - 1].id;
  }
}
// Redo mode: people in that sector whose saved card has under 18 lines
const shortIds = new Set<string>();
if (REDO) {
  const base = SECTOR_OPINION_TOPICS[REDO].id * 100, n: Record<string, number> = {};
  for (let from = 0; ; from += 1000) {
    let r: any; for (let t = 0; t < 4; t++) { r = await db.from("persona_opinions").select("persona_id").gte("category_id", base + 1).lte("category_id", base + 10).order("persona_id").order("category_id").order("position").range(from, from + 999); if (!r.error) break; }
    if (r.error) throw new Error(r.error.message);
    for (const x of r.data) n[x.persona_id] = (n[x.persona_id] ?? 0) + 1;
    if (r.data.length < 1000) break;
  }
  for (const [id, c] of Object.entries(n)) if (c < 18) shortIds.add(id);
  log(`redo ${REDO}: ${shortIds.size} short cards of ${Object.keys(n).length}`);
  for (const p of all) if (shortIds.has(p.id)) p.has_opinions = false;
}
const bySector: Record<string, OpinionInput[]> = {};
for (const p of all) if ((!REDO || (p.primary_sector === REDO && shortIds.has(p.id))) && p.nature && !p.has_opinions && p.primary_sector && SECTOR_OPINION_TOPICS[p.primary_sector]) (bySector[p.primary_sector] ??= []).push(p);
for (const k of Object.keys(bySector)) bySector[k].sort((a, b) => a.code.localeCompare(b.code));
// round-robin across sectors so a cap stop leaves every sector evenly covered
const queue: { sec: string; p: OpinionInput }[] = [];
const secs = Object.keys(bySector);
for (let i = 0; ; i++) { let any = false; for (const s of secs) { if (PER && i >= PER) continue; const p = bySector[s][i]; if (p) { queue.push({ sec: s, p }); any = true; } } if (!any) break; }
log(`people in view ${all.length} | need a bank ${queue.length} | ${secs.map((s) => `${s}:${bySector[s].length}`).join(" ")}`);
if (!APPLY) { log(`dry run; est ₹${(queue.length * 0.055).toFixed(0)}`); process.exit(0); }

// 3. Build
const PROPERTY = /real estate|\bbhk\b|\brera\b|site visit|possession date|under[- ]construction|ready[- ]to[- ]move/i;
const BLOCKED = /\b(hindu|muslim|islam|christian|sikh|jain|buddhist|parsi|jewish|church|mosque|masjid|temple|gurdwara|caste|brahmin|dalit|namaz|puja|pooja|quran|bible|gita|religio\w*)\b/i;
let inT = 0, outT = 0, inflight = 0, calls = 0, ok = 0, stop = false;
const failed: { code: string; sec: string; why: string }[] = [];
const spent = () => ((inT * IN_USD + outT * OUT_USD) / 1e6) * INR;
const est = () => (calls ? spent() / calls : 0.06) * 1.3;
const seenLines: Record<string, Set<string>> = {};
let dupLines = 0;

function check(sec: string, b: any): string | null {
  const cats = Object.keys(SECTOR_OPINION_TOPICS[sec].topics);
  for (const c of cats) {
    const v = b?.[c];
    if (!Array.isArray(v) || v.length < 1) return `category ${c} missing; got keys ${Object.keys(b ?? {}).join(",").slice(0, 120)} ${JSON.stringify(v ?? null).slice(0, 80)}`;
    for (const s of v.slice(0, 2)) {
      const t = String(s).trim();
      if (!t) return `empty line in ${c}`;
      if (t.split(/\s+/).length > 32) return `too long in ${c}`;
      if (PROPERTY.test(t)) return `property talk in ${c}`;
      if (BLOCKED.test(t)) return `blocked topic in ${c}`;
      if (/[\u0900-\u0DFF\u0980-\u09FF]/.test(t)) return `non-Latin script in ${c}`;
    }
  }
  return null;
}

async function one({ sec, p }: { sec: string; p: OpinionInput }) {
  const def = SECTOR_OPINION_TOPICS[sec], cats = Object.keys(def.topics);
  const tool = { name: "save_opinions", description: "Save the person's opinion bank", input_schema: { type: "object" as const, required: cats.flatMap((c) => [`${c}_1`, `${c}_2`]), properties: Object.fromEntries(cats.flatMap((c) => [[`${c}_1`, { type: "string", description: `${def.topics[c]}: first opinion` }], [`${c}_2`, { type: "string", description: `${def.topics[c]}: a second, different opinion` }]])) } };
  const prompt = `Write an opinion bank for this synthetic Indian consumer: what they would say or do when they see a ${sec.replace(/_/g, " ")} ad on Instagram/Facebook.
Rules:
- Exactly 2 opinions per category, first person, max 18 words each.
- Write in English using the Latin alphabet only (a few Hindi/regional words in Latin letters are fine). Never use Devanagari, Tamil, Bengali or other scripts.
- Every opinion must follow from THIS person (budget, city, languages, habits, worries). Use their real numbers, brands and places. Never generic.
- Keep doubts, low interest and contradictions honest; casual buyers stay casual. People differ: some are won over by offers or influencers, some only trust proof.
- ${sec.replace(/_/g, " ")} only. No property or real-estate talk. Never mention religion, caste, temples, pilgrimages, festivals of one faith, health conditions, politics or sexuality. For trips, name cities, hills, beaches or family visits instead of temples or holy places. Do not mention flats, plots, property, real estate or possession, even if it is the person's job.
- Fill EVERY category below with exactly 2 lines: ${cats.join(", ")}.

${opinionInputLine(p)}`;
  let why = "";
  for (let t = 0; t < 3 && !stop; t++) {
    if (spent() + (inflight + 1) * est() > CAP) { stop = true; log(`cap stop at ₹${spent().toFixed(2)}`); return; }
    inflight++;
    try {
      const r = await client.messages.create({ model: MODEL, max_tokens: 1500, tools: [tool], tool_choice: { type: "tool", name: "save_opinions" }, messages: [{ role: "user", content: prompt }] });
      inT += r.usage.input_tokens; outT += r.usage.output_tokens; calls++;
      const flat = (r.content.find((x) => x.type === "tool_use") as any)?.input;
      // 20 flat fields (taste_1, taste_2, ...) back into categories
      const raw = flat && Object.fromEntries(cats.map((c) => [c, [flat[`${c}_1`], flat[`${c}_2`]].filter((x) => typeof x === "string" && x.trim())]));
      // Haiku sometimes returns the 2 lines as one string joined by "|" or newlines: split it
      // Haiku sometimes packs both lines into one item ("a | b", "a\nb", "a / b", or two sentences): split them
      const parts = (x: string) => x.split(/\s*\|\s*|\n+|\s+\/\s+/).map((y) => y.replace(/^[-•\d.\s]+/, "").trim()).filter(Boolean);
      const two = (v: unknown) => { if (v && typeof v === "object" && !Array.isArray(v)) v = Object.values(v as object); let a = (Array.isArray(v) ? v : typeof v === "string" ? [v] : []).flatMap((x) => parts(String(x))); if (a.length === 1) a = a[0].split(/(?<=[.!?])\s+/).filter(Boolean); return a; };
      const b = raw && Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, two(v)]));
      why = !b ? `no card (${r.stop_reason})` : r.stop_reason === "max_tokens" ? "cut off" : check(sec, b) ?? "";
      if (!why && t < 2 && cats.some((c) => b[c].length < 2)) why = "short card";
      if (why) continue;
      const bank: Record<string, unknown> = { v: SECTOR_OPINIONS_VERSION, sector: sec, ...Object.fromEntries(cats.map((c) => [c, b[c].slice(0, 2).map((s: string) => String(s).trim())])) };
      // save: profile.opinions (read-merge-write) + persona_opinions rows
      const cur = await db.from("personas").select("profile").eq("id", p.id).single();
      if (cur.error) { why = "read: " + cur.error.message; continue; }
      if ((cur.data.profile as any)?.opinions && !REDO) { ok++; return; } // someone else already wrote one
      const up = await db.from("personas").update({ profile: { ...(cur.data.profile as object), opinions: bank } }).eq("id", p.id);
      if (up.error) { why = "save: " + up.error.message; continue; }
      const rows = cats.flatMap((c) => (bank[c] as string[]).map((opinion, position) => ({ persona_id: p.id, category_id: sectorOpinionCategoryId(sec, c)!, position, opinion, version: SECTOR_OPINIONS_VERSION })));
      await db.from("persona_opinions").delete().eq("persona_id", p.id);
      const ins = await db.from("persona_opinions").insert(rows);
      if (ins.error) { why = "rows: " + ins.error.message; continue; }
      const seen = (seenLines[sec] ??= new Set());
      for (const c of cats) for (const s of bank[c] as string[]) { const k = s.toLowerCase(); if (seen.has(k)) dupLines++; seen.add(k); }
      ok++; return;
    } catch (e: any) { why = "api: " + String(e?.message ?? e).slice(0, 100); }
    finally { inflight--; }
  }
  if (!stop) failed.push({ code: p.code, sec, why });
}

const start = Date.now();
const total = queue.length;
const tick = setInterval(() => {
  const done = ok + failed.length, mins = (Date.now() - start) / 60000;
  log(`progress ${done}/${total} ok ${ok} failed ${failed.length} | ₹${spent().toFixed(2)} | ${(done / Math.max(mins, 0.01)).toFixed(0)}/min | eta ${((total - done) / Math.max(done / Math.max(mins, 0.01), 1)).toFixed(0)} min`);
  fs.writeFileSync(FAILS, JSON.stringify(failed, null, 1));
}, 60000);
await Promise.all(Array.from({ length: CONC }, async () => { while (queue.length && !stop) await one(queue.shift()!); }));
clearInterval(tick);
fs.writeFileSync(FAILS, JSON.stringify(failed, null, 1));
log(`DONE ok ${ok} failed ${failed.length} not reached ${queue.length} | tokens in ${inT} out ${outT} | ₹${spent().toFixed(2)} | duplicate lines ${dupLines} | ${((Date.now() - start) / 60000).toFixed(1)} min`);
