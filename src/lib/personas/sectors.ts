/**
 * Sector layer (8 Dec 2026, founder: one shared crowd + a sector layer, not a pool per sector).
 * Every general-pool person can be relevant to several sectors. Relevance is computed from data they already
 * have (Meta interests + their own answers about what they buy, like, follow and search), so it needs no AI
 * calls and no database column. Real estate stays its own pool (industry_pool) because its buyers are a
 * different population.
 *
 * 🔴 The keyword lists, weights, threshold and relevant share are starting guesses: check them with the
 * offline distribution test and tune on back-tests.
 */
import type { Target } from "@/lib/engine/audience";
import { balancedPick } from "./skeleton";

export const SECTOR_VERSION = "sector-0.1";

export type SectorDef = {
  label: string;
  /** Meta top-level interests (schema.ts META_INTERESTS) this sector usually sits under. */
  interests: string[];
  /** Lower-case words / brands (English + Hinglish) that show the person buys or follows this sector. */
  keywords: string[];
};

export const SECTORS = {
  fashion: {
    label: "Fashion & apparel",
    interests: ["Shopping and fashion"],
    keywords: ["fashion", "clothes", "clothing", "kapde", "saree", "sari", "kurti", "kurta", "lehenga", "jeans", "t-shirt", "tshirt", "sneaker", "shoes", "footwear", "ethnic wear", "western wear", "outfit", "myntra", "ajio", "meesho", "zara", "h&m", "westside", "fabindia", "biba"],
  },
  beauty_personal_care: {
    label: "Beauty & personal care",
    interests: ["Shopping and fashion", "Fitness and wellness"],
    keywords: ["beauty", "skincare", "skin care", "makeup", "make-up", "lipstick", "kajal", "sunscreen", "serum", "face wash", "facewash", "moisturiser", "moisturizer", "hair oil", "hair care", "shampoo", "perfume", "grooming", "trimmer", "nykaa", "mamaearth", "lakme", "plum", "minimalist", "wow skin", "beardo"],
  },
  fmcg_grocery: {
    label: "FMCG & grocery",
    interests: ["Food and drink", "Family and relationships"],
    keywords: ["grocery", "groceries", "kirana", "atta", "masala", "spices", "ghee", "detergent", "soap", "toothpaste", "biscuit", "daily needs", "blinkit", "zepto", "bigbasket", "jiomart", "dmart", "instamart", "amul", "patanjali", "dabur", "surf excel", "colgate"],
  },
  food_beverage: {
    label: "Food & beverage",
    interests: ["Food and drink"],
    keywords: ["snack", "snacks", "chai", "coffee", "recipe", "recipes", "cooking", "restaurant", "street food", "biryani", "sweets", "mithai", "chocolate", "cold drink", "zomato", "swiggy", "dominos", "haldiram", "bikaji", "foodie", "baking"],
  },
  electronics: {
    label: "Electronics & gadgets",
    interests: ["Technology"],
    keywords: ["phone", "smartphone", "earbuds", "earphones", "headphones", "laptop", "tablet", "smartwatch", "gadget", "gadgets", "speaker", "power bank", "gaming", "boat", "redmi", "xiaomi", "samsung", "iphone", "oneplus", "realme", "vivo", "oppo"],
  },
  home_kitchen: {
    label: "Home & kitchen",
    interests: ["Family and relationships", "Hobbies and activities"],
    keywords: ["kitchen", "cookware", "utensils", "bartan", "mixer", "grinder", "pressure cooker", "water bottle", "tiffin", "lunch box", "decor", "home decor", "furniture", "bedsheet", "curtain", "prestige", "milton", "cello", "borosil", "pigeon", "ikea", "pepperfry", "home centre"],
  },
  health_fitness: {
    label: "Health & fitness",
    interests: ["Fitness and wellness", "Sports and outdoors"],
    keywords: ["gym", "workout", "yoga", "fitness", "protein", "whey", "cycling", "diet", "weight loss", "ayurveda", "ayurvedic", "supplement", "vitamins", "healthkart", "cult", "muscleblaze", "himalaya"],
  },
  education: {
    label: "Education & learning",
    interests: ["Family and relationships", "Business and industry"],
    keywords: ["exam", "exams", "coaching", "course", "courses", "tuition", "upsc", "ssc", "neet", "jee", "cat exam", "board exam", "school fees", "upskill", "certification", "english speaking", "byju", "unacademy", "physics wallah", "vedantu", "coursera", "udemy"],
  },
  finance: {
    label: "Finance & insurance",
    interests: ["Business and industry"],
    keywords: ["loan", "emi", "sip", "mutual fund", "mutual funds", "stock", "stocks", "share market", "trading", "investment", "investing", "insurance", "credit card", "fixed deposit", "gold loan", "zerodha", "groww", "upstox", "paytm money", "lic", "bajaj finserv"],
  },
  travel: {
    label: "Travel",
    interests: ["Hobbies and activities", "Sports and outdoors"],
    keywords: ["travel", "trip", "trips", "holiday", "vacation", "flight", "flights", "hotel", "hotels", "train ticket", "tatkal", "pilgrimage", "yatra", "makemytrip", "goibibo", "irctc", "oyo", "redbus", "ixigo", "backpacking"],
  },
  auto: {
    label: "Auto & two-wheelers",
    interests: ["Technology", "Hobbies and activities"],
    keywords: ["bike", "bikes", "motorcycle", "scooter", "scooty", "two-wheeler", "two wheeler", "helmet", "electric scooter", "royal enfield", "activa", "splendor", "pulsar", "maruti", "hyundai", "tata motors", "mahindra", "ola electric", "ather", "car accessories"],
  },
} as const satisfies Record<string, SectorDef>;

