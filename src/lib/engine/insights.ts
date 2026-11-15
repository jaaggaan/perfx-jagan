import "server-only";
import { MODELS } from "@/lib/config";
import { callClaudeStructured } from "./claude";
import type { PerfItem } from "@/lib/performance";

export const INSIGHT_SYSTEM = `You are a senior Indian performance marketer reviewing a brand's past Meta ads.
You get campaigns, ad sets and ads with spend (₹), impressions, link clicks, CTR, results, result type, cost per result and ROAS,
plus creative tags for ads where we have them. Work out what worked, what didn't, and why. Rules:
- Use only the numbers given. Quote them (₹, %, ×). Never invent data. Say when a sample is too small to trust (e.g. < ₹2,000 spend or < 1,000 impressions).
- Compare like with like: don't compare cost per result across different result types (purchases vs reach vs leads).
- Look for patterns across names and tags: format, language, offer, angle, audience words in campaign names, season/dates.
- Be specific and useful for the next round of ads. Plain English, short sentences.
Call the report tool with:
{"headline": "one line, max 20 words",
 "findings": [{"title": "max 8 words", "detail": "max 40 words with numbers", "confidence": "high|medium|low"}],
 "winners": [{"name": "exact name from the data", "why": "max 25 words"}],
 "losers": [{"name": "exact name from the data", "why": "max 25 words"}],
 "recommendations": ["max 25 words each"],
 "tests": ["an idea to simulate next, max 20 words"]}
3–6 findings, up to 3 winners, up to 3 losers, 3–5 recommendations, 3 tests.`;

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
        findings: { type: "array", items: { type: "object", properties: { title: str, detail: str, confidence: { type: "string", enum: ["high", "medium", "low"] } }, required: ["title", "detail", "confidence"] } },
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
