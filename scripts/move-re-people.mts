/**
 * Move real-estate people into the other sectors (founder, 22 Dec 2026): every sector ends with 2,000 active
 * people, real estate keeps 2,000 (all opinion holders stay), the rest of real estate is archived.
 *
 * Each moved person stays the same human (age, city, job, income, habits). One Haiku call per 8 people writes:
 * their new sector's answers, a new nature card, and new text for any field that talks about buying property.
 * Calls go through the Message Batches API (half price). Old values are kept in generated_for.moved_from_re,
 * so every move can be undone. Moved people start with no memory (their real-estate opinions stay behind).
 *
 *   set -a; source .env.local; set +a
 *   npx tsx --conditions=react-server scripts/move-re-people.mts            # plan only, no AI, no writes
 *   npx tsx --conditions=react-server scripts/move-re-people.mts --pilot 48 # move 48 people, show real ₹/person
 *   npx tsx --conditions=react-server scripts/move-re-people.mts --go       # move everyone left, in chunks
 *   npx tsx --conditions=react-server scripts/move-re-people.mts --archive  # archive extra real-estate people
 *   ... --undo-archive | --undo-moves                                       # put things back
 * Options: --cap 800 (₹, all moves together), --per-sector 2000, --chunk 1000 (people per batch)
 */
import Anthropic from "@anthropic-ai/sdk";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createAdminClient } from "../src/lib/supabase/admin";
import { MODELS, VERSIONS, costInr } from "../src/lib/config";
import { personaLine, type PersonaForPrompt } from "../src/lib/engine/prompts";
import {
  SECTORS, SECTOR_IDS, SECTOR_KEYS, SECTOR_QSET_VERSION, SECTOR_QUESTIONS, SECTOR_RELEVANT_AT,
  sectorProfileKey, sectorQuestionSpec, sectorScores, type SectorKey,
} from "../src/lib/personas/sectors";

// ---------- options ----------
const argv = process.argv.slice(2);
const flag = (n: string) => argv.includes(`--${n}`);
const num = (n: string, d: number) => {
  const i = argv.indexOf(`--${n}`);
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith("--") ? Number(argv[i + 1]) : d;
};
const PER_SECTOR = num("per-sector", 2000);
const CAP_INR = num("cap", 800); // founder's overall cap is ₹1,000; ₹200 is left for local test runs
const CHUNK = num("chunk", 1000);
const PILOT = flag("pilot") ? num("pilot", 48) : 0;
const RESUME_ID = argv.indexOf("--resume") >= 0 ? argv[argv.indexOf("--resume") + 1] : null;
const MODE = RESUME_ID ? "resume" : flag("undo-moves") ? "undo-moves" : flag("undo-archive") ? "undo-archive" : flag("archive") ? "archive" : flag("go") ? "go" : PILOT ? "pilot" : "plan";

const MODEL = MODELS.reactions; // Haiku
const BATCH_DISCOUNT = 0.5;
const PER_CALL = 8;
const DEFAULT_INR_PER_PERSON = 0.03; // estimate until the pilot measures it
const SET = VERSIONS.personaSet;
const RE = "real_estate";

const db = createAdminClient();
const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, timeout: 120_000 });

// ---------- spend ledger (no personal data: ids, counts, ₹) ----------
const OUT = "scripts/out";
const LEDGER = `${OUT}/re-move-ledger.json`;
type Ledger = { spentInr: number; moved: number; failed: number; batches: { id: string; people: number; costInr?: number; status: string; at: string }[] };
mkdirSync(OUT, { recursive: true });
const ledger: Ledger = existsSync(LEDGER) ? JSON.parse(readFileSync(LEDGER, "utf8")) : { spentInr: 0, moved: 0, failed: 0, batches: [] };
const saveLedger = () => writeFileSync(LEDGER, JSON.stringify(ledger, null, 2));
// Cost per person sent to the AI (moved or not), from the batches that have a measured cost
const inrPerPerson = () => {
  const done = ledger.batches.filter((b) => b.costInr && b.people > 0);
  const cost = done.reduce((a, b) => a + (b.costInr ?? 0), 0);
  const people = done.reduce((a, b) => a + b.people, 0);
  return people >= 100 ? cost / people : DEFAULT_INR_PER_PERSON;
};
const rs = (n: number) => `₹${n.toFixed(2)}`;

