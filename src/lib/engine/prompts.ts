import { sectorOpinionLines } from "@/lib/personas/sector-opinions";
import { TAG_FIELDS } from "@/lib/tags";
import { SECTORS, sectorProfileKey, type SectorKey } from "@/lib/personas/sectors";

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
  profile?: Record<string, unknown> | null;
  meta_interests?: string[] | null;
  /** Industry pool facts + answers (real estate: segment, places they'd consider, budget, views…). */
  industry_profile?: Record<string, unknown> | null;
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
  /** Sector layer: the run's sector; each person's answers for it are added to their line. */
  sector?: SectorKey;
};

export const REACTION_SYSTEM = `You simulate how specific Indian Meta (Instagram/Facebook) users react to one ad shown in their feed.

Rules for realism:
- They are scrolling. The ad gets about 1.5 seconds to make them stop; the first 3 seconds decide most outcomes.
- Assume sound off, a mid or low-end Android phone (unless stated), small screen: on-screen text and visuals carry the message.
- Language matters: an ad not in a language they are comfortable with loses most of them.
- Judge the ad as it really looks and what it actually says: is it clear what is sold, does it look good on a small phone screen, does it give the right message to this person.
- Judge only what the ad shows. Never mark it down for things real ads usually leave out (COD, delivery charges, where to buy, a buy link, return policy). If the ad DOES show COD, free delivery, reviews, face-to-camera or "Made in India", count it as a plus for people who care, especially in Tier 2/3.
- Where they would buy it (local shop, Zepto, Blinkit, Swiggy Instamart, Amazon, the brand's site) does not matter here.
- An unfamiliar brand gets fewer clicks than a known one. Festive seasons raise intent.
- Other ads compete in the same feed; appeal is relative.
- Most people ignore most ads. Typical outcome: most do not stop, few click, very few buy. Do not be generous.

- If a person's situation says they know the brand (visited, carted, past buyer), use it: warm people stop and click more for a relevant ad; a past buyer's experience (happy, slow delivery, returned) shapes them.
- Repeat views: someone seeing the same ad again is more likely to scroll past (fatigue), unless they were already interested.

- When the ad's image or video frames are attached, judge what is actually visible (faces, product, text size and readability on a small screen, clutter, colours, price shown), not only the written description.

Outcome ladder (each step requires the previous one): stopped → watched → clicked → carted → bought.
Each person decides independently, based only on their own profile.

First give this person's honest CHANCES (whole numbers 0–100) on a typical scroll, for everyone:
- "stop_chance": how likely they are to stop on this ad at all (most ads, most people: low).
- "watch_chance": IF they stopped, how likely they keep watching or reading.
- "click_chance": IF they kept watching, how likely they tap.
- "buy_chance": IF they tapped, how likely they go on to buy (most people who tap still don't buy).
Then say what happened this time (stopped / watched / clicked / carted / bought), consistent with those chances.

Also answer, in their own voice:
- "noticed_first": what caught their eye first in the first second, a few words (e.g. "the woman's face", "₹299 in big text", "the bottle", "nothing, just scrolled"). Everyone answers this.
- "understood": for people who STOPPED, did they get what is being sold and the offer? "yes", "partly" or "no". For people who did not stop, "".
- "doubt": for people who WATCHED, their main doubt or objection, max 12 words ("" if none). For others, "".
- "intent": for people who WATCHED, what they would honestly say if a friend asked "So, would you buy this?" — first person, plain English,
  max 20 words. Be honest about doubts (price, trust, need, what the ad does not make clear). Do not use a number or a scale. For people who did not watch, "".

Reply with JSON only, no prose: an array with one object per person, in the given order:
[{"code": "TP-001", "stop_chance": 35, "watch_chance": 60, "click_chance": 15, "buy_chance": 10, "noticed_first": "₹299 in big text", "stopped": true, "watched": true, "clicked": false, "carted": false, "bought": false, "understood": "partly", "doubt": "not sure the size will fit", "reason": "first-person reason, max 20 words, specific to this ad", "intent": "Looks nice but ₹1,499 is a lot, I'd wait for a sale"}]`;

