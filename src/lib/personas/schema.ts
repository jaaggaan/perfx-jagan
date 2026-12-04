/**
 * PerfX persona question set (v1, 15 Nov 2026).
 * One source of truth for: the persona profile fields, the enrich / generate prompts,
 * the sheet columns, and later the choice survey. Each field is a question a persona "answers".
 * Groups follow standard segmentation (demographic, psychographic, behavioural, media)
 * plus Meta's own targeting buckets (life events, parents, device, digital activities,
 * purchase behaviour, travel, expats, engagement) and ad preferences.
 * Religion, caste, health, politics and sexuality are left out on purpose
 * (Meta removed these as targeting options in 2022; festivals already carry culture).
 */

export type PersonaField = { key: string; label: string; question: string; example: string };
export type PersonaGroup = { key: string; label: string; fields: PersonaField[] };

export const QUESTION_SET_VERSION = "qs-1";

/** Meta's 9 top-level interest categories, used to tag both personas and ads. */
export const META_INTERESTS = [
  "Business and industry",
  "Entertainment",
  "Family and relationships",
  "Fitness and wellness",
  "Food and drink",
  "Hobbies and activities",
  "Shopping and fashion",
  "Sports and outdoors",
  "Technology",
] as const;

export const PERSONA_GROUPS: PersonaGroup[] = [
  {
    key: "demographic",
    label: "Demographic (extra)",
    fields: [
      { key: "life_stage", label: "Life stage", question: "Relationship status and stage of life?", example: "Married, two school-going kids" },
      { key: "kids", label: "Kids / expecting", question: "Children and their ages, or expecting?", example: "Son 11, daughter 7" },
      { key: "household", label: "Household", question: "Who lives with you?", example: "Joint family of 6" },
      { key: "home", label: "Home", question: "Own, rent, family home, PG or hostel?", example: "Family-owned house" },
      { key: "industry", label: "Industry", question: "Which industry do you work in?", example: "Home food business" },
      { key: "purchase_role", label: "Who decides", question: "Who decides purchases in your home?", example: "Decides kids and kitchen; husband approves over ₹2K" },
    ],
  },
  {
    key: "psychographic",
    label: "Psychographic",
    fields: [
      { key: "values", label: "Values", question: "What matters most to you?", example: "Family first, saving, respectability" },
      { key: "aspirations", label: "Aspirations", question: "What are you working towards?", example: "Grow the tiffin business, kids in English-medium school" },
      { key: "worries", label: "Worries", question: "What worries you, especially about buying online?", example: "Being cheated online, wasting money" },
      { key: "new_brand_openness", label: "Openness to new brands", question: "How do you feel about trying a brand you don't know?", example: "Low; tries new ones only with COD" },
      { key: "self_image", label: "Self-image", question: "How do you see yourself?", example: "Smart, careful homemaker" },
      { key: "interests", label: "Interests / hobbies", question: "What do you enjoy doing?", example: "Cooking, TV serials, bhajans" },
      { key: "influencers", label: "Who influences you", question: "Whose opinion do you trust before buying?", example: "Sister-in-law, colony WhatsApp group, recipe YouTubers" },
    ],
  },
  {
    key: "behavioural",
    label: "Behavioural",
    fields: [
      { key: "buying_style", label: "Buying style", question: "Impulse or research? How do you decide?", example: "Compares price and reviews, waits for a festival" },
      { key: "order_pattern", label: "How often, how much", question: "How often do you order online and how much per order?", example: "2–3 orders a month, ₹300–800" },
      { key: "categories", label: "Categories bought", question: "What do you usually buy online?", example: "Sarees, kitchen, kids' clothes" },
      { key: "offer_response", label: "Offers that work", question: "Which offer makes you act: % off, free gift, cashback, free delivery?", example: "Free gift beats % off; free delivery" },
      { key: "brand_loyalty", label: "Brand loyalty", question: "Do you stick with brands or switch?", example: "Sticks with a brand once it works" },
      { key: "payment", label: "Payment", question: "How do you prefer to pay?", example: "COD only" },
      { key: "returns", label: "Returns", question: "When do you return things?", example: "If the colour doesn't match the photo" },
      { key: "cart_drop", label: "Why carts get dropped", question: "What makes you abandon a cart?", example: "Delivery charge, no COD, prepaid-only offers" },
      { key: "ad_purchase_history", label: "Bought from ads?", question: "Have you bought from an Instagram/Facebook ad? Clicked 'Shop now' lately?", example: "Bought twice from Facebook ads; clicked Shop now last week" },
    ],
  },
  {
    key: "media",
    label: "Media and content",
    fields: [
      { key: "content_genres", label: "Content watched", question: "What kind of content do you watch most?", example: "Recipes, serial clips, devotional, home hacks" },
      { key: "creators_followed", label: "Creators followed", question: "What kind of creators do you follow?", example: "Homemaker cooks, regional comedy" },
      { key: "placements", label: "Placements used", question: "Where do you spend time: Reels, Feed, Stories, Facebook?", example: "Facebook Feed and Reels; rarely Stories" },
      { key: "formats_preferred", label: "Ad formats preferred", question: "Which ad formats do you actually watch?", example: "Short Reels with Hindi voice-over; skips carousels" },
      { key: "sound", label: "Sound", question: "Sound on or off?", example: "On at home, off outside" },
      { key: "watch_depth", label: "How far you watch", question: "How much of an ad video do you usually watch?", example: "First 3 seconds unless it's food or sarees" },
      { key: "peak_times", label: "Peak scroll times", question: "When do you scroll the most?", example: "2–4 pm, 10–11 pm" },
      { key: "ad_tolerance", label: "Ad tolerance", question: "How quickly do you scroll past ads?", example: "Under a second for most ads" },
      { key: "ad_feedback", label: "Hides / reports ads", question: "Do you hide or report ads you dislike?", example: "Hides repeated ads" },
    ],
  },
  {
    key: "meta_signals",
    label: "Meta signals",
    fields: [
      { key: "feed_profile", label: "Feed tuned to", question: "What is your feed full of?", example: "Cooking, sarees, kids' education, devotional" },
      { key: "engagement_style", label: "Engagement style", question: "Do you like, save, share, comment or just watch?", example: "Saves recipes, shares to WhatsApp, rarely comments" },
      { key: "recent_signals", label: "Recent searches / visits", question: "What have you searched or browsed lately?", example: "Mixer grinders; Meesho saree pages" },
      { key: "life_event", label: "Recent life event", question: "Anything changed recently: moved, new job, engaged, new baby, birthday or anniversary coming?", example: "Son's birthday next month" },
      { key: "seasonal_shift", label: "How the feed shifts by season", question: "How does your feed change around festivals or sales?", example: "Before Karwa Chauth and Diwali: sarees, jewellery, gifting" },
      { key: "connection", label: "Network", question: "What internet do you use? Does video load well?", example: "4G, patchy in the evening" },
      { key: "online_roles", label: "Online roles", question: "Do you run a page, resell, game or run a business online?", example: "Takes tiffin orders on WhatsApp" },
      { key: "travel", label: "Travel / commute", question: "How do you travel or commute?", example: "Rarely travels; local market by scooter" },
      { key: "migration", label: "Migrant / NRI ties", question: "Have you moved from another state, or have family abroad?", example: "Brother works in Dubai" },
    ],
  },
  {
    key: "questions",
    label: "Questions and objections",
    fields: [
      { key: "pre_purchase_questions", label: "Questions before buying", question: "What do you ask before you buy?", example: "Is COD available? Is it original? Can I return it?" },
      { key: "objections", label: "Objections", question: "What usually stops you?", example: "Online colours never match" },
      { key: "job_to_be_done", label: "Job to be done", question: "What are you really trying to achieve when you shop?", example: "Look good at family functions without overspending" },
    ],
  },
  {
    key: "ad_preferences",
    label: "Ad preferences",
    fields: [
      { key: "ad_tone", label: "Tone", question: "What tone of ad do you like?", example: "Warm, family, simple Hindi" },
      { key: "ad_look", label: "Look", question: "What look makes you stop?", example: "Real women, bright colours, product close-ups" },
      { key: "ad_language_script", label: "Language and script", question: "Which language and script should ads use?", example: "Hindi in Devanagari; Hinglish is okay" },
      { key: "price_band", label: "Comfortable price", question: "Up to what price will you buy without asking anyone?", example: "Up to ₹999" },
      { key: "brands_liked", label: "Brands liked", question: "Which brands do you like?", example: "Meesho, Prestige, Lifebuoy" },
    ],
  },
];

