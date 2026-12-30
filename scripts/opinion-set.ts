/**
 * Builds the real-estate opinion set: SET_SIZE people spread evenly across segment × tier, opinion banks written on
 * MODELS.nature (Haiku 5.5). Already-banked people (the pilot) count toward the set. Safe to re-run: people who
 * already have a bank are skipped, failures are retried by running it again.
 * The set is marked by its rows in persona_opinions (category 1201 = location), so no schema change is needed.
 *
 *   set -a; source .env.local; set +a
 *   npx tsx --conditions=react-server scripts/opinion-set.ts [size=1000]
 */
import { createClient } from "@supabase/supabase-js";
import { buildReOpinionBanks, hasOpinions } from "../src/lib/personas/opinions";
import type { PersonaForPrompt } from "../src/lib/engine/prompts";

const SIZE = Number(process.argv[2] ?? 1000);
const CANDIDATES = 3000; // scan this many real-estate ids, then pick from them (no full-pool scan)
const CHUNK = 25; // people per sequential chunk (5 parallel calls): small so progress shows and a stall is cheap
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });

type Row = PersonaForPrompt & { id: string; industry_profile: Record<string, unknown> | null };

/** Light pass: ids, tier and segment only (cheap). Full rows are fetched later, only for the people chosen. */
async function lightRealEstate(): Promise<{ id: string; tier: string | null; segment: string }[]> {
  const out: { id: string; tier: string | null; segment: string }[] = [];
  let after = "00000000-0000-0000-0000-000000000000";
  for (;;) {
    const { data, error } = await db
      .from("personas")
      .select("id, tier, industry_profile")
      .eq("industry_pool", "real_estate")
      .in("pool_status", ["provisional", "active"])
      .gt("id", after)
      .order("id")
      .limit(1000);
    if (error) throw error;
    if (!data?.length) break;
    for (const r of data) out.push({ id: r.id, tier: r.tier, segment: String((r.industry_profile as any)?.segment ?? "?") });
    after = data[data.length - 1].id;
    console.log(`scanned ${out.length}`);
    // Enough candidates to pick SIZE evenly across segment × tier: stop scanning here
    if (data.length < 1000 || out.length >= CANDIDATES) break;
  }
  return out;
}

async function fullRows(ids: string[]): Promise<Row[]> {
  const out: Row[] = [];
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await db.from("personas").select("*").in("id", ids.slice(i, i + 100));
    if (error) throw error;
    out.push(...((data ?? []) as Row[]));
  }
  return out;
}

async function main() {
  const rows = await lightRealEstate();
  console.log(`real-estate pool: ${rows.length}`);
  const banked = new Set((await db.from("persona_opinions").select("persona_id").eq("category_id", 1201)).data?.map((r) => r.persona_id) ?? []);

  // Already banked (the pilot and any earlier set) count toward SIZE, then fill evenly: round-robin across segment × tier
  const picked: string[] = [...banked].slice(0, SIZE);
  const taken = new Set(picked);
  const groups = new Map<string, typeof rows>();
  for (const r of rows) {
    if (taken.has(r.id)) continue;
    const k = `${r.segment}|${r.tier ?? "?"}`;
    groups.set(k, [...(groups.get(k) ?? []), r]);
  }
  const lists = [...groups.values()];
  for (let i = 0; picked.length < SIZE && lists.some((l) => l.length > i); i++) {
    for (const l of lists) if (l[i] && picked.length < SIZE) picked.push(l[i].id);
  }
  console.log(`set: ${picked.length} people (${banked.size} already banked, ${groups.size} segment×tier groups)`);
  const people = await fullRows(picked);
  console.log(`loaded ${people.length} full rows`);

  const todo = people.filter((p) => !hasOpinions(p.profile));
  let done = 0;
  let cost = 0;
  const failed: string[] = [];
  for (let i = 0; i < todo.length; i += CHUNK) {
    const chunk = todo.slice(i, i + CHUNK);
    const res = await buildReOpinionBanks(chunk, Math.ceil(chunk.length / 5));
    done += res.done;
    cost += res.costInr;
    failed.push(...res.failed);
    console.log(`chunk ${i / CHUNK + 1}: ${done}/${todo.length} done · ₹${cost.toFixed(2)} · failed so far ${failed.length}`);
  }
  console.log(`finished: ${done} new banks, ₹${cost.toFixed(2)}, failed: ${failed.length ? failed.join(", ") : "none"}`);
}

main().then(() => process.exit(0)).catch((e) => {
  console.error(e);
  process.exit(1);
});
