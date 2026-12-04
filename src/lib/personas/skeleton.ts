/**
 * Population builder, step 1: the "skeleton" of a new person, sampled from Indian distributions
 * BEFORE the LLM writes anything. The LLM then writes a life story that must respect these facts.
 *
 * 🔴 v0 TABLES ARE ESTIMATES, hand-set to roughly follow public Indian sources (Census, PLFS, NFHS,
 * internet-usage reports). They are placeholders to be replaced by real microdata / our choice
 * surveys. Every persona stores its skeleton + SKELETON_VERSION so we can re-weight later.
 */
import type { Target } from "@/lib/engine/audience";
import { RE_POOL, livesIn, sampleReSkeleton, type ReFacts } from "./re-skeleton";

export const SKELETON_VERSION = "skel-1.2-meta";

/**
 * Every table below comes from a public source (listed in SOURCES and shown in Admin).
 * Where a number is DERIVED from a source (not printed in it), the comment says how.
 */
export const SOURCES = [
  { key: "cities", label: "Cities and weights", source: "Census of India 2011: city and urban-agglomeration populations (census2011.co.in tables). Weight = population." },
  { key: "tiers", label: "Tier = HRA class", source: "Ministry of Finance HRA classification (7th CPC, 2017): X = 8 cities (Tier 1), Y = 5–50 lakh (Tier 2), Z = rest (Tier 3)." },
  { key: "tier_mix", label: "Tier mix when the target is open", source: "IAMAI–Kantar Internet in India 2024: internet users by town class — top 9 metros 14%, small metros 9%, <10 lakh towns 22%, rural 55%." },
  { key: "rural_place", label: "Rural: which state", source: "Census 2011 state populations (weight). The village is placed near a listed town of that state. State rural share is not applied (proxy)." },
  { key: "meta_mix", label: "Age × gender (consumers, Meta audience)", source: "DataReportal Digital 2024 India: Facebook, Messenger and Instagram users by age and gender — 18–24: men 22.6%, women 10.3%; 25–34: 25.4% / 10.7%; 35–44: 11.6% / 4.4%; 45–54: 4.7% / 2.0%; 55–64: 2.1% / 1.0%; 65+: 1.4% / 0.6%." },
  { key: "gender", label: "Gender (general audience, not used for Meta runs)", source: "IAMAI–Kantar Internet in India 2024: 53% male, 47% female internet users." },
  { key: "age", label: "Age by tier", source: "IRS 2019 via IAMAI Digital in India 2019: internet users by age — metro 50L+ (Tier 1), urban (Tier 2), all-India (Tier 3), rural (Rural). Under-18 removed." },
  { key: "income", label: "Household income by tier", source: "PRICE ICE 360° 2021, Table 4 (households by income class, urban). Rural from the same table (rural households). Tier 1 uses PRICE's metro share of rich households (metros ≈8% of households hold 50% of Super Rich, 39% Sheer, 36% Clear, 32% Near Rich); other classes scaled from urban." },
  { key: "prices", label: "Rupees in today's prices", source: "RBI Handbook: CPI Combined (2012=100) average 155.3 in 2020-21 and 192.6 in 2024-25, so PRICE incomes are multiplied by 1.24 (2024-25 rupees)." },
  { key: "work", label: "Working or not", source: "Urban: PLFS bulletin Apr–Jun 2023 (CWS) — 15–29 yrs men 48.1%, women 14.7%; 15+ men 69.2%, women 21.1%. Rural: PLFS Jan–Dec 2023 (usual status, 15+) men 77.7%, women 46.4%; 15–29 all-India men 57.3%, women 25.6% (PLFS 2023-24)." },
  { key: "work_type", label: "Type of work", source: "PLFS annual report 2023-24 (usual status). Urban: men 46.8% salaried / 39.8% self-employed / 13.4% casual; women 49.4% / 42.3% / 8.3%. Rural: men 15.8% / 59.4% / 24.9%; women 7.8% / 73.5% / 18.7%." },
  { key: "b2b_size", label: "Business size", source: "Udyam Registration Portal (Oct 2026): 5,35,81,929 micro, 5,44,250 small, 41,973 medium; classes by turnover (micro ≤ ₹10 Cr, small ≤ ₹100 Cr, medium ≤ ₹500 Cr, from 1 Apr 2025)." },
  { key: "b2b_gender", label: "Business owner gender", source: "Udyam Registration Portal: women-owned ≈ 20.5% of registrations (2024). (UAP informal micro, ~63% women, excluded.)" },
] as const;