export const PERSONA_FIELDS = PERSONA_GROUPS.flatMap((g) => g.fields.map((f) => ({ ...f, group: g.label })));
export const PROFILE_KEYS = PERSONA_FIELDS.map((f) => f.key);

/** Existing base columns (kept). */
export const BASE_KEYS = [
  "name", "age", "gender", "city", "state", "tier", "languages", "occupation", "income", "education", "phone",
  "media_habits", "shopping", "price_sensitivity", "trusts", "turn_offs", "seasonal", "summary",
] as const;

/** "₹1.2L", "₹70K", "₹60K (pension)" → rupees per month (household). */
export function parseIncomeMonth(text: string | null | undefined): number | null {
  if (!text) return null;
  const m = String(text).replace(/,/g, "").match(/([\d.]+)\s*(L|K|lakh|k|l)?/i);
  if (!m) return null;
  const n = Number(m[1]);
  const unit = (m[2] ?? "").toLowerCase();
  return Math.round(unit.startsWith("l") ? n * 100000 : unit === "k" ? n * 1000 : n);
}

/* ───────── Industry pool: real estate (RE question set, on top of the 48) ───────── */

/**
 * Fixed real-estate facts come from the skeleton (re-skeleton.ts: segment, consideration set, budget, funding, stage…).
 * These are the answers the LLM writes for each person, consistent with those facts. No buy-probability field:
 * as in the general pool, chances only come from the simulation (the persona's reaction to each ad).
 */
