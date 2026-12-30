/**
 * Pilot: writes opinion banks for N real-estate people (spread across segments) and saves a readable report.
 *
 *   set -a; source .env.local; set +a
 *   npx tsx --conditions=react-server scripts/opinion-pilot.ts [count=50]
 */
import { writeFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { RE_OPINION_CATEGORIES, buildReOpinionBanks, hasOpinions, type OpinionBank, type ReOpinionCategory } from "../src/lib/personas/opinions";
import type { PersonaForPrompt } from "../src/lib/engine/prompts";

const COUNT = Number(process.argv[2] ?? 50);
const OUT = "docs/opinion-bank-real-estate-pilot.md";
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });

type Row = PersonaForPrompt & { id: string; name: string | null; industry_profile: Record<string, unknown> | null };

async function main() {
  const { data, error } = await db.from("personas").select("*").eq("industry_pool", "real_estate").in("pool_status", ["provisional", "active"]).order("code").limit(3000);
  if (error) throw error;
  const rows = (data ?? []) as Row[];
  // Spread across segment × tier so the pilot isn't 50 copies of the commonest buyer
  const groups = new Map<string, Row[]>();
  for (const r of rows) {
    const k = `${r.industry_profile?.segment ?? "?"}|${r.tier ?? "?"}`;
    groups.set(k, [...(groups.get(k) ?? []), r]);
  }
  const picked: Row[] = [];
  const lists = [...groups.values()];
  for (let i = 0; picked.length < COUNT && lists.some((l) => l.length > i); i++) for (const l of lists) if (l[i] && picked.length < COUNT) picked.push(l[i]);

  const res = await buildReOpinionBanks(picked, Math.ceil(COUNT / 5));
  console.log(`built ${res.done}/${picked.length} · ₹${res.costInr.toFixed(2)} · failed: ${res.failed.join(", ") || "none"}`);

  const cats = Object.keys(RE_OPINION_CATEGORIES) as ReOpinionCategory[];
  const withBank = picked.filter((p) => hasOpinions(p.profile)).length;
  const md = [
    `# Real-estate opinion bank: pilot (${withBank} people)`,
    ``,
    `Each person's opinions are written once from their existing profile and saved on them (\`profile.opinions\`, opinions-0.3). Runs don't use them yet.`,
    ``,
    ...picked.filter((p) => hasOpinions(p.profile)).flatMap((p) => {
      const ip = p.industry_profile ?? {};
      const o = p.profile!.opinions as OpinionBank;
      return [
        `## ${p.code}: ${p.age}${p.gender}, ${p.occupation}, ${p.city} (${p.tier}), ${p.income}/month`,
        `*${ip.segment ?? ""} · ${ip.intent ?? ""} · budget ~₹${ip.budget_inr_lakh ?? "?"} lakh · ${ip.configuration ?? ""} · ${ip.funnel_stage ?? ""}*`,
        ``,
        ...cats.map((c) => `- **${c.replace(/_/g, " ")}:** ${o[c].join(" / ")}`),
        ``,
      ];
    }),
  ].join("\n");
  writeFileSync(OUT, md);
  console.log(`report: ${OUT}`);
}

main().then(() => process.exit(0)).catch((e) => {
  console.error(e);
  process.exit(1);
});