export type Tier = "Tier 1" | "Tier 2" | "Tier 3" | "Rural";
export const TIERS: Tier[] = ["Tier 1", "Tier 2", "Tier 3", "Rural"];
type W<T> = [T, number][];

const LANG: Record<string, string> = {
  Maharashtra: "Marathi, Hindi, English", Delhi: "Hindi, English", "West Bengal": "Bengali, Hindi, English", "Tamil Nadu": "Tamil, English",
  Karnataka: "Kannada, English, Hindi", Telangana: "Telugu, Hindi, English", "Andhra Pradesh": "Telugu, English", Gujarat: "Gujarati, Hindi, English",
  "Uttar Pradesh": "Hindi", Rajasthan: "Hindi", "Madhya Pradesh": "Hindi", Bihar: "Hindi", Punjab: "Punjabi, Hindi", Haryana: "Hindi, English",
  Kerala: "Malayalam, English", "Jammu and Kashmir": "Urdu, Kashmiri, Hindi", Jharkhand: "Hindi", Chhattisgarh: "Hindi", Chandigarh: "Hindi, Punjabi, English",
  Assam: "Assamese, Bengali, Hindi", Odisha: "Odia, Hindi", Uttarakhand: "Hindi", Puducherry: "Tamil, English", Meghalaya: "Khasi, English", Manipur: "Manipuri, English",
};