/**
 * Card path (react-0.9, 9 Dec 2026): the ad is described in words (ad card) and several people are judged in
 * one call. The model must still judge each person on their own profile, so batching doesn't make people alike.
 */
function cardVariant(system: string) {
  return system
    .replace(
      "- When the ad's image or video frames are attached, judge what is actually visible (faces, product, text size and readability on a small screen, clutter, colours, price shown), not only the written description.",
      "- The ad is given as a faithful written description of exactly what appears on screen (layout, all text with its size, product, people, price, look). Picture it as each person would see it on their own phone, and judge what is actually there: text that is described as small is hard to read in a fast scroll.",
    )
    .replace(
      "Each person decides independently, based only on their own profile.",
      "Each person decides independently, based only on their own profile. Several people are listed: judge them one at a time as if the others did not exist. Their chances and answers must differ as much as their profiles differ; never copy one person's numbers or wording to another.",
    )
    .replace("max 20 words. Be honest", "max 15 words. Be honest");
}

/**
 * Lead-ad version of the reaction rules: the last steps are opening and submitting
 * Meta's instant lead form (name + phone) instead of carting and buying.
 */
export const REACTION_SYSTEM_LEADS = REACTION_SYSTEM.replace(
  "Most people ignore most ads. Typical outcome: most do not stop, few click, very few buy. Do not be generous.",
  "This is a LEAD ad: tapping opens an instant form asking for name and phone number. Many Indians avoid sharing their number (fear of spam calls). Most people ignore most ads; very few submit the form. Do not be generous.",
)
  .replace(
    "Outcome ladder (each step requires the previous one): stopped → watched → clicked → carted → bought.",
    'Outcome ladder (each step requires the previous one): stopped → watched → clicked (opened the form) → carted (started filling it) → bought (submitted the form with real details). Keep the JSON keys "carted" and "bought" for these last two steps.',
  )
  .replace('"So, would you buy this?"', '"So, would you fill in your name and number for this?"')
  .replace("(price, trust, need, what the ad does not make clear)", "(spam calls, trust, need, what they get in return)")
  .replace("how likely they tap.", "how likely they tap to open the form.")
  .replace("IF they tapped, how likely they go on to buy (most people who tap still don't buy).", "IF they opened the form, how likely they submit it with real details (most people who open it still don't).")
  .replace("did they get what is being sold and the offer?", "did they get what is offered and what they must do (share name and number)?")
  .replace("Looks nice but ₹1,499 is a lot, I'd wait for a sale", "Maybe, but I don't want sales calls all day");

/** Nature card (nature-0.1): how a person behaves in a feed, written once from the full profile (src/lib/personas/nature.ts). */
export type NatureCard = {
  v: string;
  who: string;
  stops_for: string;
  scrolls_past: string;
  price: string;
  trusts: string;
  turn_offs: string;
  language: string;
  shops: string;
};

export function natureOf(p: PersonaForPrompt): NatureCard | null {
  const n = p.profile?.nature as NatureCard | undefined;
  return n && typeof n === "object" && n.who ? n : null;
}

/**
 * Card path (react-0.9): a short line per person (~100–150 tokens instead of ~1,200). Their nature card, the
 * run's sector answers, and for real-estate people their property situation. Falls back to personaLine when the
 * person has no nature card yet.
 */
