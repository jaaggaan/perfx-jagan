import "server-only";
import { MODELS } from "@/lib/config";
import { callClaudeStructured } from "./claude";
import type { PerfItem } from "@/lib/performance";

export const INSIGHT_SYSTEM = `You are a senior Indian performance marketer reviewing a brand's past Meta ads.
You get campaigns, ad sets and ads with spend (₹), impressions, link clicks, CTR, results, result type, cost per result and ROAS,
plus creative tags for ads where we have them. Work out what worked, what didn't, and why. Rules:
- Use only the numbers given. Never invent data. Skip lines too small to trust (< ₹2,000 spend or < 1,000 impressions).
- Compare like with like: don't compare cost per result across different result types (purchases vs reach vs leads).
- Look for patterns across names and tags: format, language, offer, angle, audience words in names, season/dates.
- WRITE LIKE A DASHBOARD, NOT AN ESSAY. Very short phrases, no filler, no repeating numbers the card already shows.
Call the report tool with:
{"headline": "max 12 words, the single biggest lesson",
 "findings": [{"title": "max 6 words", "stat": "the one number that proves it, e.g. 'ROAS 3.7 vs 1.2' (max 18 chars)", "detail": "max 14 words", "confidence": "high|medium|low"}],
 "winners": [{"name": "exact name from the data, without the '(in …)' part", "why": "max 8 words"}],
 "losers": [{"name": "exact name from the data, without the '(in …)' part", "why": "max 8 words"}],
 "recommendations": ["an action, max 10 words, starting with a verb"],
 "tests": ["an A vs B idea to simulate next, max 12 words"]}
3–6 findings, up to 3 winners, up to 3 losers, 3–4 recommendations, 3 tests.`;

const fmt = (x: number | null, d = 0) => (x === null ? "–" : x.toLocaleString("en-IN", { maximumFractionDigits: d }));

export async function analysePerformance(input: { brand: string; category: string | null; items: PerfItem[]; tags: Map<string, Record<string, string>> }) {
  const lines = input.items
    .sort((a, b) => b.spend - a.spend)
    .slice(0, 80)
    .map((x) => {
      const tags = x.creativeId ? input.tags.get(x.creativeId) : null;
      const t = tags ? Object.entries(tags).filter(([, v]) => v).map(([k, v]) => `${k}=${v}`).join(", ") : "";
      return `[${x.level}] ${x.name}${x.parent ? ` (in ${x.parent})` : ""} | ₹${fmt(x.spend)} | impr ${fmt(x.impressions)} | clicks ${fmt(x.clicks)} | CTR ${x.ctr === null ? "–" : x.ctr.toFixed(2) + "%"} | ${fmt(x.results)} ${x.resultType ?? "results"} | ₹/result ${fmt(x.cpr)} | ROAS ${x.roas === null ? "–" : x.roas.toFixed(2)} | ${x.from ?? "?"}→${x.to ?? "?"}${t ? ` | tags: ${t}` : ""}`;
    });
  const prompt = `Brand: ${input.brand} (${input.category ?? "category not given"})\n${lines.length} lines, biggest spend first:\n${lines.join("\n")}`;
  const str = { type: "string" };
  const named = { type: "array", items: { type: "object", properties: { name: str, why: str }, required: ["name", "why"] } };
  const res = await callClaudeStructured<Record<string, unknown>>({
    model: MODELS.diagnosis,
    system: INSIGHT_SYSTEM,
    content: prompt,
    maxTokens: 3000,
    schema: {
      type: "object",
      properties: {
        headline: str,
        findings: { type: "array", items: { type: "object", properties: { title: str, stat: str, detail: str, confidence: { type: "string", enum: ["high", "medium", "low"] } }, required: ["title", "stat", "detail", "confidence"] } },
        winners: named,
        losers: named,
        recommendations: { type: "array", items: str },
        tests: { type: "array", items: str },
      },
      required: ["headline", "findings", "winners", "losers", "recommendations", "tests"],
    },
  });
  return { content: res.data, model: MODELS.diagnosis, rowsUsed: lines.length };
}