// Census 2011 populations (city list; urban agglomeration where the city isn't listed). Tier = HRA class.
const RAW: [string, string, number, Tier][] = [
  ["Mumbai", "Maharashtra", 18394912, "Tier 1"], ["Delhi", "Delhi", 16349831, "Tier 1"], ["Kolkata", "West Bengal", 14035959, "Tier 1"],
  ["Chennai", "Tamil Nadu", 8653521, "Tier 1"], ["Bengaluru", "Karnataka", 8520435, "Tier 1"], ["Hyderabad", "Telangana", 7674689, "Tier 1"],
  ["Ahmedabad", "Gujarat", 6361084, "Tier 1"], ["Pune", "Maharashtra", 5057709, "Tier 1"],
  ["Surat", "Gujarat", 4467797, "Tier 2"], ["Jaipur", "Rajasthan", 3046163, "Tier 2"], ["Lucknow", "Uttar Pradesh", 2817105, "Tier 2"], ["Kanpur", "Uttar Pradesh", 2765348, "Tier 2"],
  ["Nagpur", "Maharashtra", 2405665, "Tier 2"], ["Indore", "Madhya Pradesh", 1964086, "Tier 2"], ["Thane", "Maharashtra", 1841488, "Tier 2"], ["Bhopal", "Madhya Pradesh", 1798218, "Tier 2"],
  ["Visakhapatnam", "Andhra Pradesh", 1728128, "Tier 2"], ["Patna", "Bihar", 1684222, "Tier 2"], ["Vadodara", "Gujarat", 1670806, "Tier 2"], ["Ghaziabad", "Uttar Pradesh", 1648643, "Tier 2"],
  ["Ludhiana", "Punjab", 1618879, "Tier 2"], ["Agra", "Uttar Pradesh", 1585704, "Tier 2"], ["Nashik", "Maharashtra", 1486053, "Tier 2"], ["Faridabad", "Haryana", 1414050, "Tier 2"],
  ["Meerut", "Uttar Pradesh", 1305429, "Tier 2"], ["Rajkot", "Gujarat", 1286678, "Tier 2"], ["Varanasi", "Uttar Pradesh", 1198491, "Tier 2"], ["Srinagar", "Jammu and Kashmir", 1180570, "Tier 2"],
  ["Aurangabad", "Maharashtra", 1175116, "Tier 2"], ["Dhanbad", "Jharkhand", 1162472, "Tier 2"], ["Amritsar", "Punjab", 1132383, "Tier 2"], ["Navi Mumbai", "Maharashtra", 1120547, "Tier 2"],
  ["Prayagraj", "Uttar Pradesh", 1112544, "Tier 2"], ["Ranchi", "Jharkhand", 1073427, "Tier 2"], ["Gwalior", "Madhya Pradesh", 1069276, "Tier 2"], ["Jabalpur", "Madhya Pradesh", 1055525, "Tier 2"],
  ["Coimbatore", "Tamil Nadu", 1050721, "Tier 2"], ["Vijayawada", "Andhra Pradesh", 1034358, "Tier 2"], ["Jodhpur", "Rajasthan", 1033756, "Tier 2"], ["Madurai", "Tamil Nadu", 1017865, "Tier 2"],
  ["Raipur", "Chhattisgarh", 1010433, "Tier 2"], ["Kota", "Rajasthan", 1001694, "Tier 2"], ["Kochi", "Kerala", 2119724, "Tier 2"], ["Kozhikode", "Kerala", 2028399, "Tier 2"],
  ["Thiruvananthapuram", "Kerala", 1679754, "Tier 2"], ["Chandigarh", "Chandigarh", 961587, "Tier 2"], ["Guwahati", "Assam", 957352, "Tier 2"], ["Solapur", "Maharashtra", 951558, "Tier 2"],
  ["Hubballi-Dharwad", "Karnataka", 943788, "Tier 2"], ["Bareilly", "Uttar Pradesh", 903668, "Tier 2"], ["Mysuru", "Karnataka", 893062, "Tier 2"], ["Moradabad", "Uttar Pradesh", 887871, "Tier 2"],
  ["Gurugram", "Haryana", 876969, "Tier 2"], ["Aligarh", "Uttar Pradesh", 874408, "Tier 2"], ["Jalandhar", "Punjab", 862886, "Tier 2"], ["Tiruchirappalli", "Tamil Nadu", 847387, "Tier 2"],
  ["Bhubaneswar", "Odisha", 843402, "Tier 2"], ["Salem", "Tamil Nadu", 829267, "Tier 2"], ["Warangal", "Telangana", 753438, "Tier 2"], ["Dehradun", "Uttarakhand", 706124, "Tier 2"],
  ["Siliguri", "West Bengal", 705579, "Tier 2"], ["Gorakhpur", "Uttar Pradesh", 694889, "Tier 2"], ["Guntur", "Andhra Pradesh", 670073, "Tier 2"], ["Jammu", "Jammu and Kashmir", 657314, "Tier 2"],
  ["Puducherry", "Puducherry", 657209, "Tier 2"], ["Cuttack", "Odisha", 653149, "Tier 2"], ["Mangaluru", "Karnataka", 623841, "Tier 2"], ["Belagavi", "Karnataka", 610350, "Tier 2"],
  ["Bhavnagar", "Gujarat", 605882, "Tier 2"], ["Jamnagar", "Gujarat", 600943, "Tier 2"], ["Kolhapur", "Maharashtra", 561837, "Tier 2"], ["Ajmer", "Rajasthan", 551101, "Tier 2"],
  ["Jhansi", "Uttar Pradesh", 547638, "Tier 2"], ["Kalaburagi", "Karnataka", 543147, "Tier 2"], ["Erode", "Tamil Nadu", 521891, "Tier 2"], ["Sangli", "Maharashtra", 513961, "Tier 2"],
  ["Tirunelveli", "Tamil Nadu", 497826, "Tier 3"], ["Muzaffarnagar", "Uttar Pradesh", 495543, "Tier 3"], ["Vellore", "Tamil Nadu", 484690, "Tier 3"], ["Kurnool", "Andhra Pradesh", 484327, "Tier 3"],
  ["Rajahmundry", "Andhra Pradesh", 476873, "Tier 3"], ["Gaya", "Bihar", 475987, "Tier 3"], ["Udaipur", "Rajasthan", 474531, "Tier 3"], ["Tirupati", "Andhra Pradesh", 461900, "Tier 3"],
  ["Mathura", "Uttar Pradesh", 456706, "Tier 3"], ["Bilaspur", "Chhattisgarh", 453946, "Tier 3"], ["Patiala", "Punjab", 446246, "Tier 3"], ["Panipat", "Haryana", 444524, "Tier 3"],
  ["Kakinada", "Andhra Pradesh", 443028, "Tier 3"], ["Imphal", "Manipur", 418739, "Tier 3"], ["Bhagalpur", "Bihar", 412209, "Tier 3"], ["Thoothukudi", "Tamil Nadu", 411628, "Tier 3"],
  ["Muzaffarpur", "Bihar", 396590, "Tier 3"], ["Yamunanagar", "Haryana", 383353, "Tier 3"], ["Ahmednagar", "Maharashtra", 379845, "Tier 3"], ["Sagar", "Madhya Pradesh", 370208, "Tier 3"],
  ["Korba", "Chhattisgarh", 365253, "Tier 3"], ["Kottayam", "Kerala", 357302, "Tier 3"], ["Shillong", "Meghalaya", 354759, "Tier 3"], ["Rampur", "Uttar Pradesh", 349258, "Tier 3"],
  ["Shahjahanpur", "Uttar Pradesh", 347852, "Tier 3"], ["Bardhaman", "West Bengal", 346639, "Tier 3"], ["Kadapa", "Andhra Pradesh", 344893, "Tier 3"], ["Alwar", "Rajasthan", 341422, "Tier 3"],
  ["Anantapur", "Andhra Pradesh", 340613, "Tier 3"], ["Ichalkaranji", "Maharashtra", 325499, "Tier 3"], ["Purnia", "Bihar", 312669, "Tier 3"], ["Haridwar", "Uttarakhand", 310796, "Tier 3"],
  ["Darbhanga", "Bihar", 308011, "Tier 3"], ["Hisar", "Haryana", 307024, "Tier 3"], ["Karnal", "Haryana", 302140, "Tier 3"],
];
const CITIES: Record<Tier, W<{ city: string; state: string; langs: string }>> = { "Tier 1": [], "Tier 2": [], "Tier 3": [], Rural: [] };
for (const [city, state, pop, tier] of RAW) CITIES[tier].push([{ city, state, langs: LANG[state] ?? "Hindi, English" }, pop]);