/** Real-estate opinion bank (opinions.ts): which categories to send for an ad, by the words in the ad. Max 3 lines. */
const OPINION_TRIGGERS: [RegExp, string[]][] = [
  [/off|%|discount|offer|free|gift|coin|waiv|pre-?launch|booking/i, ["offers", "price"]],
  [/emi|loan|payment|down ?payment|subvention/i, ["payment"]],
  [/rera|builder|developer|trust|since|years/i, ["builder_trust"]],
  [/walkthrough|sample flat|render|testimonial|review|celebrit|site visit|tour/i, ["proof"]],
  [/possession|ready|under construction|handover/i, ["possession"]],
  [/location|km|metro|connect|near|city/i, ["location"]],
  [/bhk|sq ?ft|villa|plot|kitchen|vastu|amenit|home/i, ["home"]],
];
function opinionLines(p: PersonaForPrompt, adText: string, sector?: SectorKey): string[] {
  const bank = p.profile?.opinions as Record<string, string[]> | undefined;
  if (!bank || typeof bank !== "object") return [];
  // Non-property sector banks (sector-opinions.ts): only shown when the run is in that sector
  const sectorLines = sectorOpinionLines(bank as Record<string, unknown>, adText, sector);
  if (sectorLines) return sectorLines;
  const want = new Set<string>();
  for (const [re, cats] of OPINION_TRIGGERS) if (re.test(adText)) cats.forEach((c) => want.add(c));
  ["price", "proof"].forEach((c) => want.add(c)); // always some view on price and proof
  return [...want].slice(0, 4).flatMap((c) => (Array.isArray(bank[c]) && bank[c].length ? [`${c.replace(/_/g, " ")}: ${bank[c].slice(0, 2).join(" / ")}`] : []));
}

/**
 * Card path (founder, 17 Dec 2026): who the person is (their nature card if they have one, else a short line),
 * their sector answers and property situation, and the opinions from their bank that match this ad.
 */
export function personaCard(p: PersonaForPrompt, sector?: SectorKey, adText = "") {
  const n = natureOf(p);
  const opinions = opinionLines(p, adText, sector);
  if (!n && !opinions.length) return personaLine(p, sector);
  const lines = n
    ? [`${p.code}: ${n.who}`, `stops for: ${n.stops_for}; scrolls past: ${n.scrolls_past}; price: ${n.price}`, `trusts: ${n.trusts}; turn-offs: ${n.turn_offs}; reads: ${n.language}; shops: ${n.shops}`]
    : [`${p.code}: ${p.age ?? "?"}${p.gender ?? ""}, ${p.occupation ?? ""}, ${p.city ?? ""} (${p.tier ?? ""}); household income/month: ${p.income ?? ""}`];
  const prof = p.profile ?? {};
  if (sector) {
    const sa = prof[sectorProfileKey(sector)] as Record<string, unknown> | undefined;
    const ans = sa && typeof sa === "object" ? Object.entries(sa).filter(([k, v]) => k !== "v" && v) : [];
    if (ans.length) lines.push(`${SECTORS[sector].label.toLowerCase()}: ${ans.map(([k, v]) => `${k.replace(/_/g, " ")}: ${String(v)}`).join("; ")}`);
  }
  const ip = p.industry_profile;
  if (ip && Object.keys(ip).length) {
    const set = Array.isArray(ip.consideration_set) ? (ip.consideration_set as string[]).join(", ") : "";
    lines.push(`property: ${ip.segment ?? ""} (${ip.intent ?? ""}); would consider ${set} — other places only if the ad gives a real reason; ${ip.configuration ?? ""}; budget ~₹${ip.budget_inr_lakh ?? "?"} lakh; ${ip.funding ?? ""}; horizon ${ip.buying_horizon ?? ""}; now: ${ip.funnel_stage ?? ""}`);
  }
  if (opinions.length) lines.push(`their views on ads like this — ${opinions.join(" | ")}`);
  return lines.join("\n  ");
}