export const RE_GROUPS: PersonaGroup[] = [
  {
    key: "re_choice",
    label: "Real estate: choosing",
    fields: [
      { key: "re_must_haves", label: "Must-haves", question: "Your top 3 must-haves in the property?", example: "Metro within 2 km, good school nearby, clubhouse" },
      { key: "re_deal_breakers", label: "Deal-breakers", question: "What kills the deal for you?", example: "Delayed possession record, no OC, hidden charges" },
      { key: "re_trust_signals", label: "Trust signals", question: "What makes you trust a project or developer?", example: "RERA number on the ad, listed developer, bank-approved" },
      { key: "re_other_places", label: "Places outside your list", question: "How would you react to a project in a city you are not considering?", example: "Ignore it unless it's an investment at a much lower price" },
      { key: "re_vastu_importance", label: "Vastu", question: "How much do Vastu and direction matter?", example: "High: east-facing entrance is a must" },
    ],
  },
  {
    key: "re_process",
    label: "Real estate: deciding",
    fields: [
      { key: "re_decision_unit", label: "Who decides", question: "Who decides, and who influences the decision?", example: "Husband and wife jointly; father gives part of the down payment" },
      { key: "re_influence", label: "Your say", question: "How much say do you have, and what's your stance right now?", example: "Sceptical, needs convincing on the builder; about 40% say" },
      { key: "re_market_view", label: "Market view", question: "What do you think of the property market right now?", example: "Prices are too high; waiting for a correction" },
      { key: "re_risk_appetite", label: "Risk appetite", question: "Low, medium or high risk appetite, and what that means for you?", example: "High: fine with a pre-launch from a newer developer" },
      { key: "re_triggers_to_buy", label: "Triggers", question: "What would make you buy sooner?", example: "Home-loan rate cut; parents offering down-payment help" },
    ],
  },
  {
    key: "re_ads",
    label: "Real estate: ads and enquiry",
    fields: [
      { key: "re_enquiry_channel", label: "Enquiry channel", question: "How do you prefer to enquire after seeing an ad?", example: "WhatsApp first, call only after shortlisting" },
      { key: "re_site_visit", label: "Site visits", question: "How do you do site visits?", example: "Weekends with family; wants a cab pickup" },
      { key: "re_ad_hooks", label: "Hooks that work", question: "Which ad hooks make you stop and click?", example: "All-inclusive price, possession date, real walkthrough video" },
      { key: "re_lead_form_attitude", label: "Lead forms", question: "Would you fill in your name and number on a property ad? When?", example: "Only if the price is shown; hates 10 calls a day" },
    ],
  },
];
export const RE_PROFILE_KEYS = RE_GROUPS.flatMap((g) => g.fields.map((f) => f.key));
export const RE_QUESTION_SET_VERSION = "re-qs-1";