/** Census 2011 state populations, used to place rural people (state rural share not applied). */
const STATE_POP: Record<string, number> = {
  "Uttar Pradesh": 199812341, Maharashtra: 112374333, Bihar: 104099452, "West Bengal": 91276115, "Andhra Pradesh": 84580777, "Madhya Pradesh": 72626809,
  "Tamil Nadu": 72147030, Rajasthan: 68548437, Karnataka: 61095297, Gujarat: 60439692, Odisha: 41974218, Kerala: 33406061, Jharkhand: 32988134,
  Assam: 31205576, Punjab: 27743338, Chhattisgarh: 25545198, Haryana: 25351462, "Jammu and Kashmir": 12541302, Uttarakhand: 10086292, Meghalaya: 2966889, Manipur: 2855794,
};
// A rural person lives in a village near a listed town of a state (Telangana sits inside 2011 Andhra Pradesh)
for (const [state, pop] of Object.entries(STATE_POP)) {
  const towns = RAW.filter(([, st, , t]) => (st === state || (state === "Andhra Pradesh" && st === "Telangana")) && t !== "Tier 1");
  for (const [town, st] of towns) CITIES.Rural.push([{ city: `village near ${town}`, state: st, langs: LANG[st] ?? "Hindi" }, pop / towns.length]);
}

/** IAMAI–Kantar 2024 town class: top 9 metros 14%, small metros 9%, <10 lakh towns 22%, rural 55%. */
const TIER_MIX: Record<Tier, number> = { "Tier 1": 14, "Tier 2": 9, "Tier 3": 22, Rural: 55 };

/** IRS 2019 age spread of internet users (%), under-18 removed: 16–19 counted half as 18–19. */
const AGE_BANDS: Record<Tier, W<[number, number]>> = {
  "Tier 1": [[[18, 19], 6], [[20, 29], 32], [[30, 39], 23], [[40, 49], 13], [[50, 65], 10]], // metro 50L+
  "Tier 2": [[[18, 19], 7], [[20, 29], 33], [[30, 39], 21], [[40, 49], 12], [[50, 65], 9]], // urban
  "Tier 3": [[[18, 19], 8.5], [[20, 29], 34], [[30, 39], 20], [[40, 49], 9], [[50, 65], 6]], // all-India
  Rural: [[[18, 19], 9.5], [[20, 29], 36], [[30, 39], 18], [[40, 49], 7], [[50, 65], 4]], // rural
};