export type SectorKey = keyof typeof SECTORS;

/**
 * Sector question sets (8 Dec 2026, sq-0.1): a few extra answers a person gives about one sector, stored in
 * personas.profile under `sector_<key>` (no new column). Filled when a person is first picked for a run in
 * that sector, or when the builder creates people for it. The reaction prompt shows only the run's sector.
 */
export const SECTOR_QSET_VERSION = "sq-0.1";
type SectorQuestion = { key: string; question: string; example: string };
export const SECTOR_QUESTIONS: Record<SectorKey, SectorQuestion[]> = {
  fashion: [
    { key: "buys_for", question: "Who do you buy clothes and shoes for, and for what occasions?", example: "Myself and kids; office wear, festivals, weddings" },
    { key: "style", question: "Your style in a few words?", example: "Simple cotton kurtis, ethnic for functions" },
    { key: "where_buys", question: "Where do you buy (apps, malls, local shops)?", example: "Meesho and local market; Myntra in sales" },
    { key: "spend", question: "Typical spend per item?", example: "₹300–800, up to ₹2,500 for a saree" },
    { key: "fit_size_worry", question: "Worries about size, fit or fabric online?", example: "Size runs small; colour differs from photo" },
    { key: "brands", question: "Fashion brands you like or trust?", example: "Biba, Max, local boutique" },
  ],
  beauty_personal_care: [
    { key: "routine", question: "Your daily skin, hair or grooming routine?", example: "Face wash, sunscreen, coconut oil twice a week" },
    { key: "concerns", question: "Main skin or hair concerns?", example: "Tanning, hair fall" },
    { key: "where_buys", question: "Where do you buy beauty or care products?", example: "Nykaa sales, local chemist" },
    { key: "spend", question: "Monthly spend on these?", example: "₹500–800" },
    { key: "trust_signal", question: "What makes you trust a new product?", example: "Dermatologist-tested, real reviews, no chemicals claim" },
    { key: "brands", question: "Brands you use?", example: "Himalaya, Mamaearth, Parachute" },
  ],
  fmcg_grocery: [
    { key: "who_shops", question: "Who buys groceries at home, and how often?", example: "Me, weekly; husband picks up daily milk" },
    { key: "where_buys", question: "Kirana, supermarket or quick-commerce app?", example: "Kirana for daily, Blinkit when urgent" },
    { key: "switching", question: "Would you switch a daily brand, and why?", example: "Only for a clear discount or better quality" },
    { key: "pack_size", question: "Small packs or bulk?", example: "Bulk atta and oil monthly, small packs for trying" },
    { key: "monthly_spend", question: "Monthly grocery spend?", example: "₹6,000–8,000" },
    { key: "brands", question: "Household brands you trust?", example: "Aashirvaad, Surf Excel, Tata Salt" },
  ],
  food_beverage: [
    { key: "eating_habits", question: "How often do you order in or snack?", example: "Swiggy twice a week, evening namkeen daily" },
    { key: "taste", question: "Taste preferences?", example: "Spicy, veg only" },
    { key: "health_view", question: "Do you check health or ingredients?", example: "Avoid maida and too much sugar for kids" },
    { key: "spend", question: "Typical spend per order or snack pack?", example: "₹250 per order, ₹20–50 packs" },
    { key: "try_new", question: "What makes you try a new food or drink brand?", example: "A friend's recommendation, a sample, festive offer" },
    { key: "brands", question: "Food and drink brands you like?", example: "Haldiram's, Amul, Maggi" },
  ],
  electronics: [
    { key: "current_devices", question: "Which phone and gadgets do you use now?", example: "Redmi Note, boAt earbuds" },
    { key: "upgrade_trigger", question: "What makes you buy or upgrade?", example: "Phone getting slow, big sale" },
    { key: "research", question: "How do you research before buying?", example: "YouTube reviews, compare on Flipkart" },
    { key: "budget", question: "Usual budget for a phone or gadget?", example: "Phone ₹12–18K, earbuds under ₹1,500" },
    { key: "worries", question: "Worries buying electronics online?", example: "Fake product, warranty claims" },
    { key: "brands", question: "Brands you trust?", example: "Samsung, boAt, Mi" },
  ],
  home_kitchen: [
    { key: "home_setup", question: "Your home and kitchen setup?", example: "Small rented flat, gas stove, no dishwasher" },
    { key: "recent_buys", question: "Home or kitchen things bought lately?", example: "Steel bottles, a mixer jar, storage boxes" },
    { key: "quality_view", question: "What matters most: price, durability, looks?", example: "Durability first, then price" },
    { key: "where_buys", question: "Where do you buy home items?", example: "Amazon, local steel shop, DMart" },
    { key: "spend", question: "Typical spend on one item?", example: "₹300–1,500" },
    { key: "brands", question: "Home and kitchen brands you like?", example: "Prestige, Milton, Borosil" },
  ],
  health_fitness: [
    { key: "activity", question: "What exercise or activity do you do?", example: "Morning walk, yoga on weekends" },
    { key: "goals", question: "Health or fitness goals?", example: "Lose 5 kg, more energy" },
    { key: "products_used", question: "Health products or supplements you use?", example: "Protein powder sometimes, chyawanprash" },
    { key: "trust_signal", question: "Whose advice do you trust on health?", example: "Doctor, fitness YouTubers, family" },
    { key: "spend", question: "Monthly spend on health and fitness?", example: "₹800 (gym) + ₹500 supplements" },
    { key: "brands", question: "Brands you trust here?", example: "HealthKart, Dabur, Decathlon" },
  ],
  education: [
    { key: "learner", question: "Who in your home is studying or preparing, and for what?", example: "Son in class 11, preparing for JEE" },
    { key: "goal", question: "What outcome do you want?", example: "Good college seat, government job, better salary" },
    { key: "mode", question: "Online, offline coaching or self-study?", example: "Offline coaching + online test series" },
    { key: "budget", question: "Budget for courses or coaching per year?", example: "₹40,000–60,000" },
    { key: "decides", question: "Who decides and what convinces them?", example: "Parents decide; results of past students, demo class" },
    { key: "brands", question: "Education brands you know or trust?", example: "Physics Wallah, Allen, local institute" },
  ],
  finance: [
    { key: "products_used", question: "Financial products you use?", example: "Savings account, LIC policy, one SIP" },
    { key: "goals", question: "Money goals?", example: "Child's education, buying a house" },
    { key: "risk_view", question: "How do you feel about risk and markets?", example: "Prefer safe FDs, scared of stocks" },
    { key: "trust_signal", question: "Who do you trust with money advice?", example: "Bank manager, relative in finance, YouTube" },
    { key: "fears", question: "What worries you about apps or new providers?", example: "Fraud, hidden charges, data misuse" },
    { key: "brands", question: "Banks or apps you use?", example: "SBI, PhonePe, Groww" },
  ],
  travel: [
    { key: "trips", question: "How often do you travel, and why?", example: "Twice a year: hometown and one family trip" },
    { key: "mode", question: "How do you travel?", example: "Train mostly, flight if there's a sale" },
    { key: "booking", question: "How do you book?", example: "IRCTC, MakeMyTrip, a local agent for packages" },
    { key: "budget", question: "Budget per trip?", example: "₹10,000–20,000 for the family" },
    { key: "worries", question: "What worries you when booking?", example: "Hidden fees, bad hotels, refunds" },
    { key: "brands", question: "Travel apps or brands you use?", example: "IRCTC, redBus, OYO" },
  ],
  auto: [
    { key: "current_vehicle", question: "What do you ride or drive now?", example: "2016 Activa" },
    { key: "next_purchase", question: "Planning to buy a vehicle or accessories? When?", example: "A new bike in 6 months" },
    { key: "priorities", question: "What matters most: mileage, price, looks, resale?", example: "Mileage and low maintenance" },
    { key: "ev_view", question: "Views on electric two-wheelers or cars?", example: "Interested but worried about charging" },
    { key: "budget", question: "Budget?", example: "₹90K–1.2L on-road" },
    { key: "brands", question: "Brands you trust?", example: "Honda, Hero, Bajaj" },
  ],
};

