import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import { createAdminClient } from "@/lib/supabase/admin";
import { MODELS, VERSIONS } from "@/lib/config";
import { callClaude, extractJson } from "./claude";
import { loadCreativeMedia } from "./creative-media";

/**
 * Ad card (adcard-0.1, 9 Dec 2026): a detailed, factual description of what an ad shows, written ONCE per ad by
 * a vision model. Most simulated people react to this card instead of the image (the "card" path), so the image
 * isn't sent with every reaction. A share of people still see the real image (the "anchor" path) to check the
 * card doesn't miss what matters. The card describes; it never judges (no "cluttered", "weak hook", "eye-catching").
 */
export type AdCard = {
  v: string;
  first_second: string;
  layout: string;
  on_screen_text: string;
  product: string;
  people: string;
  price_offer: string;
  brand: string;
  cta: string;
  language_script: string;
  look: string;
  phone_view: string;
  frames?: { t: string; shows: string }[];
  seen: "image" | "frames" | "text";
};

const FIELDS: [keyof AdCard, string][] = [
  ["first_second", "what is visible at first glance, in the first second of scrolling (largest/brightest thing first)"],
  ["layout", "top-to-bottom: what sits where, and roughly how much of the frame each part takes"],
  ["on_screen_text", "ALL text visible on the ad, word for word, in reading order, with its rough size (big / medium / small / tiny). Keep the original language and script"],
  ["product", "what product is shown, how large and how clearly (close-up, in use, packshot, not shown)"],
  ["people", "people or faces: how many, age, gender, expression, looking at camera or not; \"none\" if none"],
  ["price_offer", "price, discount or offer exactly as written, and how big it is on screen; \"none shown\" if none"],
  ["brand", "logo / brand name: where, how big, how early"],
  ["cta", "call to action text and where it is; \"none\" if none"],
  ["language_script", "languages and scripts used (e.g. Hinglish in Latin script, Hindi in Devanagari)"],
  ["look", "photo, illustration, 3D render or AI-looking; colours, lighting and mood, in plain words"],
  ["phone_view", "on a small phone screen in a fast scroll, which parts stay legible and which text would be too small to read (facts about size, not opinions about quality)"],
];

const SYSTEM = `You write factual "ad cards" for Indian Meta (Instagram/Facebook) ads. A panel of simulated shoppers will NOT see the image: they read your card instead, so it must let them picture the ad exactly as it appears in their feed.
Rules:
- Describe only what is visible or written. Never judge or predict: no "eye-catching", "cluttered", "strong hook", "premium feel", "will appeal to".
- Copy every piece of on-screen text exactly, including spelling mistakes, prices and Hindi/regional script.
- Be specific about size and position (e.g. "price ₹499 in small white text, bottom-right, about 4% of the height").
- Plain English, short phrases. If something is not present, say so ("none").
Return JSON only.`;

function cardSchemaText(video: boolean) {
  const lines = FIELDS.map(([k, d]) => ` "${k}": "${d}"`);
  if (video) lines.push(` "frames": [{"t": "time, e.g. 0s", "shows": "what this frame shows, including any text on it, max 30 words"}]`);
  return `{\n${lines.join(",\n")}\n}`;
}

/** Renders a card as the text block personas read. */
export function adCardText(card: AdCard) {
  const label: Record<string, string> = {
    first_second: "First glance",
    layout: "Layout",
    on_screen_text: "Text on the ad",
    product: "Product",
    people: "People",
    price_offer: "Price / offer",
    brand: "Brand",
    cta: "Call to action",
    language_script: "Language",
    look: "Look",
    phone_view: "On a phone",
  };
  const lines = FIELDS.map(([k]) => (card[k] ? `${label[k]}: ${String(card[k])}` : null)).filter(Boolean) as string[];
  if (card.frames?.length) lines.push(`Frames: ${card.frames.map((f) => `[${f.t}] ${f.shows}`).join(" | ")}`);
  return lines.join("\n");
}

export function isCurrentCard(x: unknown): x is AdCard {
  return Boolean(x && typeof x === "object" && (x as AdCard).v === VERSIONS.adCard && (x as AdCard).first_second);
}

type CreativeLike = {
  id: string;
  kind: string;
  file_path: string | null;
  frames?: unknown;
  transcript?: string | null;
  headline?: string | null;
  primary_text?: string | null;
  offer?: string | null;
  language?: string | null;
  description?: string | null;
  tags?: unknown;
};

/**
 * Builds (or rebuilds) the ad card for one creative and saves it in `creatives.tags.ad_card`.
 * Returns the card, or null if the model gave no usable answer (the run then uses the image path for that ad).
 */
export async function buildAdCard(creativeOrId: string | CreativeLike): Promise<{ card: AdCard | null; costInr: number }> {
  const db = createAdminClient();
  let c = creativeOrId as CreativeLike;
  if (typeof creativeOrId === "string") {
    const { data } = await db.from("creatives").select("*").eq("id", creativeOrId).single();
    if (!data) return { card: null, costInr: 0 };
    c = data as CreativeLike;
  }
  const media = await loadCreativeMedia(c as Parameters<typeof loadCreativeMedia>[0]);
  const video = c.kind === "video";
  const seen: AdCard["seen"] = media.blocks.length ? (video ? "frames" : "image") : "text";
  const content: Anthropic.ContentBlockParam[] = [
    ...media.blocks,
    {
      type: "text",
      text: `Kind: ${c.kind}
${media.note ?? "No image or frames available: describe from the written details only."}
${c.headline ? `Headline (shown under the ad by Meta): ${c.headline}\n` : ""}${c.primary_text ? `Caption (shown above the ad by Meta): ${c.primary_text}\n` : ""}${c.offer ? `Offer: ${c.offer}\n` : ""}${c.language ? `Language: ${c.language}\n` : ""}${!media.blocks.length && c.description ? `Written description: ${c.description}\n` : ""}${media.transcript ? `Spoken words: ${media.transcript.slice(0, 800)}\n` : ""}
Write the ad card in this JSON shape:
${cardSchemaText(video)}`,
    },
  ];
  let costInr = 0;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      // 45 s each, no SDK retries: both attempts fit inside the 2-minute prepare lock, then the ad falls back to the image
      const res = await callClaude({ model: MODELS.adCard, system: SYSTEM, content, maxTokens: 1800, timeoutMs: 45_000 });
      costInr += res.costInr;
      const raw = extractJson<Record<string, unknown>>(res.text);
      const card = { v: VERSIONS.adCard, seen } as AdCard;
      for (const [k] of FIELDS) (card as Record<string, unknown>)[k] = String(raw[k] ?? "").slice(0, k === "on_screen_text" ? 1200 : 400);
      if (Array.isArray(raw.frames)) card.frames = raw.frames.slice(0, 8).map((f: { t?: unknown; shows?: unknown }) => ({ t: String(f?.t ?? ""), shows: String(f?.shows ?? "").slice(0, 300) }));
      if (!card.first_second || !card.on_screen_text) continue;
      const tags = { ...((c.tags ?? {}) as Record<string, unknown>), ad_card: card };
      await db.from("creatives").update({ tags }).eq("id", c.id);
      return { card, costInr };
    } catch {
      // try once more, then give up (the run falls back to the image path)
    }
  }
  return { card: null, costInr };
}