/** RBI: CPI Combined 2020-21 = 155.3, 2024-25 = 192.6 → PRICE incomes in 2024-25 rupees. */
export const CPI_FACTOR = 192.6 / 155.3;

/** PRICE ICE 360° 2021 income classes, household ₹ per month (annual ÷ 12) at 2020-21 prices; × CPI_FACTOR when sampled. */
const CLASSES: { name: string; band: [number, number] }[] = [
  { name: "Destitute", band: [5000, 10417] },
  { name: "Aspirer", band: [10417, 41667] },
  { name: "Seeker", band: [41667, 125000] },
  { name: "Striver", band: [125000, 250000] },
  { name: "Near Rich", band: [250000, 416667] },
  { name: "Clear Rich", band: [416667, 833333] },
  { name: "Sheer Rich", band: [833333, 1666667] },
  { name: "Super Rich", band: [1666667, 3333333] },
];
/** % of households per class. Tier 2/3 = urban minus metro; Tier 1 = metro (derivation in SOURCES). */
const INCOME_MIX: Record<Tier, number[]> = {
  "Tier 1": [5.3, 40.0, 31.8, 6.7, 4.2, 4.6, 3.9, 3.7],
  "Tier 2": [6.1, 46.0, 36.6, 7.7, 1.1, 1.1, 0.8, 0.6],
  "Tier 3": [6.1, 46.0, 36.6, 7.7, 1.1, 1.1, 0.8, 0.6],
  Rural: [19.7, 56.6, 19.1, 2.8, 0.64, 0.53, 0.42, 0.19], // PRICE Table 4, rural households
};

/** PLFS: share working, and type of work among workers, urban vs rural. */
const WORKING = {
  urban: { M: { young: 48.1, adult: 69.2 }, F: { young: 14.7, adult: 21.1 } },
  rural: { M: { young: 57.3, adult: 77.7 }, F: { young: 25.6, adult: 46.4 } },
};
const SAL = "salaried employee (private or government)";
const WORK_TYPE = {
  urban: {
    M: [[SAL, 46.8], ["self-employed / own business", 39.8], ["casual or daily-wage worker", 13.4]] as W<string>,
    F: [[SAL, 49.4], ["self-employed / own business", 42.3], ["casual or daily-wage worker", 8.3]] as W<string>,
  },
  rural: {
    M: [[SAL, 15.8], ["self-employed (farming, shop or own work)", 59.4], ["casual or daily-wage worker", 24.9]] as W<string>,
    F: [[SAL, 7.8], ["self-employed (farming, family enterprise or own work)", 73.5], ["casual or daily-wage worker", 18.7]] as W<string>,
  },
};

/** Udyam classes by turnover (from 1 Apr 2025) and registrations. */
export const B2B_SIZES = ["Micro (turnover up to ₹10 Cr)", "Small (₹10–100 Cr)", "Medium (₹100–500 Cr)", "Large (over ₹500 Cr)"] as const;
const UDYAM_MIX: W<string> = [[B2B_SIZES[0], 53581929], [B2B_SIZES[1], 544250], [B2B_SIZES[2], 41973]];
const B2B_WOMEN_PCT = 20.5;

/** Who is on Meta in India (DataReportal 2024): share of users by age band × gender. Used for every consumer persona. */
const META_AGE_GENDER: [[number, number], "M" | "F", number][] = [
  [[18, 24], "M", 22.6], [[18, 24], "F", 10.3],
  [[25, 34], "M", 25.4], [[25, 34], "F", 10.7],
  [[35, 44], "M", 11.6], [[35, 44], "F", 4.4],
  [[45, 54], "M", 4.7], [[45, 54], "F", 2.0],
  [[55, 64], "M", 2.1], [[55, 64], "F", 1.0],
  [[65, 65], "M", 1.4], [[65, 65], "F", 0.6],
];
/** Channel whose audience mix new people follow. Meta now; others (YouTube, general research) later. */
export const CHANNEL = "meta";
const B2B_ROLE_LIST = ["Founder / owner", "Marketing head / CMO", "Performance marketing manager", "Brand manager", "Business head", "E-commerce / D2C manager", "Sales head"];
export const B2B_INDUSTRIES = ["D2C / consumer brand", "retail", "real estate", "fintech / NBFC", "education", "healthcare", "hospitality / F&B", "manufacturing", "SaaS / tech", "professional services"];

