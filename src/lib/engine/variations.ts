import "server-only";
import { MODELS } from "@/lib/config";
import { callClaude, extractJson } from "./claude";
import { VARIATION_SYSTEM } from "./prompts";

export const VARIATION_AXES = {
  hook: "Hook (first 3 seconds)",
  angle: "Angle / message",
  offer: "Offer",
  language: "Language",
  format: "Format",
  audience: "Audience",
} as const;
export type VariationAxis = keyof typeof VARIATION_AXES;

export type Variation = {
  axis: VariationAxis;
  title: string;
  hook?: string;
  on_screen_text?: string;
  headline?: string;
  primary_text?: string;
  visual_direction?: string;
  script?: { sec: string; shot: string; text: string }[];
};

/** Writes `perAxis` variations of one ad for each chosen axis (copy + concept; no images yet). */
export async function generateVariations(input: {
  brand: string;
  category: string | null;
  ad: { name: string; kind: string; description: string | null; headline: string | null; offer: string | null; language: string | null; tags: Record<string, string> };
  audience: string | null;
  axes: VariationAxis[];
  perAxis: number;
}) {
  const tags = Object.entries(input.ad.tags ?? {})
    .filter(([, v]) => v)
    .map(([k, v]) => `${k}: ${v}`)
    .join("; ");
  const prompt = `Brand: ${input.brand} (${input.category ?? "category not given"})
Audience: ${input.audience ?? "Indian online shoppers"}
The ad: "${input.ad.name}" (${input.ad.kind})
What it shows: ${input.ad.description ?? "not described"}
Headline: ${input.ad.headline ?? "–"} · Offer: ${input.ad.offer ?? "–"} · Language: ${input.ad.language ?? "–"}
Tags: ${tags || "–"}

Write ${input.perAxis} variation(s) for EACH of these axes: ${input.axes.join(", ")}.`;
  const res = await callClaude({ model: MODELS.copy, system: VARIATION_SYSTEM, content: prompt, maxTokens: Math.min(4000, 700 * input.axes.length * input.perAxis) });
  const out = extractJson<Variation[]>(res.text).filter((v) => v && v.title && (input.axes as string[]).includes(v.axis));
  return { variations: out, costInr: res.costInr, model: MODELS.copy };
}