export const sectorProfileKey = (s: SectorKey) => `sector_${s}`;
export function hasSectorAnswers(profile: Record<string, unknown> | null | undefined, s: SectorKey) {
  const v = (profile ?? {})[sectorProfileKey(s)];
  return Boolean(v && typeof v === "object" && Object.keys(v as object).length >= Math.ceil(SECTOR_QUESTIONS[s].length * 0.8));
}
export function sectorQuestionSpec(s: SectorKey) {
  return SECTOR_QUESTIONS[s].map((q) => `- ${q.key}: ${q.question} (e.g. "${q.example}")`).join("\n");
}
export const SECTOR_KEYS = Object.keys(SECTORS) as SectorKey[];
export const isSector = (x: unknown): x is SectorKey => typeof x === "string" && x in SECTORS;

/** At or above this, a person counts as relevant to the sector (an interest alone, or interest + one soft hint, is not enough). 🔴 */
export const SECTOR_RELEVANT_AT = 0.45;
/** Share of a sector run's people taken from relevant people; the rest come from the wider target, because Meta also shows ads to people outside the category. 🔴 */
export const SECTOR_RELEVANT_SHARE = 0.7;

/** Answers about what a person actually buys or searches for: a keyword here counts fully. */
const STRONG_KEYS = ["categories", "brands_liked", "recent_signals", "order_pattern"];
/** Answers about what they watch, follow or hope for: a keyword here counts half. */
const SOFT_KEYS = ["interests", "feed_profile", "content_genres", "creators_followed", "aspirations", "job_to_be_done"];