function pick<T>(rnd: () => number, items: W<T>): T {
  const total = items.reduce((s, [, w]) => s + w, 0);
  let r = rnd() * total;
  for (const [v, w] of items) {
    r -= w;
    if (r <= 0) return v;
  }
  return items[items.length - 1][0];
}

/** Small seeded RNG so a build can be reproduced. */
export function rngFrom(seed: string) {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
}

export type Skeleton = {
  persona_type: "b2c" | "b2b";
  gender: "F" | "M";
  age: number;
  /** Tier 1/2/3/Rural, or "Overseas" for NRIs in the real-estate pool. */
  tier: Tier | "Overseas";
  city: string;
  state: string;
  languages: string;
  income_month_inr: number;
  occupation: string;
  income_class: string;
  // B2B only
  role?: string;
  company_size?: string;
  industry?: string;
  // Industry pool (real estate): fixed buying facts, see re-skeleton.ts
  re?: ReFacts;
};

export function ageBand(age: number) {
  if (age < 25) return "18-24";
  if (age < 35) return "25-34";
  if (age < 45) return "35-44";
  if (age < 55) return "45-54";
  return "55+";
}

export function segmentKey(s: { persona_type: string; gender: string | null; age: number | null; tier: string | null }) {
  return [s.persona_type, s.gender ?? "?", s.age ? ageBand(s.age) : "?", s.tier ?? "?"].join("|");
}

function between(rnd: () => number, [lo, hi]: [number, number], log = false) {
  return log ? Math.round(Math.exp(Math.log(lo) + rnd() * (Math.log(hi) - Math.log(lo)))) : Math.round(lo + rnd() * (hi - lo));
}

function sampleAge(rnd: () => number, tier: Tier, lo: number, hi: number, forcedBand?: [number, number]) {
  const a = Math.max(lo, forcedBand?.[0] ?? 0);
  const b = Math.min(hi, forcedBand?.[1] ?? 99);
  const bands = AGE_BANDS[tier].map(([[x, y], w]) => [[Math.max(x, a), Math.min(y, b)] as [number, number], w] as [[number, number], number]).filter(([[x, y]]) => x <= y);
  return bands.length ? between(rnd, pick(rnd, bands)) : Math.max(a, Math.min(b, 30));
}

function sampleIncome(rnd: () => number, tier: Tier, min = 0) {
  const classes = CLASSES.map((c, i) => [c, INCOME_MIX[tier][i]] as [(typeof CLASSES)[number], number]).filter(([c]) => c.band[1] * CPI_FACTOR >= min);
  const c = pick(rnd, classes.length ? classes : [[CLASSES[2], 1]]);
  return { amount: Math.max(min, Math.round((between(rnd, c.band, true) * CPI_FACTOR) / 1000) * 1000), incomeClass: c.name };
}

function sampleWork(rnd: () => number, gender: "F" | "M", age: number, income: number, tier: Tier) {
  const area = tier === "Rural" ? "rural" : "urban";
  const working = rnd() * 100 < (age < 30 ? WORKING[area][gender].young : WORKING[area][gender].adult);
  if (!working) return age <= 24 ? "college student" : gender === "F" ? "homemaker" : age >= 58 ? "retired" : age <= 29 ? "studying or preparing for jobs" : "not working at present";
  let w = pick(rnd, WORK_TYPE[area][gender]);
  // Casual/daily-wage work does not sit with Seeker-or-higher household income
  if (w.startsWith("casual") && income >= 41667 * CPI_FACTOR) w = pick(rnd, WORK_TYPE[area][gender].filter(([x]) => !x.startsWith("casual")));
  return w;
}