export function personaLine(p: PersonaForPrompt, sector?: SectorKey, adText = "") {
  const lines = [
    `${p.code}: ${p.age ?? "?"}${p.gender ?? ""}, ${p.occupation ?? ""}, ${p.city ?? ""} (${p.state ?? ""}, ${p.tier ?? ""})`,
    `languages: ${p.languages ?? ""}; household income/month: ${p.income ?? ""}; phone: ${p.phone ?? ""}`,
    `media: ${p.media_habits ?? ""}; shopping: ${p.shopping ?? ""}; price sensitivity: ${p.price_sensitivity ?? ""}`,
    `trusts: ${p.trusts ?? ""}; turned off by: ${p.turn_offs ?? ""}; seasonal: ${p.seasonal ?? ""}`,
    `about: ${p.summary ?? ""}`,
  ];
  const prof = p.profile ?? {};
  // Sector answers (profile.sector_<key>) are objects: never printed here, only the run's sector below
  const keys = Object.keys(prof).filter((k) => prof[k] !== null && prof[k] !== "" && !k.startsWith("sector_") && typeof prof[k] !== "object");
  if (keys.length) {
    // Question-set answers (src/lib/personas/schema.ts), compact: "key: value; …"
    lines.push(`profile: ${keys.map((k) => `${k.replace(/_/g, " ")}: ${String(prof[k])}`).join("; ")}`);
  }
  if (p.meta_interests?.length) lines.push(`feed interest categories: ${p.meta_interests.join(", ")}`);
  if (sector) {
    const sa = prof[sectorProfileKey(sector)] as Record<string, unknown> | undefined;
    const ans = sa && typeof sa === "object" ? Object.entries(sa).filter(([k, v]) => k !== "v" && v) : [];
    if (ans.length) lines.push(`${SECTORS[sector].label.toLowerCase()}: ${ans.map(([k, v]) => `${k.replace(/_/g, " ")}: ${String(v)}`).join("; ")}`);
  }
  const ip = p.industry_profile;
  if (ip && Object.keys(ip).length) {
    // Real-estate pool (re-prompt-0.1): only these people get this line; general-pool prompts are unchanged
    const set = Array.isArray(ip.consideration_set) ? (ip.consideration_set as string[]).join(", ") : "";
    lines.push(`property: ${ip.segment ?? ""} (${ip.intent ?? ""}); ${ip.purpose ?? ""}; would consider ${set} — other places only if the ad gives a real reason; ${ip.property_type ?? ""}, ${ip.configuration ?? ""}; budget ~₹${ip.budget_inr_lakh ?? "?"} lakh; ${ip.funding ?? ""}; prefers ${ip.stage_pref ?? ""}; horizon ${ip.buying_horizon ?? ""}; now: ${ip.funnel_stage ?? ""}`);
    const ans = Object.entries(ip).filter(([k, v]) => k.startsWith("re_") && v);
    if (ans.length) lines.push(`property views: ${ans.map(([k, v]) => `${k.slice(3).replace(/_/g, " ")}: ${String(v)}`).join("; ")}`);
  }
  const opinions = opinionLines(p, adText, sector);
  if (opinions.length) lines.push(`their views on ads like this — ${opinions.join(" | ")}`);
  return lines.join("\n  ");
}

/**
 * Tags that are the tagger's opinion of how the ad looks or lands, not facts about it.
 * react-0.8 (8 Dec 2026): when the persona sees the image or frames, these are left out, so every
 * person judges the visual on their own instead of being primed by one model's verdict (e.g. "clutter: high").
 * Without an image (text-only fallback) they stay in: they are then the only visual information there is.
 */
export const JUDGEMENT_TAGS = ["hook", "pattern_break", "focal_points", "contrast", "clutter", "readable_small", "angle", "tone", "urgency"];

