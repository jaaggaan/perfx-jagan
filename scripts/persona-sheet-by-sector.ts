/**
 * Offline: the master persona Excel → a workbook split by sector (+ Real estate, General, Adaptive agents).
 *
 *   npx tsx scripts/persona-sheet-by-sector.ts [input.xlsx] [output.xlsx]
 *
 * The input is only read (streamed), never written. Same workbook as the admin export
 * (/api/admin/persona-sheet); the shared code is src/lib/personas/sector-sheet.ts.
 */
import ExcelJS from "exceljs";
import { createWriteStream, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { once } from "node:events";
import { MIRRORED_CONSTANTS, writeSectorWorkbook, type SheetPerson } from "../src/lib/personas/sector-sheet";

const INPUT = process.argv[2] ?? "/Users/user/Downloads/PerfX _ Persona Sheet .xlsx";
const OUTPUT = process.argv[3] ?? "/Users/user/Desktop/PerfX Persona Sheet - by sector.xlsx";
const TABS = { "Audience Pool": null, "Real Estate Personas": "real_estate" } as Record<string, string | null>;

/** Fails if a constant copied into sector-sheet.ts no longer matches its source file. */
function checkMirroredConstants() {
  for (const [name, { value, file }] of Object.entries(MIRRORED_CONSTANTS)) {
    const src = readFileSync(resolve(__dirname, "..", file), "utf8");
    const m = src.match(new RegExp(`const ${name}\\s*=\\s*([0-9._]+)`));
    if (!m) throw new Error(`${name} not found in ${file}`);
    if (Number(m[1].replace(/_/g, "")) !== value) throw new Error(`${name} is ${m[1]} in ${file} but ${value} in sector-sheet.ts: update MIRRORED_CONSTANTS`);
  }
}

const text = (v: ExcelJS.CellValue): string => {
  if (v === null || v === undefined) return "";
  if (typeof v === "object") {
    if ("richText" in v) return v.richText.map((t) => t.text).join("");
    if ("text" in v) return String(v.text);
    if ("result" in v) return String(v.result ?? "");
    if (v instanceof Date) return v.toISOString();
  }
  return String(v);
};

function toPerson(row: Record<string, string>, pool: string | null): SheetPerson {
  const profile: Record<string, unknown> = {};
  const re: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row)) {
    if (!v) continue;
    if (k.startsWith("re_")) re[k.slice(3)] = v;
    else profile[k] = v;
  }
  const age = Number(row.age);
  return {
    code: row.code,
    name: row.name,
    age: Number.isFinite(age) && row.age ? age : null,
    gender: row.gender || null,
    city: row.city || null,
    tier: row.tier || null,
    income: row.income || (row.income_month_inr ? `₹${Math.round(Number(row.income_month_inr) / 1000)}K` : null),
    summary: row.summary || null,
    meta_interests: (row.meta_interests ?? "").split(/;\s*/).map((s) => s.trim()).filter(Boolean),
    shopping: row.shopping || null,
    profile,
    re: pool ? re : null,
    industry_pool: pool,
    // Every row in the master sheet is AI-built (origin = generated), but the sheet has no run id, so it can't
    // tell run builds apart from the starter pool: the Built people list stays empty here (the admin export fills it)
    built: null,
  };
}

async function main() {
  checkMirroredConstants();
  const before = statSync(INPUT).mtimeMs;
  const people: SheetPerson[] = [];
  const reader = new ExcelJS.stream.xlsx.WorkbookReader(INPUT, { worksheets: "emit", sharedStrings: "cache", hyperlinks: "ignore", styles: "ignore" });
  for await (const ws of reader) {
    const name = (ws as unknown as { name: string }).name;
    if (!(name in TABS)) {
      for await (const _row of ws) void _row; // drain
      continue;
    }
    let header: string[] = [];
    let n = 0;
    for await (const row of ws) {
      const vals = (row.values as ExcelJS.CellValue[]).slice(1).map(text);
      if (!header.length) {
        header = vals.map((h) => h.trim());
        continue;
      }
      const rec: Record<string, string> = {};
      header.forEach((h, i) => (rec[h] = (vals[i] ?? "").trim()));
      if (!rec.code) continue;
      people.push(toPerson(rec, TABS[name]));
      n++;
    }
    console.log(`${name}: ${n} people`);
  }

  const out = createWriteStream(OUTPUT);
  const done = once(out, "finish");
  const s = await writeSectorWorkbook(people, out, `the master Excel (${INPUT.split("/").pop()}, tabs Audience Pool + Real Estate Personas)`);
  await done;

  console.log(`\nGeneral pool ${s.general} · real estate ${s.realEstate} · built ${s.built}`);
  for (const x of [...s.bySector].sort((a, b) => b.count - a.count)) console.log(`  ${x.label.padEnd(26)} ${String(x.count).padStart(5)}  ${(x.share * 100).toFixed(1)}%`);
  console.log(`  ${"No strong sector".padEnd(26)} ${String(s.noStrongSector).padStart(5)}  ${((s.noStrongSector / s.general) * 100).toFixed(1)}%`);
  const after = statSync(INPUT).mtimeMs;
  console.log(`\nWrote ${OUTPUT}\nInput modified time ${after === before ? "unchanged" : "CHANGED"} (${new Date(after).toString()})`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