// ---------- people ----------
const COLS = "id, code, age, gender, city, state, tier, languages, occupation, income, media_habits, shopping, price_sensitivity, trusts, turn_offs, seasonal, summary, profile, meta_interests, relevant_sectors, sector_ids, primary_sector_id, segment_key, pool_status, generated_for, industry_profile";
type Person = PersonaForPrompt & {
  id: string; meta_interests: string[] | null; relevant_sectors: string[] | null; sector_ids: number[] | null;
  primary_sector_id: number | null; segment_key: string | null; pool_status: string | null;
  generated_for: Record<string, unknown> | null; industry_profile: Record<string, unknown> | null;
};

async function readAll<T>(cols: string, filter: (q: any) => any): Promise<T[]> {
  const out: T[] = [];
  let last = "00000000-0000-0000-0000-000000000000";
  for (;;) {
    let page: T[] | null = null;
    for (let a = 1; a <= 3 && !page; a++) {
      const { data, error } = await filter(db.from("personas").select(cols).eq("set_version", SET).eq("persona_type", "b2c").gt("id", last)).order("id").limit(1000);
      if (!error) page = (data ?? []) as T[];
      else if (a === 3) throw new Error(`read failed: ${error.message}`);
    }
    out.push(...page!);
    if (page!.length < 1000) break;
    last = (page![page!.length - 1] as { id: string }).id;
  }
  return out;
}
const ACTIVE = (q: any) => q.or("pool_status.is.null,pool_status.not.in.(rejected,archived)");

async function opinionHolders(): Promise<Set<string>> {
  const ids = new Set<string>();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from("persona_opinions").select("persona_id").gte("category_id", 1201).lte("category_id", 1299).order("persona_id").range(from, from + 999);
    if (error) throw new Error(`opinions read failed: ${error.message}`);
    for (const r of data ?? []) ids.add(r.persona_id);
    if (!data || data.length < 1000) break;
  }
  return ids;
}

const hash = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967296;
};

// Words that show a field is about buying property
const PROPERTY = /real estate|realty|\bflats?\b|apartment|villa|\bbhk\b|builder|home loan|housing loan|site visit|\brera\b|carpet area|township|under[- ]construction|ready[- ]to[- ]move|investment property|second home|buy(ing)? a (home|house)|house[- ]hunt|property/i;
const TEXT_COLS = ["summary", "shopping", "media_habits", "trusts", "turn_offs", "seasonal"] as const;

function propertyFields(p: Person): { field: string; text: string }[] {
  const out: { field: string; text: string }[] = [];
  for (const c of TEXT_COLS) if (p[c] && PROPERTY.test(String(p[c]))) out.push({ field: c, text: String(p[c]) });
  for (const [k, v] of Object.entries(p.profile ?? {})) if (typeof v === "string" && PROPERTY.test(v)) out.push({ field: `profile.${k}`, text: v });
  return out;
}

// ---------- plan ----------
type Plan = { needs: Record<SectorKey, number>; have: Record<string, number>; keepers: Set<string>; moves: Map<string, SectorKey>; re: Person[]; leftover: Person[] };