/** Samples one person's fixed facts inside the target, from the sourced tables. `cell` forces a gap cell. */
export function sampleSkeleton(target: Target, rnd: () => number, cell?: { gender?: "F" | "M"; band?: [number, number]; tier?: string }): Skeleton {
  // Industry pool: people in the market for property, sampled from real-estate demand data (re-skeleton.ts)
  if (target.industry === RE_POOL) return { persona_type: "b2c", ...sampleReSkeleton(target, rnd, cell) };
  const type = target.customer_type === "b2b" ? "b2b" : "b2c";
  const allowed = (target.genders?.length ? target.genders : ["F", "M"]).filter((g): g is "F" | "M" => g === "F" || g === "M");
  let tiers = (target.tiers?.length ? target.tiers : TIERS) as Tier[];
  // Meta location targeting (where people live): only tiers that have a matching city
  const locFits = (t: Tier) => CITIES[t].some(([c]) => livesIn({ city: c.city, state: c.state, tier: t }, target.locations ?? []));
  if (target.locations?.length && tiers.some(locFits)) tiers = tiers.filter(locFits);
  const tier = cell?.tier && (tiers as string[]).includes(cell.tier) ? (cell.tier as Tier) : pick(rnd, tiers.map((t) => [t, TIER_MIX[t]] as [Tier, number]));
  let gender: "F" | "M";
  let age: number;
  if (type === "b2c") {
    // Consumers: age and gender together, in Meta's India audience proportions, inside the target
    const lo = Math.max(target.age_min ?? 18, cell?.band?.[0] ?? 0);
    const hi = Math.min(target.age_max ?? 65, cell?.band?.[1] ?? 99);
    const rows = META_AGE_GENDER.filter(([[a, b], g]) => (cell?.gender ? g === cell.gender : allowed.includes(g)) && b >= lo && a <= hi)
      .map(([[a, b], g, w]) => [[[Math.max(a, lo), Math.min(b, hi)], g], w * ((Math.min(b, hi) - Math.max(a, lo) + 1) / (b - a + 1))] as [[[number, number], "F" | "M"], number]);
    const [band, g] = rows.length ? pick(rnd, rows) : [[lo, Math.max(lo, hi)] as [number, number], cell?.gender ?? allowed[0] ?? "M"];
    gender = g;
    age = between(rnd, band);
  } else {
    const genderWeights: W<"F" | "M"> = [["F", B2B_WOMEN_PCT], ["M", 100 - B2B_WOMEN_PCT]];
    gender = cell?.gender ?? pick(rnd, genderWeights.filter(([x]) => allowed.includes(x)));
    age = sampleAge(rnd, tier, target.age_min ?? 22, target.age_max ?? 65, cell?.band);
  }
  let pool = CITIES[tier];
  if (target.locations?.length) {
    const fits = pool.filter(([c]) => livesIn({ city: c.city, state: c.state, tier }, target.locations!));
    if (fits.length) pool = fits;
  }
  if (target.languages?.length) {
    const wanted = target.languages.map((l) => l.toLowerCase());
    const fits = pool.filter(([c]) => wanted.some((l) => c.langs.toLowerCase().includes(l)));
    if (fits.length) pool = fits;
  }
  const place = pick(rnd, pool);
  const { amount, incomeClass } = sampleIncome(rnd, tier, target.income_min ?? 0);
  const base = { gender, age, tier, city: place.city, state: place.state, languages: place.langs, income_month_inr: amount, income_class: incomeClass };

  if (type === "b2b") {
    const size = target.company_sizes?.length ? target.company_sizes[Math.floor(rnd() * target.company_sizes.length)] : pick(rnd, UDYAM_MIX);
    const roles = target.roles?.length ? target.roles : size === B2B_SIZES[0] ? ["Founder / owner"] : B2B_ROLE_LIST; // micro firms are run by their owners
    const role = roles[Math.floor(rnd() * roles.length)];
    const industry = target.industries?.length ? target.industries[Math.floor(rnd() * target.industries.length)] : undefined; // open: the AI picks a fitting one
    return { persona_type: "b2b", ...base, occupation: `${role}${industry ? `, ${industry}` : ""}`, role, company_size: size, industry };
  }
  return { persona_type: "b2c", ...base, occupation: sampleWork(rnd, gender, age, amount, tier) };
}

/**
 * Gap plan: which (gender × age band × tier) cells of the target are thinnest in the pool.
 * New people are drawn mostly into those cells, so the pool fills out instead of piling up.
 */
