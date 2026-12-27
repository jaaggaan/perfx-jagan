/**
 * Persona workbook split by sector (9 Dec 2026). Shared by the offline script
 * (scripts/persona-sheet-by-sector.ts, from the master Excel) and the admin export
 * (/api/admin/persona-sheet, live from the personas table). No server-only imports, so both can use it.
 *
 * Writes with exceljs' streaming writer: the real-estate pool alone is ~28,000 rows.
 */
import ExcelJS from "exceljs";
import type { Writable } from "node:stream";
import { GENERATE_BATCH, GENERATE_CALLS_PER_STEP, MAX_GENERATED_PER_RUN } from "@/lib/config";
import { SECTORS, SECTOR_KEYS, SECTOR_QUESTIONS, SECTOR_RELEVANT_AT, SECTOR_RELEVANT_SHARE, sectorProfileKey, sectorScores, signalText, type SectorDef, type SectorKey } from "./sectors";

/**
 * Values that live as private constants in server-only files (builder.ts, topup.ts), copied here so the
 * workbook can be built outside the server. The offline script checks them against the source files and
 * fails if they drift.
 */
export const MIRRORED_CONSTANTS = {
  DUPLICATE_SIMILARITY: { value: 0.93, file: "src/lib/personas/builder.ts" },
  MAX_PER_DAY: { value: 600, file: "src/lib/personas/topup.ts" },
  MAX_PER_NIGHT: { value: 600, file: "src/lib/personas/topup.ts" },
} as const;

/** The real-estate facts shown on the Real estate tab (the fixed facts; the answers stay in the full sheet). */
export const RE_KEY_COLUMNS = ["segment", "intent", "purpose", "property_type", "configuration", "budget_band", "budget_inr_lakh", "stage_pref", "funding", "buying_horizon", "funnel_stage", "home_base", "nri_country", "decision_unit"] as const;

/** One person, in the shape both sources map into. */
export type SheetPerson = {
  code: string;
  name: string;
  age: number | null;
  gender: string | null;
  city: string | null;
  tier: string | null;
  income: string | null;
  summary: string | null;
  meta_interests: string[];
  shopping: string | null;
  /** Question-set answers (and, from the DB, sector_<key> answers and nature). */
  profile: Record<string, unknown>;
  /** Real-estate facts and answers, keys without the re_ prefix. */
  re: Record<string, unknown> | null;
  industry_pool: string | null;
  built: { segment: string | null; sector: string | null; runId: string | null; date: string | null } | null;
};

const wordHit = (text: string, kw: string) => {
  // Same rule as sectors.ts: whole word for short keywords, substring for phrases and brands
  if (kw.length <= 3) return new RegExp(`(^|[^a-z])${kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z]|$)`).test(text);
  return text.includes(kw);
};

/** Which signals made a sector score: the matching Meta interest, then keywords (strong ones plain, soft ones marked "(soft)"). */
function matchingSignals(p: SheetPerson, sector: SectorKey, text: ReturnType<typeof signalText>) {
  const def: SectorDef = SECTORS[sector];
  const out: string[] = [];
  const interests = new Set(p.meta_interests);
  for (const i of def.interests) if (interests.has(i)) out.push(`interest: ${i}`);
  for (const kw of def.keywords) {
    if (wordHit(text.strong, kw)) out.push(kw);
    else if (wordHit(text.soft, kw)) out.push(`${kw} (soft)`);
  }
  return out.join(", ");
}

const str = (v: unknown): string => {
  if (v === null || v === undefined) return "";
  if (Array.isArray(v)) return v.map(str).join("; ");
  if (typeof v === "object") {
    return Object.entries(v as Record<string, unknown>)
      .filter(([k]) => k !== "v")
      .map(([k, x]) => `${k}: ${str(x)}`)
      .join("; ");
  }
  return String(v);
};

type Scored = { p: SheetPerson; scores: Record<SectorKey, number>; text: ReturnType<typeof signalText> };

export type SheetSummary = {
  general: number;
  realEstate: number;
  noStrongSector: number;
  bySector: { key: SectorKey; label: string; count: number; share: number }[];
  built: number;
};