async function makePlan(): Promise<Plan> {
  console.log("Reading people…");
  const general = await readAll<{ id: string; primary_sector_id: number | null }>("id, primary_sector_id", (q) => ACTIVE(q).is("industry_pool", null));
  const re = await readAll<Person>(COLS, (q) => ACTIVE(q).eq("industry_pool", RE));
  const holders = await opinionHolders();

  const idToKey = Object.fromEntries(Object.entries(SECTOR_IDS).map(([k, v]) => [v, k]));
  const have: Record<string, number> = {};
  for (const g of general) {
    const k = idToKey[g.primary_sector_id ?? 0] ?? "general";
    have[k] = (have[k] ?? 0) + 1;
  }
  const needs = Object.fromEntries(SECTOR_KEYS.map((s) => [s, Math.max(0, PER_SECTOR - (have[s] ?? 0))])) as Record<SectorKey, number>;

  // Real estate keeps every opinion holder, then a fixed (seeded) set up to PER_SECTOR
  const keepers = new Set(re.filter((p) => holders.has(p.id)).map((p) => p.id));
  const rest = re.filter((p) => !keepers.has(p.id)).sort((a, b) => hash(`keep|${a.id}`) - hash(`keep|${b.id}`));
  for (const p of rest) {
    if (keepers.size >= PER_SECTOR) break;
    keepers.add(p.id);
  }

  // Movers: not kept, living in India (overseas buyers don't fit Indian shopping panels)
  const pool = re.filter((p) => !keepers.has(p.id) && p.tier !== "Overseas");
  const scored = pool.map((p) => {
    const sc = sectorScores(p);
    for (const s of SECTOR_KEYS) {
      if (s === "beauty_personal_care" && p.gender === "F") sc[s] += 0.15;
      if (s === "education" && (p.age ?? 99) < 40) sc[s] += 0.1;
      sc[s] += hash(`${s}|${p.id}`) * 0.05; // fixed tie-break
    }
    return { p, sc };
  });
  const lists = Object.fromEntries(SECTOR_KEYS.map((s) => [s, [...scored].sort((a, b) => b.sc[s] - a.sc[s]).map((x) => x.p.id)])) as Record<SectorKey, string[]>;
  const ptr = Object.fromEntries(SECTOR_KEYS.map((s) => [s, 0])) as Record<SectorKey, number>;
  const left = { ...needs };
  const moves = new Map<string, SectorKey>();
  // Each step, the sector with most people still to fill takes its best unassigned person
  for (;;) {
    const s = SECTOR_KEYS.filter((k) => left[k] > 0).sort((a, b) => left[b] - left[a])[0];
    if (!s) break;
    const list = lists[s];
    while (ptr[s] < list.length && moves.has(list[ptr[s]])) ptr[s]++;
    if (ptr[s] >= list.length) { left[s] = 0; continue; }
    moves.set(list[ptr[s]], s);
    left[s]--;
  }
  const leftover = re.filter((p) => !keepers.has(p.id) && !moves.has(p.id));
  return { needs, have, keepers, moves, re, leftover };
}

function printPlan(pl: Plan) {
  const byId = new Map(pl.re.map((p) => [p.id, p]));
  console.log(`\nReal-estate people active: ${pl.re.length.toLocaleString()} | keep in real estate: ${pl.keepers.size.toLocaleString()} | to move: ${pl.moves.size.toLocaleString()} | to archive after: ${pl.leftover.length.toLocaleString()}`);
  console.log("\nSector                       have   move   after   (moved: women / under 30 / Tier 1)");
  for (const s of SECTOR_KEYS) {
    const ids = [...pl.moves].filter(([, k]) => k === s).map(([id]) => byId.get(id)!);
    const pct = (f: (p: Person) => boolean) => (ids.length ? `${Math.round((ids.filter(f).length * 100) / ids.length)}%` : "-");
    const h = pl.have[s] ?? 0;
    console.log(`${SECTORS[s].label.padEnd(28)} ${String(h).padStart(5)}  ${String(ids.length).padStart(5)}  ${String(h + ids.length).padStart(5)}   ${pct((p) => p.gender === "F")} / ${pct((p) => (p.age ?? 99) < 30)} / ${pct((p) => p.tier === "Tier 1")}`);
  }
  console.log(`${"Real estate".padEnd(28)} ${String(pl.re.length).padStart(5)}      -  ${String(pl.keepers.size).padStart(5)}`);
  const remaining = Math.max(0, CAP_INR - ledger.spentInr);
  const est = pl.moves.size * inrPerPerson();
  console.log(`\nCost so far ${rs(ledger.spentInr)} for ${ledger.moved} people. Estimate for the rest: ${rs(est)} at ${rs(inrPerPerson())}/person${ledger.moved >= 20 ? " (measured)" : " (guess until the pilot)"}. Cap ${rs(CAP_INR)}, left ${rs(remaining)}.`);
  const short = SECTOR_KEYS.filter((s) => pl.needs[s] > [...pl.moves.values()].filter((k) => k === s).length);
  if (short.length) console.log(`⚠ Not enough people to fill: ${short.join(", ")}`);
}

