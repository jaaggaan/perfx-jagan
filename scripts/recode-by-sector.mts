/**
 * Renames general-pool people (set test-v2, b2c, industry_pool null) to sector codes: <PREFIX>-<serial>,
 * numbered per primary sector in the order of their current code. Old code kept in generated_for.old_code.
 * Real-estate pool keeps RE-. Rerunnable: people who already have a sector code are skipped, new ones continue the serial.
 *   node --env-file=.env.local --experimental-strip-types scripts/recode-by-sector.mts [--apply]
 */
import { createClient } from "@supabase/supabase-js";
import fs from "fs";
const APPLY = process.argv.includes("--apply");
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
const SET = process.env.PERFX_PERSONA_SET ?? "test-v2";
export const SECTOR_PREFIX: Record<number, string> = { 0: "GE", 1: "FA", 2: "BP", 3: "FM", 4: "FB", 5: "EL", 6: "HK", 7: "HF", 8: "ED", 9: "FI", 10: "TR", 11: "AU" };
const NEW = /^(GE|FA|BP|FM|FB|EL|HK|HF|ED|FI|TR|AU)-\d{4,}$/;
type Row = { id: string; code: string; primary_sector_id: number | null; generated_for: Record<string, unknown> | null };
const rows: Row[] = [];
for (let from = 0; ; from += 1000) {
  let r: any;
  for (let t = 0; t < 4; t++) { r = await db.from("personas").select("id,code,primary_sector_id,generated_for").eq("set_version", SET).eq("persona_type", "b2c").is("industry_pool", null).order("id").range(from, from + 999); if (!r.error) break; }
  if (r.error) throw new Error(r.error.message);
  rows.push(...r.data); if (r.data.length < 1000) break;
}
const next: Record<string, number> = {};
for (const r of rows) if (NEW.test(r.code)) { const [p, n] = r.code.split("-"); next[p] = Math.max(next[p] ?? 0, Number(n)); }
const todo = rows.filter((r) => !NEW.test(r.code)).sort((a, b) => a.code.localeCompare(b.code));
const plan = todo.map((r) => { const p = SECTOR_PREFIX[r.primary_sector_id ?? 0] ?? "GE"; next[p] = (next[p] ?? 0) + 1; return { id: r.id, old: r.code, code: `${p}-${String(next[p]).padStart(4, "0")}`, gf: r.generated_for }; });
const by: Record<string, number> = {}; for (const x of plan) { const p = x.code.slice(0, 2); by[p] = (by[p] ?? 0) + 1; }
console.log("general-pool rows", rows.length, "| to rename", plan.length, "| by prefix", by);
console.log("sample", plan.slice(0, 5).map((x) => `${x.old} -> ${x.code}`).join(", "));
fs.writeFileSync("scripts/out/recode-ledger.json", JSON.stringify(plan.map(({ id, old, code }) => ({ id, old, code }))));
if (!APPLY) { console.log("dry run only; ledger at scripts/out/recode-ledger.json"); process.exit(0); }
let ok = 0, fail = 0; const q = [...plan];
await Promise.all(Array.from({ length: 16 }, async () => {
  while (q.length) {
    const x = q.shift()!;
    let e: any;
    for (let t = 0; t < 3; t++) { ({ error: e } = await db.from("personas").update({ code: x.code, generated_for: { ...(x.gf ?? {}), old_code: x.old } }).eq("id", x.id)); if (!e) break; }
    if (e) { fail++; if (fail < 5) console.log("fail", x.old, e.message); } else ok++;
    if ((ok + fail) % 2000 === 0) console.log("progress", ok + fail);
  }
}));
console.log("renamed", ok, "failed", fail);