type ScorablePersona = { meta_interests?: string[] | null; profile?: Record<string, unknown> | null; shopping?: string | null; summary?: string | null };

const joinLower = (vals: unknown[]) =>
  vals
    .filter((v) => v !== null && v !== undefined && v !== "")
    .map((v) => (Array.isArray(v) ? v.join(", ") : String(v)))
    .join(" | ")
    .toLowerCase();

const wordHit = (text: string, kw: string) => {
  // Whole-word match for short keywords ("tv", "ev", "fd", "car"), substring for phrases and brands
  if (kw.length <= 3) return new RegExp(`(^|[^a-z])${kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z]|$)`).test(text);
  return text.includes(kw);
};

/** A person's own answers, lower-cased: strong (buying / searching) and soft (watching / following / hoping). */
export function signalText(p: ScorablePersona) {
  const prof = (p.profile ?? {}) as Record<string, unknown>;
  return { strong: joinLower([p.shopping, ...STRONG_KEYS.map((k) => prof[k])]), soft: joinLower(SOFT_KEYS.map((k) => prof[k])) };
}

/**
 * 0..1 relevance per sector: 0.3 if a Meta interest matches, plus up to 0.7 from keywords in the person's own
 * answers (each distinct keyword counts 1 in buying / searching answers, 0.5 in watching / following ones;
 * 3 = full). Relevant (≥ SECTOR_RELEVANT_AT) needs e.g. interest + one bought-category keyword, or two
 * bought-category keywords.
 */
export function sectorScores(p: ScorablePersona, text = signalText(p)): Record<SectorKey, number> {
  const interests = new Set(p.meta_interests ?? []);
  const out = {} as Record<SectorKey, number>;
  for (const k of SECTOR_KEYS) {
    const def: SectorDef = SECTORS[k];
    const interest = def.interests.some((i) => interests.has(i)) ? 0.3 : 0;
    let hits = 0;
    for (const kw of def.keywords) hits += wordHit(text.strong, kw) ? 1 : wordHit(text.soft, kw) ? 0.5 : 0;
    out[k] = Math.round((interest + 0.7 * Math.min(1, hits / 3)) * 100) / 100;
  }
  return out;
}

export function sectorScore(p: ScorablePersona, sector: SectorKey) {
  return sectorScores(p)[sector];
}

/** Every sector this person is relevant to (score ≥ SECTOR_RELEVANT_AT) — computed once and stored on the
 * person (personas.relevant_sectors) so matching can read it directly instead of re-scoring raw answers on
 * every run step. Nothing that feeds sectorScores() changes after a person is built, so this never goes stale. */
export function relevantSectorsOf(p: ScorablePersona): SectorKey[] {
  const scores = sectorScores(p);
  return SECTOR_KEYS.filter((k) => scores[k] >= SECTOR_RELEVANT_AT);
}