// ---------- the AI call ----------
const NATURE_KEYS = ["who", "stops_for", "scrolls_past", "price", "trusts", "turn_offs", "language", "shops"] as const;

const SYSTEM = `You move existing simulated Indian shoppers from a real-estate test panel into a shopping panel for ONE other sector. Each person stays the same human: same age, city, job, income, family, languages and habits. From now on they are not shown as someone looking to buy property.
For each person write:
1. "sector": their answers to the sector questions. Fully consistent with their income, city, age and habits. Many people only touch this sector lightly; say so honestly. People must not sound alike. Max 15 words each, Indian brands and prices where natural.
2. "nature": a short card on how they behave in an Instagram/Facebook feed. who (age, gender, job, city/tier, money situation, life stage in one line); stops_for (what makes them stop scrolling); scrolls_past (what they ignore); price (budget and price stance); trusts (what makes an ad or brand believable to them); turn_offs; language (languages and script they read comfortably); shops (how and where they buy, COD/UPI, how often). Max 14 words each, specific to this person, never generic.
3. "fixes": for EVERY field listed under FIX for that person, new text for that field that keeps its meaning for everyday life but drops property buying (flats, plots, builders, home loans, site visits, brokers). Same length or shorter. If a field was only about property, write what it would say about their everyday life instead.
Never mention property buying anywhere. Never mention religion, caste, health conditions, politics or sexuality.`;

function schemaFor(s: SectorKey) {
  const keys = SECTOR_QUESTIONS[s].map((q) => q.key);
  const str = { type: "string" };
  return {
    type: "object" as const,
    properties: {
      people: {
        type: "array",
        items: {
          type: "object",
          properties: {
            code: str,
            sector: { type: "object", properties: Object.fromEntries(keys.map((k) => [k, str])), required: keys },
            nature: { type: "object", properties: Object.fromEntries(NATURE_KEYS.map((k) => [k, str])), required: [...NATURE_KEYS] },
            fixes: { type: "array", items: { type: "object", properties: { field: str, text: str }, required: ["field", "text"] } },
          },
          required: ["code", "sector", "nature", "fixes"],
        },
      },
    },
    required: ["people"],
  };
}

function requestFor(s: SectorKey, group: Person[]) {
  const lines = group.map((p) => {
    const line = personaLine({ ...p, phone: null, industry_profile: null });
    const fx = propertyFields(p);
    return `${line}\n  FIX: ${fx.length ? fx.map((f) => `${f.field} = "${f.text}"`).join(" | ") : "(nothing)"}`;
  });
  return {
    model: MODEL,
    max_tokens: 2200 * group.length + 600, // ~13 fields × ~100 chars per person; the first pilot cut off at 900/person
    system: SYSTEM,
    tools: [{ name: "report", description: "Return the moved people.", input_schema: schemaFor(s) }],
    tool_choice: { type: "tool" as const, name: "report" },
    messages: [{ role: "user" as const, content: `SECTOR: ${SECTORS[s].label}\n\nSECTOR QUESTIONS (answer every key)\n${sectorQuestionSpec(s)}\n\nTHE PEOPLE\n${lines.join("\n")}` }],
  };
}

type Reply = { code: string; sector: Record<string, string>; nature: Record<string, string>; fixes: { field: string; text: string }[] };

/** Haiku sometimes returns the people list as a JSON string; accept both shapes. */
function peopleOf(input: unknown): Reply[] {
  let v: unknown = (input as { people?: unknown } | undefined)?.people;
  if (typeof v === "string") { try { v = JSON.parse(v); } catch { return []; } }
  return Array.isArray(v) ? (v as Reply[]) : [];
}

/** Which sector a reply belongs to, from its answer keys (each sector has its own question keys). */
function sectorOfReply(r: Reply): SectorKey | null {
  let best: SectorKey | null = null; let hits = 0;
  for (const s of SECTOR_KEYS) {
    const keys = new Set(SECTOR_QUESTIONS[s].map((q) => q.key));
    const n = Object.keys(r.sector ?? {}).filter((k) => keys.has(k)).length;
    if (n > hits) { hits = n; best = s; }
  }
  return best;
}