export function optionBlock(o: OptionForPrompt, media?: { note: string | null; transcript: string | null }, card?: string | null) {
  const seesAd = Boolean(media?.note) || Boolean(card); // the image / frames are attached, or the ad card describes them
  const tags = Object.entries(o.tags ?? {})
    .filter(([k]) => !["competitor", "competitor_brand", "competitor_id", "competitor_familiarity", "meta_interests", "tag_version", "tag_prompt", "seen", "ad_card", "description"].includes(k))
    .filter(([k]) => !(seesAd && JUDGEMENT_TAGS.includes(k)))
    .filter(([, v]) => v !== "unknown")
    .filter(([, v]) => v !== null && v !== "" && !(Array.isArray(v) && v.length === 0))
    .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(", ") : String(v)}`)
    .join("; ");
  return [
    card ? null : media?.note ?? null,
    `Format: ${o.format ?? "unknown"}`,
    card ? `What the ad looks like in the feed (a faithful description; picture it as if you were seeing it):\n${card}` : `What the ad shows: ${o.description ?? "(no description)"}`,
    media?.transcript ? `Spoken words / voiceover (most viewers have sound off): ${media.transcript.slice(0, 800)}` : null,
    o.headline ? `Headline: ${o.headline}` : null,
    o.primary_text ? `Caption text: ${o.primary_text}` : null,
    o.offer ? `Offer: ${o.offer}` : null,
    o.language ? `Ad language: ${o.language}` : null,
    tags ? `Tags: ${tags}` : null,
  ]
    .filter(Boolean)
    .join("\n");
}

/**
 * Everyday-purchase mode (founder, 19–21 Dec 2026): packaged food and groceries are not ordered from the ad; people
 * buy them later, anywhere (shop or app — the channel does not matter). Without this, people judged Maggi and Cadbury posters like D2C ads ("no COD, no delivery
 * info"), so clicks and buys stayed near zero. The JSON keys stay the same; their meaning changes for these sectors.
 */
const STORE_SECTORS = new Set(["food_beverage", "fmcg_grocery"]);
export function storeModeNote(sector: string | undefined) {
  if (!sector || !STORE_SECTORS.has(sector)) return "";
  return `
FOR THIS AD (everyday food / grocery): people do not order it from the ad; they pick it up later, in a shop or on any app. So the steps mean: "clicked" = tapped to see more, or would look it up; "carted" = decided to get it; "bought" = would actually buy it soon, anywhere. "buy_chance" = IF they tapped, how likely that purchase is. Judge price against what they normally pay for this kind of item.
`;
}

export function reactionUserPrompt(
  ctx: SimContext,
  option: OptionForPrompt,
  personas: PersonaForPrompt[],
  situation?: Record<string, string>,
  media?: { note: string | null; transcript: string | null },
  card?: string | null,
) {
  return `Brand: ${ctx.brand_name ?? "unknown"} (${ctx.category ?? "category not given"}). Brand familiarity: ${ctx.brand_familiarity ?? "unknown"}.
Placement: ${ctx.placement === "All placements" ? "All placements (each person sees it where they usually scroll, given on their line)" : ctx.placement ?? "Instagram Reels / Feed"}. Season: ${ctx.season ?? "normal week"}.${ctx.competitors ? ` Competing ads in feed: ${ctx.competitors}.` : ""}${ctx.price_note ? ` ${ctx.price_note}` : ""}
${storeModeNote(ctx.sector)}
THE AD
${optionBlock(option, media, card)}

${personas.length === 1 ? "THE PERSON" : `THE PEOPLE (${personas.length})`}
${personas.map((p) => (card ? personaCard(p, ctx.sector, `${card} ${JSON.stringify(option)}`) : personaLine(p, ctx.sector, JSON.stringify(option))) +(situation?.[p.code] ? `\n  situation: ${situation[p.code]}` : "")).join("\n")}

Return the JSON array now, ${personas.length} object${personas.length === 1 ? "" : "s"}${personas.length === 1 ? "" : ", same order"}.`;
}

export const TAGGING_SYSTEM = `You tag Indian performance-marketing ads for a creative database (tag list v1).
Judge what is visible in the attached image or video frames; use the written details for what you cannot see.
Pick from the listed values where given; keep every value a short plain string. If you cannot tell, write "unknown".
Return JSON only:
{"description": "what the ad shows in the first 3 seconds and overall, max 60 words",
${TAG_FIELDS.map((f) => ` "${f.key}": "${f.values}"`).join(",\n")},
 "meta_interests": ["1-3 of: Business and industry | Entertainment | Family and relationships | Fitness and wellness | Food and drink | Hobbies and activities | Shopping and fashion | Sports and outdoors | Technology — the Meta interest categories of people this ad is most relevant to"]}`;

export const COPY_SYSTEM = `You write Meta ad copy for Indian D2C brands. Specific, concrete, no clichés, no fake urgency, no claims the brief does not support.
Write in the requested language (Hinglish = Hindi in Latin script mixed with English).
Return JSON only: {"hooks": ["..."], "headlines": ["..."], "primary_texts": ["..."]}`;

export const DIAGNOSIS_SYSTEM = `You are a senior Indian performance-creative strategist reviewing ONE ad after a simulated audience test.
You get: the ad, its stage scores (0-100) next to the median of all ads in the same test, and what simulated viewers said.
Explain why it scored as it did and give ONE concrete fix. Rules:
- Use only the evidence given. Quote viewers' words (short, in quotes) where you can. Do not invent numbers.
- Stages: stop = grabs attention while scrolling; hold = keeps them watching; click = makes them tap; buy = makes them want to purchase (for lead ads: makes them submit the lead form with their name and number).
- The weakest stage is the one furthest below the median (or lowest if none are below).
- Use the first impression (what viewers noticed first) and how many understood the ad: if few noticed the product or offer first, or few understood it, say so.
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