/** Numbered sectors (table public.sectors, migration 0033). 0 = general, 12 = real-estate pool. */
export const SECTOR_IDS: Record<SectorKey | "general" | "real_estate", number> = {
  general: 0, fashion: 1, beauty_personal_care: 2, fmcg_grocery: 3, food_beverage: 4, electronics: 5,
  home_kitchen: 6, health_fitness: 7, education: 8, finance: 9, travel: 10, auto: 11, real_estate: 12,
};

/** A person's sector IDs: real-estate pool first, then every relevant sector by score; 0 if none. */
export function sectorIdsOf(p: ScorablePersona & { industry_pool?: string | null }) {
  const scores = sectorScores(p);
  const ranked = SECTOR_KEYS.filter((k) => scores[k] >= SECTOR_RELEVANT_AT).sort((a, b) => scores[b] - scores[a]).map((k) => SECTOR_IDS[k]);
  const ids = [...(p.industry_pool === "real_estate" ? [SECTOR_IDS.real_estate] : []), ...ranked];
  return { sector_ids: ids.length ? ids : [SECTOR_IDS.general], primary_sector_id: ids[0] ?? SECTOR_IDS.general };
}

/** Fast path for "is this person relevant to this sector": reads the cached array when present (set for every
 * person built since 9 Dec 2026), otherwise scores their raw answers live (people from before that date). */
export function isSectorRelevant(p: ScorablePersona & { relevant_sectors?: string[] | null }, sector: SectorKey) {
  if (p.relevant_sectors?.length) return p.relevant_sectors.includes(sector);
  return sectorScore(p, sector) >= SECTOR_RELEVANT_AT;
}

/** Best-guess sector from a brand's free-text category (e.g. "Skincare" → beauty_personal_care), or null. */
/** Extra words that mark an AD as a sector (30 Dec 2026). Ad detection only: person tagging keeps SECTORS[].keywords. */
const AD_WORDS: Partial<Record<SectorKey, string[]>> = {
  finance: ["bank", "banking", "savings account", "current account", "kyc", "rbi", "sebi", "fintech", "demat", "credit score", "personal loan", "home loan", "fd", "interest rate", "nbfc", "wallet", "upi"],
  health_fitness: ["protein", "whey", "gym", "fitness", "supplement", "yoga"],
  education: ["coaching", "course", "jee", "neet", "upsc", "classes", "edtech", "certification"],
  travel: ["holiday", "flights", "hotel", "trip", "tour package"],
};

export function sectorFromCategory(category: string | null | undefined): SectorKey | null {
  const text = String(category ?? "").toLowerCase().trim();
  if (!text) return null;
  let best: SectorKey | null = null;
  let bestHits = 0;
  for (const k of SECTOR_KEYS) {
    const def: SectorDef = SECTORS[k];
    const hits = [...def.keywords, ...(AD_WORDS[k] ?? [])].filter((kw) => wordHit(text, kw)).length + (def.label.toLowerCase().split(/[^a-z]+/).some((w) => w.length > 3 && text.includes(w)) ? 2 : 0);
    if (hits > bestHits) {
      best = k;
      bestHits = hits;
    }
  }
  return best;
}

/**
 * Picks a sector run's people: SECTOR_RELEVANT_SHARE from people relevant to the sector, the rest from the
 * wider target, each part balanced to the data mix and in the brand panel's fixed order. If either part is
 * short, the other fills in. Returns the ids plus how many relevant people were picked.
 */
export function sectorPick<T extends ScorablePersona & { id: string; tier: string | null; gender: string | null; age: number | null; relevant_sectors?: string[] | null }>(
  matched: T[],
  target: Target,
  need: number,
  seed: string,
  sector: SectorKey,
) {
  const relevant = matched.filter((p) => isSectorRelevant(p, sector));
  const others = matched.filter((p) => !isSectorRelevant(p, sector));
  const wantRelevant = Math.min(relevant.length, Math.round(need * SECTOR_RELEVANT_SHARE));
  const fromRelevant = balancedPick(relevant, target, wantRelevant, `${seed}|${sector}|rel`);
  const fromOthers = balancedPick(others, target, need - fromRelevant.length, `${seed}|${sector}|gen`);
  const ids = [...fromRelevant, ...fromOthers];
  if (ids.length < need) {
    // Not enough people outside the sector: top up with more relevant people
    const used = new Set(ids);
    ids.push(...balancedPick(relevant.filter((p) => !used.has(p.id)), target, need - ids.length, `${seed}|${sector}|more`));
  }
  const relevantIds = new Set(relevant.map((p) => p.id));
  return { ids: ids.slice(0, need), relevantPicked: ids.slice(0, need).filter((id) => relevantIds.has(id)).length, relevantAvailable: relevant.length };
}