async function applyOne(p: Person, s: SectorKey, r: Reply): Promise<boolean> {
  const keys = SECTOR_QUESTIONS[s].map((q) => q.key);
  const answers = Object.fromEntries(keys.filter((k) => r.sector?.[k]).map((k) => [k, String(r.sector[k]).slice(0, 200)]));
  if (Object.keys(answers).length < Math.ceil(keys.length * 0.8)) return false;
  if (!NATURE_KEYS.every((k) => r.nature?.[k])) return false;
  const nature = { v: VERSIONS.nature, ...Object.fromEntries(NATURE_KEYS.map((k) => [k, String(r.nature[k]).slice(0, 160)])) };

  const wanted = propertyFields(p);
  const fixes = new Map((r.fixes ?? []).map((f) => [f.field, String(f.text ?? "").slice(0, 600)]));
  // Any property field the reply skipped: drop the sentences that mention property (no AI cost, ~23% of replies skip one)
  for (const w of wanted) {
    if (!fixes.get(w.field)) {
      const kept = w.text.split(/(?<=[.!?])\s+/).filter((x) => !PROPERTY.test(x)).join(" ").trim();
      // nothing safe left: save the field empty rather than dropping the person (23 Dec)
      fixes.set(w.field, kept.slice(0, 600));
    }
  }

  const profile: Record<string, unknown> = { ...(p.profile ?? {}), nature, [sectorProfileKey(s)]: { ...answers, v: SECTOR_QSET_VERSION } };
  const cols: Record<string, string> = {};
  const old: Record<string, unknown> = {};
  for (const w of wanted) {
    const text = fixes.get(w.field)!;
    old[w.field] = w.text;
    if (w.field.startsWith("profile.")) profile[w.field.slice(8)] = text;
    else cols[w.field] = text;
  }
  old["profile.nature"] = p.profile?.nature ?? null;

  const after = { ...p, ...cols, profile } as Person;
  const sc = sectorScores(after);
  const others = SECTOR_KEYS.filter((k) => k !== s && sc[k] >= SECTOR_RELEVANT_AT).sort((a, b) => sc[b] - sc[a]);
  const relevant = [s, ...others];

  const { error } = await db.from("personas").update({
    ...cols,
    profile,
    industry_pool: null,
    industry_profile: null,
    relevant_sectors: relevant,
    sector_ids: relevant.map((k) => SECTOR_IDS[k]),
    primary_sector_id: SECTOR_IDS[s],
    segment_key: (p.segment_key ?? "").replace(/^re\|/, `${s}|`),
    generated_for: {
      ...(p.generated_for ?? {}),
      moved_from_re: {
        at: new Date().toISOString(), to: s, model: MODEL, old,
        industry_profile: p.industry_profile, relevant_sectors: p.relevant_sectors, sector_ids: p.sector_ids,
        primary_sector_id: p.primary_sector_id, segment_key: p.segment_key,
      },
    },
  }).eq("id", p.id).eq("industry_pool", RE); // only if still a real-estate person
  return !error;
}