/** Shared description of the question set, filled in by the enrich / generate calls. */
export function questionSetSpec(groups: { label: string; fields: { key: string; question: string; example: string }[] }[]) {
  return groups
    .map((g) => `${g.label}:\n${g.fields.map((f) => `- ${f.key}: ${f.question} (e.g. "${f.example}")`).join("\n")}`)
    .join("\n");
}

export const ENRICH_SYSTEM = `You fill in the profile of a fictional Indian consumer persona used to TEST an ad-simulation tool.
Answers must be consistent with the persona's existing details (age, place, tier, income, job, languages, habits) and realistic for India in 2026.
Be specific and concrete, first-hand, short (max 15 words per answer). Avoid stereotypes and avoid making everyone similar: real people have quirks.
Never include religion, caste, health conditions, politics or sexuality.
Return JSON only: {"profile": {<every key from the question set>: "answer"}, "meta_interests": ["2-4 of the 9 Meta interest categories"], "income_month_inr": <household rupees per month as a number>}`;

export const GENERATE_SYSTEM = `You create fictional Indian consumer personas used to TEST an ad-simulation tool.
Each persona must fit the requested audience segment, be realistic for India in 2026, and differ from the others (vary city, job, income, family, habits, attitudes).
Use realistic Indian names, cities and states. Never include religion, caste, health conditions, politics or sexuality.
Return JSON only: {"personas": [ {"name", "age" (number), "gender" ("F"|"M"), "city", "state", "tier" ("Tier 1"|"Tier 2"|"Tier 3"), "languages", "occupation",
"income" (household per month, e.g. "₹45K"), "education", "phone", "media_habits", "shopping", "price_sensitivity" ("Low"|"Medium"|"High"),
"trusts", "turn_offs", "seasonal", "summary" (2 sentences), "income_month_inr" (number), "meta_interests" (2-4 of the 9 Meta categories),
"profile": {<every key from the question set>: "answer, max 15 words"}} ]}`;

export const VARIATION_SYSTEM = `You are a senior Indian performance-creative strategist. You get ONE existing Meta ad and write
variations of it for a creator or editor to produce. Each variation changes ONE thing (the axis you are given) and keeps
what already works. Rules:
- Specific and producible with a phone camera or a simple edit. No celebrity, no claims the ad does not support, no fake urgency.
- Indian context: language and tone must fit the audience; prices in ₹; mention COD, reviews or "Made in India" only if relevant.
- Sound off: the hook and on-screen text must work without audio.
Return JSON only: an array of objects:
[{"axis": "hook", "title": "max 6 words", "hook": "first 3 seconds, max 10 words", "on_screen_text": "max 12 words",
  "headline": "max 40 characters", "primary_text": "max 125 characters", "visual_direction": "max 30 words",
  "script": [{"sec": "0-3", "shot": "what we see", "text": "on-screen or voice line"}]}]
Script: 3 to 5 beats, total 10 to 20 seconds.`;

export const REACTION_SYSTEM_CARD = cardVariant(REACTION_SYSTEM);
export const REACTION_SYSTEM_LEADS_CARD = cardVariant(REACTION_SYSTEM_LEADS);
