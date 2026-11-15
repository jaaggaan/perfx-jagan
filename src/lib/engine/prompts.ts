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

For everyone who WATCHED, also write "intent": what this person would honestly say if a friend asked
"So, would you buy this?" — first person, plain English, max 20 words, in their own voice. Be honest about doubts
(price, trust, need, COD, reviews). Do not use a number or a scale. For people who did not watch, "intent" is "".

Reply with JSON only, no prose: an array with one object per person, in the given order:
[{"code": "TP-001", "stopped": true, "watched": true, "clicked": false, "carted": false, "bought": false, "reason": "first-person reason, max 20 words, specific to this ad", "intent": "Looks nice but ₹1,499 is a lot, I'd wait for a sale"}]`;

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

${personas.length === 1 ? "THE PERSON" : `THE PEOPLE (${personas.length})`}
${personas.map(personaLine).join("\n")}

Return the JSON array now, ${personas.length} object${personas.length === 1 ? "" : "s"}${personas.length === 1 ? "" : ", same order"}.`;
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

export const DIAGNOSIS_SYSTEM = `You are a senior Indian performance-creative strategist reviewing ONE ad after a simulated audience test.
You get: the ad, its stage scores (0-100) next to the median of all ads in the same test, and what simulated viewers said.
Explain why it scored as it did and give ONE concrete fix. Rules:
- Use only the evidence given. Quote viewers' words (short, in quotes) where you can. Do not invent numbers.
- Stages: stop = grabs attention while scrolling; hold = keeps them watching; click = makes them tap; buy = makes them want to purchase.
- The weakest stage is the one furthest below the median (or lowest if none are below).
- The fix must be specific and doable in a re-edit or re-shoot (e.g. "put the ₹499 price in the first frame in Hindi"), not generic advice.
Return JSON only:
{"verdict": "one line, max 18 words", "won_because": ["max 3 short points"], "lost_because": ["max 3 short points"], "weakest_stage": "stop|hold|click|buy", "fix": "one concrete change, max 30 words"}`;

export const ASK_SYSTEM = `You simulate specific Indian Meta users who have just seen an ad in their feed, answering a follow-up question from the brand.
Answer as each person, first person, in their own voice, plain English (a few Hindi words are fine), max 30 words each.
Stay true to each profile: income, city tier, language, price sensitivity, what they trust. Be honest, including negatives. Do not all agree.
Reply with JSON only: [{"code": "TP-001", "answer": "..."}] — one object per person, same order.`;

export const ASK_SUMMARY_SYSTEM = `You summarise answers from a simulated audience to one question.
Group them into 2-4 themes. For each theme give the share of answers (0-100, shares add up to about 100) and one short representative quote copied from the answers.
Return JSON only: {"one_line": "the headline answer, max 20 words", "themes": [{"theme": "...", "share": 40, "quote": "..."}]}`;
