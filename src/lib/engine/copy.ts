import "server-only";
import { MODELS } from "@/lib/config";
import { callClaude, extractJson } from "./claude";
import { COPY_SYSTEM } from "./prompts";

export type CopyBrief = {
  brand: string;
  category: string | null;
  product: string | null;
  angle: string | null;
  offer: string | null;
  language: string | null;
  format: string | null;
  segment: string | null;
  notes: string | null;
  winnerInsight?: string | null;
};

export async function generateCopy(brief: CopyBrief, count = 5) {
  const prompt = `Brand: ${brief.brand} (${brief.category ?? "category not given"})
${brief.product ? `Product: ${brief.product}\n` : ""}Angle: ${brief.angle ?? "open"}
Offer: ${brief.offer ?? "none"}
Language: ${brief.language ?? "English"}
Format: ${brief.format ?? "Reel"}
Audience: ${brief.segment ?? "Indian online shoppers"}
${brief.winnerInsight ? `What worked before: ${brief.winnerInsight}\n` : ""}${brief.notes ? `Notes: ${brief.notes}\n` : ""}
Write ${count} hooks (first 3 seconds, on-screen, max 8 words), ${count} headlines (max 40 characters) and ${count} primary texts (max 125 characters). JSON only.`;

  const res = await callClaude({ model: MODELS.copy, system: COPY_SYSTEM, content: prompt, maxTokens: 1500 });
  const out = extractJson<{ hooks: string[]; headlines: string[]; primary_texts: string[] }>(res.text);
  return { ...out, costInr: res.costInr, model: MODELS.copy };
}