const HEADER_FILL: ExcelJS.Fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEEF2FF" } };

function addSheet(wb: ExcelJS.stream.xlsx.WorkbookWriter, name: string, columns: { header: string; width: number }[], headerRow = 1) {
  const ws = wb.addWorksheet(name.slice(0, 31), { views: [{ state: "frozen", ySplit: headerRow }] });
  ws.columns = columns.map((c) => ({ header: c.header, width: c.width }));
  const head = ws.getRow(1);
  head.font = { bold: true };
  head.fill = HEADER_FILL;
  head.alignment = { vertical: "top", wrapText: true };
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: columns.length } };
  return ws;
}

const BASE_COLS = [
  { header: "code", width: 14 },
  { header: "name", width: 22 },
  { header: "age", width: 6 },
  { header: "gender", width: 8 },
  { header: "city", width: 16 },
  { header: "tier", width: 9 },
  { header: "income", width: 10 },
];
const baseCells = (p: SheetPerson) => [p.code, p.name, p.age ?? "", p.gender ?? "", p.city ?? "", p.tier ?? "", p.income ?? ""];

/**
 * Builds the workbook into `stream` (a file or an HTTP response). `source` says where the data came from,
 * shown on the Read me tab.
 */
export async function writeSectorWorkbook(people: SheetPerson[], stream: Writable, source: string): Promise<SheetSummary> {
  const general: Scored[] = [];
  const realEstate: { p: SheetPerson; sectors: string }[] = [];
  for (const p of people) {
    const text = signalText(p);
    const scores = sectorScores(p, text);
    if (p.industry_pool) {
      const hits = SECTOR_KEYS.filter((k) => scores[k] >= SECTOR_RELEVANT_AT).map((k) => SECTORS[k].label);
      realEstate.push({ p, sectors: hits.join(", ") });
    } else general.push({ p, scores, text });
  }
  const bySector = SECTOR_KEYS.map((key) => {
    const count = general.filter((g) => g.scores[key] >= SECTOR_RELEVANT_AT).length;
    return { key, label: SECTORS[key].label, count, share: general.length ? count / general.length : 0 };
  });
  const noStrong = general.filter((g) => SECTOR_KEYS.every((k) => g.scores[k] < SECTOR_RELEVANT_AT));
  const built = people.filter((p) => p.built);
  const summary: SheetSummary = { general: general.length, realEstate: realEstate.length, noStrongSector: noStrong.length, bySector, built: built.length };

  const wb = new ExcelJS.stream.xlsx.WorkbookWriter({ stream, useStyles: true, useSharedStrings: false });
  wb.creator = "PerfX";
  wb.created = new Date();

  // ── Read me ──
  {
    const ws = wb.addWorksheet("Read me");
    ws.columns = [{ width: 34 }, { width: 14 }, { width: 12 }, { width: 90 }];
    const line = (cells: (string | number)[], opts: { bold?: boolean; size?: number; pct?: boolean } = {}) => {
      const r = ws.addRow(cells);
      if (opts.bold || opts.size) r.font = { bold: opts.bold, size: opts.size };
      if (opts.pct) r.getCell(3).numFmt = "0.0%";
      r.alignment = { vertical: "top", wrapText: true };
      r.commit();
    };
    line(["PerfX persona sheet, split by sector"], { bold: true, size: 14 });
    line([`Built ${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC from ${source}.`]);
    line([]);
    line(["How a sector score is worked out (src/lib/personas/sectors.ts, sectorScores)"], { bold: true });
    for (const t of [
      "Each person gets a score from 0 to 1 for every sector. No AI call: it reads data the person already has.",
      "Meta interest: +0.3 if one of the person's Meta interests is one the sector usually sits under (e.g. Fashion → Shopping and fashion).",
      "Strong signals: keywords found in what the person buys or searches for (shopping, categories, brands_liked, recent_signals, order_pattern). Each distinct keyword counts 1.",
      "Soft signals: keywords found in what they watch, follow or hope for (interests, feed_profile, content_genres, creators_followed, aspirations, job_to_be_done). Each counts 0.5.",
      "Keywords add up to 0.7 (3 hits = full). Score = interest part + 0.7 × min(1, hits ÷ 3).",
      `A person counts as relevant to a sector at ${SECTOR_RELEVANT_AT} or more (SECTOR_RELEVANT_AT). So an interest alone (0.3) is not enough; interest + one bought-category keyword (0.53), or two bought-category keywords (0.47), is.`,
      "One person can appear in several sector tabs: a homemaker who buys sarees and kitchen things counts for Fashion and for Home & kitchen.",
      `In a sector run, ${Math.round(SECTOR_RELEVANT_SHARE * 100)}% of the people come from those relevant to the sector (SECTOR_RELEVANT_SHARE); the rest from the wider target, because Meta also shows ads to people outside the category.`,
      "Real estate is its own pool (industry_pool = real_estate), not a sector of the general pool. Its people are on the Real estate tab only; the 'Sectors ≥ threshold' column there shows which general sectors they would also count for.",
      "'Matching signals' lists what hit: interest: … for the Meta interest, plain keywords for strong signals, (soft) for soft ones.",
      "The sector question columns and 'Nature card' are filled when a person is picked for a run in that sector or built for it; blank means not asked yet.",
    ])
      line(["", "", "", t]);
    line([]);
    line(["Counts (general pool)"], { bold: true });
    line(["Sector", "People", "Share of pool"], { bold: true });
    for (const s of [...bySector].sort((a, b) => b.count - a.count)) line([s.label, s.count, s.share], { pct: true });
    line([`No strong sector (below ${SECTOR_RELEVANT_AT} in every sector)`, noStrong.length, general.length ? noStrong.length / general.length : 0], { pct: true });
    line(["General pool, total", general.length]);
    line(["Real-estate pool, total", realEstate.length]);
    line(["Built by the adaptive agents", built.length]);
    line([]);
    line(["Shares add up to more than 100% because one person can count for several sectors."]);
    await ws.commit();
  }

  // ── One tab per sector ──
  for (const key of SECTOR_KEYS) {
    const qs = SECTOR_QUESTIONS[key];
    const ws = addSheet(wb, SECTORS[key].label.replace(/[\\/?*[\]:]/g, "-"), [
      ...BASE_COLS,
      { header: "sector score", width: 9 },
      { header: "matching signals", width: 40 },
      ...qs.map((q) => ({ header: q.question, width: 28 })),
      { header: "Nature card", width: 30 },
      { header: "summary", width: 80 },
    ]);
    const rows = general.filter((g) => g.scores[key] >= SECTOR_RELEVANT_AT).sort((a, b) => b.scores[key] - a.scores[key] || a.p.code.localeCompare(b.p.code));
    for (const g of rows) {
      const answers = (g.p.profile[sectorProfileKey(key)] ?? {}) as Record<string, unknown>;
      ws.addRow([...baseCells(g.p), g.scores[key], matchingSignals(g.p, key, g.text), ...qs.map((q) => str(answers[q.key])), str(g.p.profile.nature), g.p.summary ?? ""]).commit();
    }
    await ws.commit();
  }

  // ── Real estate ──
  {
    const ws = addSheet(wb, "Real estate", [...BASE_COLS, { header: "summary", width: 80 }, ...RE_KEY_COLUMNS.map((k) => ({ header: `re_${k}`, width: 16 })), { header: `Sectors ≥ ${SECTOR_RELEVANT_AT}`, width: 30 }]);
    for (const { p, sectors } of realEstate) ws.addRow([...baseCells(p), p.summary ?? "", ...RE_KEY_COLUMNS.map((k) => str(p.re?.[k])), sectors]).commit();
    await ws.commit();
  }

  // ── General (no strong sector) ──
  {
    const ws = addSheet(wb, "General (no strong sector)", [...BASE_COLS, { header: "best sector", width: 22 }, { header: "best score", width: 9 }, { header: "meta_interests", width: 36 }, { header: "summary", width: 80 }]);
    for (const g of noStrong) {
      const best = [...SECTOR_KEYS].sort((a, b) => g.scores[b] - g.scores[a])[0];
      ws.addRow([...baseCells(g.p), g.scores[best] > 0 ? SECTORS[best].label : "", g.scores[best], g.p.meta_interests.join("; "), g.p.summary ?? ""]).commit();
    }
    await ws.commit();
  }

  // ── Adaptive agents ──
  {
    const ws = wb.addWorksheet("Adaptive agents", { views: [{ state: "frozen", ySplit: 2 }] });
    ws.columns = [{ width: 30 }, { width: 70 }, { width: 40 }, { width: 20 }, { width: 18 }];
    const add = (cells: (string | number)[], bold = false) => {
      const r = ws.addRow(cells);
      if (bold) {
        r.font = { bold: true };
        r.fill = HEADER_FILL;
      }
      r.alignment = { vertical: "top", wrapText: true };
      r.commit();
    };
    const perStep = GENERATE_BATCH * GENERATE_CALLS_PER_STEP;
    add(["Adaptive agents: when PerfX builds new people, and with what limits"], true);
    add(["Rule", "What happens", "Where in the code"], true);
    const rules: [string, string, string][] = [
      ["Trigger (any run)", "Fewer people match the run's audience than it needs → build the shortfall.", "run.ts prepareClaimed"],
      ["Trigger (sector run)", `Fewer people relevant to the run's sector (score ≥ ${SECTOR_RELEVANT_AT}) than ${Math.round(SECTOR_RELEVANT_SHARE * 100)}% of the people needed → build sector shoppers for the gap. They stay in the pool for later runs.`, "run.ts prepareClaimed; SECTOR_RELEVANT_SHARE, SECTOR_RELEVANT_AT (sectors.ts)"],
      ["People per build call", `${GENERATE_BATCH} people per AI call (keeps each call well under the 60 s function limit).`, "GENERATE_BATCH (config.ts)"],
      ["Calls per step", `${GENERATE_CALLS_PER_STEP} calls per step, so at most ${perStep} new people per step.`, "GENERATE_CALLS_PER_STEP (config.ts)"],
      ["Per run", `At most ${MAX_GENERATED_PER_RUN} people built for one run (and only while the run is under its cost cap).`, "MAX_GENERATED_PER_RUN (config.ts)"],
      ["Per day (background)", `At most ${MIRRORED_CONSTANTS.MAX_PER_DAY.value} people built by the background agent in any rolling 24 hours, seeds included; at most ${MIRRORED_CONSTANTS.MAX_PER_NIGHT.value} per night.`, "MAX_PER_DAY, MAX_PER_NIGHT (topup.ts)"],
      ["Duplicate gate", `A new person whose embedding is more than ${MIRRORED_CONSTANTS.DUPLICATE_SIMILARITY.value} cosine-similar to an existing person (or another new one) is dropped.`, "DUPLICATE_SIMILARITY (builder.ts)"],
      ["What a built person gets", "Demographics drawn to match the segment (age, gender, tier, city from the data skeleton); for a sector run, a shopper interest in that sector; the full question set; the sector's answers (profile.sector_<key>); a nature card when available.", "builder.ts buildPersonas; skeleton.ts; sector-enrich.ts"],
      ["Nightly top-up", "Every run records its segment in segment_demand. Between 1am and 6am IST the agent builds people for the most-requested segments that are still thin, so the next day's runs find them ready. Kill switch: PERFX_TOPUP_OFF=1.", "topup.ts nightlyTopUpTick; segment_demand table"],
    ];
    for (const r of rules) add(r);
    add([]);
    add([`Built people (${built.length})`], true);
    add(["code", "built for segment", "sector", "run id", "date"], true);
    const listHeader = 2 + rules.length + 3;
    ws.autoFilter = { from: { row: listHeader, column: 1 }, to: { row: listHeader, column: 5 } };
    for (const p of built) add([p.code, p.built?.segment ?? "", p.built?.sector ? (SECTORS[p.built.sector as SectorKey]?.label ?? p.built.sector) : "", p.built?.runId ?? "", p.built?.date?.slice(0, 10) ?? ""]);
    await ws.commit();
  }

  await wb.commit();
  return summary;
}