// ---------- batches ----------
async function runBatch(items: { p: Person; s: SectorKey }[]) {
  const groups: { s: SectorKey; people: Person[] }[] = [];
  for (const s of SECTOR_KEYS) {
    const ps = items.filter((i) => i.s === s).map((i) => i.p);
    for (let i = 0; i < ps.length; i += PER_CALL) groups.push({ s, people: ps.slice(i, i + PER_CALL) });
  }
  if (!groups.length) return;
  const batch = await anthropic.messages.batches.create({
    requests: groups.map((g, i) => ({ custom_id: `g${i}`, params: requestFor(g.s, g.people) })),
  });
  const entry = { id: batch.id, people: items.length, status: "submitted", at: new Date().toISOString() };
  ledger.batches.push(entry);
  saveLedger();
  console.log(`Batch ${batch.id}: ${items.length} people in ${groups.length} calls. Waiting (usually minutes, up to a few hours)…`);

  let b = batch;
  const t0 = Date.now();
  while (b.processing_status !== "ended") {
    await new Promise((r) => setTimeout(r, 30_000));
    b = await anthropic.messages.batches.retrieve(batch.id);
    const c = b.request_counts;
    console.log(`  ${Math.round((Date.now() - t0) / 60000)} min: ${c.succeeded} done, ${c.errored} errors, ${c.processing} waiting`);
  }

  let cost = 0;
  let moved = 0;
  let failed = 0;
  let cut = 0;
  for await (const res of await anthropic.messages.batches.results(batch.id)) {
    const g = groups[Number(res.custom_id.slice(1))];
    if (res.result.type !== "succeeded") { failed += g.people.length; continue; }
    const m = res.result.message;
    if (m.stop_reason === "max_tokens") cut++;
    cost += costInr(MODEL, m.usage.input_tokens, m.usage.output_tokens) * BATCH_DISCOUNT;
    const block = m.content.find((c) => c.type === "tool_use") as { input?: unknown } | undefined;
    const byCode = new Map(peopleOf(block?.input).map((r) => [r.code, r]));
    const oks = await Promise.all(g.people.map(async (p) => {
      const r = byCode.get(p.code);
      return r ? applyOne(p, g.s, r).catch(() => false) : false;
    }));
    moved += oks.filter(Boolean).length;
    failed += oks.filter((x) => !x).length;
  }
  if (cut) console.log(`⚠ ${cut} calls were cut off (too long); those people stay in real estate.`);
  ledger.spentInr += cost;
  ledger.moved += moved;
  ledger.failed += failed;
  Object.assign(entry, { status: "done", costInr: Math.round(cost * 100) / 100 });
  saveLedger();
  console.log(`✔ Moved ${moved}, failed ${failed} (they stay in real estate and are retried next time). This batch ${rs(cost)} = ${rs(moved ? cost / moved : 0)}/person. Total ${rs(ledger.spentInr)} for ${ledger.moved} people; cap ${rs(CAP_INR)}.`);
}

async function moveSome(limit: number) {
  const pl = await makePlan();
  printPlan(pl);
  const byId = new Map(pl.re.map((p) => [p.id, p]));
  // Interleave sectors so a cut-off still leaves every sector partly filled
  const perSector = SECTOR_KEYS.map((s) => [...pl.moves].filter(([, k]) => k === s).map(([id]) => ({ p: byId.get(id)!, s })));
  const queue: { p: Person; s: SectorKey }[] = [];
  for (let i = 0; queue.length < pl.moves.size; i++) for (const l of perSector) if (l[i]) queue.push(l[i]);
  const todo = queue.slice(0, limit);
  if (!todo.length) return console.log("\nNothing to move.");

  for (let i = 0; i < todo.length; ) {
    const left = CAP_INR - ledger.spentInr;
    const fit = Math.floor(left / (inrPerPerson() * 1.15)); // 15% safety
    const size = Math.min(CHUNK, todo.length - i, fit);
    if (size < PER_CALL) { console.log(`\n⛔ Cap reached: ${rs(ledger.spentInr)} spent of ${rs(CAP_INR)}. Stopping.`); break; }
    await runBatch(todo.slice(i, i + size));
    i += size;
  }
  console.log("\nAfter this step:");
  printPlan(await makePlan());
}

// ---------- archive / undo ----------
async function archive() {
  const pl = await makePlan();
  const unfilled = SECTOR_KEYS.filter((s) => (pl.have[s] ?? 0) < PER_SECTOR);
  if (unfilled.length && !flag("force")) return console.log(`Not archiving yet: still filling ${unfilled.join(", ")}. Run --go first (or add --force).`);
  const ids = pl.re.filter((p) => !pl.keepers.has(p.id)).map((p) => p);
  console.log(`Archiving ${ids.length} real-estate people (keeping ${pl.keepers.size})…`);
  let n = 0;
  for (let i = 0; i < ids.length; i += 25) {
    await Promise.all(ids.slice(i, i + 25).map(async (p) => {
      const { error } = await db.from("personas").update({ pool_status: "archived", generated_for: { ...(p.generated_for ?? {}), archived_from: p.pool_status ?? "active", archived_at: new Date().toISOString() } }).eq("id", p.id);
      if (!error) n++;
    }));
  }
  console.log(`✔ Archived ${n}. Undo with --undo-archive.`);
}