export function gapCells(target: Target, existing: { gender: string | null; age: number | null; tier: string | null }[]) {
  const genders = (target.genders?.length ? target.genders : ["F", "M"]) as ("F" | "M")[];
  const tiers = (target.tiers?.length ? target.tiers : TIERS) as Tier[];
  const lo = target.age_min ?? 18;
  const hi = target.age_max ?? 60;
  const bands: [number, number][] = [[18, 24], [25, 34], [35, 44], [45, 54], [55, 65]]
    .map(([a, b]) => [Math.max(a, lo), Math.min(b, hi)] as [number, number])
    .filter(([a, b]) => a <= b);
  const cells = genders.flatMap((g) => tiers.flatMap((t) => bands.map((band) => ({ gender: g, tier: t, band }))));
  return cells.map((c) => ({
    ...c,
    have: existing.filter((p) => p.gender === c.gender && p.tier === c.tier && (p.age ?? 0) >= c.band[0] && (p.age ?? 0) <= c.band[1]).length,
  }));
}

/** Picks a cell, favouring the thinnest (weight = 1 / (have + 1)). */
export function pickCell(rnd: () => number, cells: ReturnType<typeof gapCells>) {
  if (!cells.length) return undefined;
  return pick(rnd, cells.map((c) => [c, 1 / (c.have + 1)] as [typeof c, number]));
}

/* ───────── One method: the real data mix decides both who we build and who sees the ads ───────── */

const BAND_RANGE: Record<string, [number, number]> = { "18-24": [18, 24], "25-34": [25, 34], "35-44": [35, 44], "45-54": [45, 54], "55+": [55, 75] };

export function cellOf(p: { tier: string | null; gender: string | null; age: number | null }) {
  return `${p.tier ?? "?"}|${p.gender ?? "?"}|${p.age ? ageBand(p.age) : "?"}`;
}

/** Share of each tier × gender × age-band cell that the sourced data expects for this target. */
export function expectedMix(target: Target, samples = 3000) {
  const rnd = rngFrom(`mix-${JSON.stringify({ ...target, description: undefined })}`);
  const counts = new Map<string, number>();
  for (let i = 0; i < samples; i++) {
    const s = sampleSkeleton(target, rnd);
    const k = cellOf(s);
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  return new Map([...counts].map(([k, n]) => [k, n / samples]));
}

/** Build plan: which cells to fill so the pool for this target moves toward the data mix. */
export function buildCells(target: Target, existing: { tier: string | null; gender: string | null; age: number | null }[], count: number) {
  const mix = expectedMix(target);
  const have = new Map<string, number>();
  for (const p of existing) have.set(cellOf(p), (have.get(cellOf(p)) ?? 0) + 1);
  const total = existing.length + count;
  const plan: { tier: string; gender: "F" | "M"; band: [number, number] }[] = [];
  const deficit = new Map([...mix].map(([k, share]) => [k, Math.max(0, share * total - (have.get(k) ?? 0))]));
  for (let i = 0; i < count; i++) {
    const [k] = [...deficit].sort((a, b) => b[1] - a[1])[0] ?? [];
    if (!k) break;
    deficit.set(k, (deficit.get(k) ?? 0) - 1);
    const [tier, gender, band] = k.split("|");
    plan.push({ tier, gender: gender as "F" | "M", band: BAND_RANGE[band] ?? [18, 65] });
  }
  return plan;
}

/** Picks `need` people from the matched pool in the proportions the data expects (no group over-represented). */
export function balancedPick<T extends { id: string; tier: string | null; gender: string | null; age: number | null }>(matched: T[], target: Target, need: number, seed: string) {
  // Each person gets a fixed random rank for this seed (hash of seed + person id). Unlike a shuffle, the order of
  // existing people doesn't change when new people join the pool, so a brand panel stays the same over time.
  const rank = new Map(matched.map((p) => [p.id, rngFrom(`${seed}|${p.id}`)()]));
  const shuffled = [...matched].sort((a, b) => rank.get(a.id)! - rank.get(b.id)!);
  if (shuffled.length <= need) return shuffled.map((p) => p.id);
  const mix = expectedMix(target);
  const byCell = new Map<string, T[]>();
  for (const p of shuffled) byCell.set(cellOf(p), [...(byCell.get(cellOf(p)) ?? []), p]);
  const out: string[] = [];
  for (const [k, share] of mix) out.push(...(byCell.get(k) ?? []).splice(0, Math.round(share * need)).map((p) => p.id));
  const used = new Set(out);
  for (const p of shuffled) if (out.length < need && !used.has(p.id)) out.push(p.id);
  return out.slice(0, need);
}
