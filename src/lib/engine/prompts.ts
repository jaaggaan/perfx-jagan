/**
 * Prompt templates. Changing any text here means bumping the matching version in config.ts,
 * so runs before and after the change stay distinguishable.
 */

export type PersonaForPrompt = {
  code: string;
  age: number | null;
  gender: string | null;
  city: string | null;
  state: string | null;
  tier: string | null;
  languages: string | null;
  occupation: string | null;
  income: string | null;
  phone: string | null;
  media_habits: string | null;
  shopping: string | null;
  price_sensitivity: string | null;
  trusts: string | null;
  turn_offs: string | null;
  seasonal: string | null;
  summary: string | null;
};

export type OptionForPrompt = {
  label: string;
  format: string | null;
  description: string | null;
  headline: string | null;
  primary_text: string | null;
  offer: string | null;
  language: string | null;
  tags: Record<string, unknown>;
};

export type SimContext = {
  placement?: string;
  season?: string;
  competitors?: string;
  brand_familiarity?: string;
  brand_name?: string;
  category?: string;
  price_note?: string;
};

export const REACTION_SYSTEM = `You simulate how specific Indian Meta (Instagram/Facebook) users react to one ad shown in their feed.

Rules for realism:
- They are scrolling. The ad gets about 1.5 seconds to make them stop; the first 3 seconds decide most outcomes.
- Assume sound off, a mid or low-end Android phone (unless stated), small screen: on-screen text and visuals carry the message.
- Language matters: an ad not in a language they are comfortable with loses most of them.
- Price sensitivity, COD availability, reviews, face-to-camera and "Made in India" trust signals affect clicks, especially in Tier 2/3.
- An unfamiliar brand gets fewer clicks than a known one. Festive seasons raise intent.
- Other ads compete in the same feed; appeal is relative.
- Most people ignore most ads. Typical outcome: most do not stop, few click, very few buy. Do not be generous.

Outcome ladder (each step requires the previous one): stopped → watched → clicked → carted → bought.
Each person decides independently, based only on their own profile.

Reply with JSON only, no prose: an array with one object per person, in the given order:
[{"code": "TP-001", "stopped": true, "watched": true, "clicked": false, "carted": false, "bought": false, "reason": "first-person reason, max 20 words, specific to this ad"}]`;

export function personaLine(p: PersonaForPrompt) {
  return [
    `${p.code}: ${p.age ?? "?"}${p.gender ?? ""}, ${p.occupation ?? ""}, ${p.city ?? ""} (${p.state ?? ""}, ${p.tier ?? ""})`,
    `languages: ${p.languages ?? ""}; household income/month: ${p.income ?? ""}; phone: ${p.phone ?? ""}`,
    `media: ${p.media_habits ?? ""}; shopping: ${p.shopping ?? ""}; price sensitivity: ${p.price_sensitivity ?? ""}`,
    `trusts: ${p.trusts ?? ""}; turned off by: ${p.turn_offs ?? ""}; seasonal: ${p.seasonal ?? ""}`,
    `about: ${p.summary ?? ""}`,
  ].join("\n  ");
}

export function optionBlock(o: OptionForPrompt) {
  const tags = Object.entries(o.tags ?? {})
    .filter(([, v]) => v !== null && v !== "" && !(Array.isArray(v) && v.length === 0))
    .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(", ") : String(v)}`)
    .join("; ");
  return [
    `Format: ${o.format ?? "unknown"}`,
    `What the ad shows: ${o.description ?? "(no description)"}`,
    o.headline ? `Headline: ${o.headline}` : null,
    o.primary_text ? `Caption text: ${o.primary_text}` : null,
    o.offer ? `Offer: ${o.offer}` : null,
    o.language ? `Ad language: ${o.language}` : null,
    tags ? `Tags: ${tags}` : null,
  ]
    .filter(Boolean)
    .join("\n");
}

export function reactionUserPrompt(ctx: SimContext, option: OptionForPrompt, personas: PersonaForPrompt[]) {
  return `Brand: ${ctx.brand_name ?? "unknown"} (${ctx.category ?? "category not given"}). Brand familiarity: ${ctx.brand_familiarity ?? "unknown"}.
Placement: ${ctx.placement ?? "Instagram Reels / Feed"}. Season: ${ctx.season ?? "normal week"}.${ctx.competitors ? ` Competing ads in feed: ${ctx.competitors}.` : ""}${ctx.price_note ? ` ${ctx.price_note}` : ""}

THE AD
${optionBlock(option)}

THE PEOPLE (${personas.length})
${personas.map(personaLine).join("\n")}

Return the JSON array now, ${personas.length} objects, same order.`;
}

export const TAGGING_SYSTEM = `You tag Indian performance-marketing ads for a creative database.
Return JSON only:
{"description": "what the ad shows in the first 3 seconds and overall, max 60 words",
 "hook": "the opening hook in a few words",
 "format": "static | reel | carousel | ugc | demo | testimonial | other",
 "angle": "price | quality | trust | convenience | emotion | status | other",
 "offer": "offer shown, or none",
 "language": "English | Hindi | Hinglish | <regional> | none",
 "faces": "none | face-to-camera | people | creator",
 "on_screen_text": "main text visible, or none",
 "cta": "call to action, or none"}`;

export const COPY_SYSTEM = `You write Meta ad copy for Indian D2C brands. Specific, concrete, no clichés, no fake urgency, no claims the brief does not support.
Write in the requested language (Hinglish = Hindi in Latin script mixed with English).
Return JSON only: {"hooks": ["..."], "headlines": ["..."], "primary_texts": ["..."]}`;