async function undoArchive() {
  const rows = await readAll<Person>("id, pool_status, generated_for", (q) => q.eq("pool_status", "archived").eq("industry_pool", RE).not("generated_for->archived_from", "is", null));
  let n = 0;
  for (const p of rows) {
    const g = { ...(p.generated_for ?? {}) };
    const back = String(g.archived_from ?? "provisional");
    delete g.archived_from;
    delete g.archived_at;
    const { error } = await db.from("personas").update({ pool_status: back, generated_for: g }).eq("id", p.id);
    if (!error) n++;
  }
  console.log(`✔ Restored ${n} archived real-estate people.`);
}

async function undoMoves() {
  const rows = await readAll<Person>(COLS, (q) => q.is("industry_pool", null).not("generated_for->moved_from_re", "is", null));
  let n = 0;
  for (const p of rows) {
    const g = { ...(p.generated_for ?? {}) } as Record<string, any>;
    const m = g.moved_from_re;
    const cols: Record<string, unknown> = {};
    const profile: Record<string, unknown> = { ...(p.profile ?? {}) };
    for (const [f, v] of Object.entries(m.old ?? {})) {
      if (f.startsWith("profile.")) profile[f.slice(8)] = v;
      else cols[f] = v;
    }
    if (profile.nature === null) delete profile.nature;
    delete profile[sectorProfileKey(m.to)];
    delete g.moved_from_re;
    const { error } = await db.from("personas").update({
      ...cols, profile, industry_pool: RE, industry_profile: m.industry_profile, relevant_sectors: m.relevant_sectors,
      sector_ids: m.sector_ids, primary_sector_id: m.primary_sector_id, segment_key: m.segment_key, generated_for: g,
    }).eq("id", p.id);
    if (!error) n++;
  }
  console.log(`✔ Moved ${n} people back to real estate.`);
}

/** Applies a finished batch's saved results without new AI calls. Skips people already moved. */
async function resumeBatch(batchId: string) {
  const pool = await readAll<Person>(COLS, (q) => ACTIVE(q).eq("industry_pool", RE));
  const byCodeAll = new Map(pool.map((p) => [p.code, p]));
  let cost = 0, moved = 0, failed = 0, already = 0, cut = 0;
  for await (const res of await anthropic.messages.batches.results(batchId)) {
    if (res.result.type !== "succeeded") { failed++; continue; }
    const m = res.result.message;
    if (m.stop_reason === "max_tokens") cut++;
    cost += costInr(MODEL, m.usage.input_tokens, m.usage.output_tokens) * BATCH_DISCOUNT;
    const block = m.content.find((c) => c.type === "tool_use") as { input?: unknown } | undefined;
    for (const r of peopleOf(block?.input)) {
      const p = byCodeAll.get(r.code);
      if (!p) { already++; continue; } // not in real estate any more: already moved in an earlier pass
      const s = sectorOfReply(r);
      if (!s) { failed++; continue; }
      (await applyOne(p, s, r).catch(() => false)) ? moved++ : failed++;
    }
  }
  ledger.spentInr += cost;
  ledger.moved += moved;
  ledger.failed += failed;
  ledger.batches.push({ id: batchId, people: moved + failed + already, costInr: Math.round(cost * 100) / 100, status: "resumed", at: new Date().toISOString() });
  saveLedger();
  console.log(`✔ Resumed ${batchId}: moved ${moved}, already moved ${already}, failed ${failed}${cut ? `, ${cut} cut off` : ""}. Batch cost ${rs(cost)}. Total ${rs(ledger.spentInr)} for ${ledger.moved} people; cap ${rs(CAP_INR)}.`);
}

// ---------- main ----------
if (MODE === "resume") await resumeBatch(RESUME_ID!);
else
if (MODE === "plan") printPlan(await makePlan());
else if (MODE === "pilot") await moveSome(PILOT);
else if (MODE === "go") await moveSome(Infinity);
else if (MODE === "archive") await archive();
else if (MODE === "undo-archive") await undoArchive();
else if (MODE === "undo-moves") await undoMoves();
