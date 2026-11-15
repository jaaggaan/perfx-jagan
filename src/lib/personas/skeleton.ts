/**
 * Population builder, step 1: the "skeleton" of a new person, sampled from Indian distributions
 * BEFORE the LLM writes anything. The LLM then writes a life story that must respect these facts.
 *
 * 🔴 v0 TABLES ARE ESTIMATES, hand-set to roughly follow public Indian sources (Census, PLFS, NFHS,
 * internet-usage reports). They are placeholders to be replaced by real microdata / our choice
 * surveys. Every persona stores its skeleton + SKELETON_VERSION so we can re-weight later.
 */
import type { Target } from "@/lib/engine/audience";

export const SKELETON_VERSION = "skel-0.1-estimates";

type W<T> = [T, number][];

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

// City → state, main languages. Weights 🔴 roughly by online-shopper population.
const CITIES: Record<"Tier 1" | "Tier 2" | "Tier 3", W<{ city: string; state: string; langs: string }>> = {
  "Tier 1": [
    [{ city: "Mumbai", state: "Maharashtra", langs: "Hindi, Marathi, English" }, 16],
    [{ city: "Delhi", state: "Delhi", langs: "Hindi, English" }, 18],
    [{ city: "Bengaluru", state: "Karnataka", langs: "Kannada, English, Hindi" }, 14],
    [{ city: "Hyderabad", state: "Telangana", langs: "Telugu, Hindi, English" }, 11],
    [{ city: "Chennai", state: "Tamil Nadu", langs: "Tamil, English" }, 10],
    [{ city: "Kolkata", state: "West Bengal", langs: "Bengali, Hindi, English" }, 9],
    [{ city: "Pune", state: "Maharashtra", langs: "Marathi, Hindi, English" }, 8],
    [{ city: "Ahmedabad", state: "Gujarat", langs: "Gujarati, Hindi" }, 7],
    [{ city: "Gurugram", state: "Haryana", langs: "Hindi, English" }, 4],
    [{ city: "Noida", state: "Uttar Pradesh", langs: "Hindi, English" }, 3],
  ],
  "Tier 2": [
    [{ city: "Jaipur", state: "Rajasthan", langs: "Hindi" }, 9],
    [{ city: "Lucknow", state: "Uttar Pradesh", langs: "Hindi" }, 9],
    [{ city: "Indore", state: "Madhya Pradesh", langs: "Hindi" }, 7],
    [{ city: "Surat", state: "Gujarat", langs: "Gujarati, Hindi" }, 7],
    [{ city: "Kochi", state: "Kerala", langs: "Malayalam, English" }, 6],
    [{ city: "Coimbatore", state: "Tamil Nadu", langs: "Tamil, English" }, 6],
    [{ city: "Chandigarh", state: "Chandigarh", langs: "Hindi, Punjabi, English" }, 5],
    [{ city: "Nagpur", state: "Maharashtra", langs: "Marathi, Hindi" }, 6],
    [{ city: "Bhopal", state: "Madhya Pradesh", langs: "Hindi" }, 5],
    [{ city: "Patna", state: "Bihar", langs: "Hindi" }, 6],
    [{ city: "Bhubaneswar", state: "Odisha", langs: "Odia, Hindi, English" }, 5],
    [{ city: "Visakhapatnam", state: "Andhra Pradesh", langs: "Telugu, English" }, 5],
    [{ city: "Ludhiana", state: "Punjab", langs: "Punjabi, Hindi" }, 5],
    [{ city: "Guwahati", state: "Assam", langs: "Assamese, Hindi, English" }, 4],
    [{ city: "Mysuru", state: "Karnataka", langs: "Kannada, English" }, 4],
    [{ city: "Vadodara", state: "Gujarat", langs: "Gujarati, Hindi" }, 4],
  ],
  "Tier 3": [
    [{ city: "Bareilly", state: "Uttar Pradesh", langs: "Hindi" }, 6],
    [{ city: "Gorakhpur", state: "Uttar Pradesh", langs: "Hindi, Bhojpuri" }, 6],
    [{ city: "Muzaffarpur", state: "Bihar", langs: "Hindi, Bhojpuri" }, 5],
    [{ city: "Bikaner", state: "Rajasthan", langs: "Hindi, Rajasthani" }, 4],
    [{ city: "Jalandhar", state: "Punjab", langs: "Punjabi, Hindi" }, 4],
    [{ city: "Satna", state: "Madhya Pradesh", langs: "Hindi" }, 4],
    [{ city: "Kolhapur", state: "Maharashtra", langs: "Marathi" }, 4],
    [{ city: "Hubballi", state: "Karnataka", langs: "Kannada" }, 4],
    [{ city: "Tirunelveli", state: "Tamil Nadu", langs: "Tamil" }, 4],
    [{ city: "Thrissur", state: "Kerala", langs: "Malayalam" }, 4],
    [{ city: "Guntur", state: "Andhra Pradesh", langs: "Telugu" }, 4],
    [{ city: "Cuttack", state: "Odisha", langs: "Odia" }, 3],
    [{ city: "Siliguri", state: "West Bengal", langs: "Bengali, Hindi" }, 3],
    [{ city: "Haldwani", state: "Uttarakhand", langs: "Hindi" }, 3],
    [{ city: "Karnal", state: "Haryana", langs: "Hindi" }, 3],
  ],
};

// Household income per month (₹), by tier. 🔴 estimates for online-active households.
const INCOME: Record<string, W<[number, number]>> = {
  "Tier 1": [[[20000, 40000], 22], [[40000, 75000], 32], [[75000, 150000], 30], [[150000, 400000], 16]],
  "Tier 2": [[[15000, 30000], 30], [[30000, 60000], 36], [[60000, 120000], 25], [[120000, 300000], 9]],
  "Tier 3": [[[10000, 25000], 40], [[25000, 50000], 35], [[50000, 100000], 20], [[100000, 200000], 5]],
};

const B2C_OCCUPATIONS: W<string> = [
  ["salaried private-sector employee", 30],
  ["small business / shop owner", 14],
  ["government employee", 7],
  ["self-employed professional or freelancer", 9],
  ["homemaker", 14],
  ["college student", 10],
  ["gig / delivery / field worker", 6],
  ["teacher", 5],
  ["IT / tech professional", 5],
];

const B2B_ROLES: W<string> = [
  ["founder / owner", 34],
  ["marketing head / CMO", 16],
  ["growth or performance marketing manager", 14],
  ["business head / GM", 10],
  ["brand manager", 10],
  ["sales head", 8],
  ["e-commerce / D2C manager", 8],
];
const B2B_SIZES: W<string> = [["1–10 people", 30], ["11–50 people", 32], ["51–200 people", 22], ["201–1000 people", 11], ["1000+ people", 5]];
const B2B_REVENUE: Record<string, W<string>> = {
  "1–10 people": [["under ₹1 Cr/yr", 55], ["₹1–5 Cr/yr", 35], ["₹5–25 Cr/yr", 10]],
  "11–50 people": [["₹1–5 Cr/yr", 35], ["₹5–25 Cr/yr", 45], ["₹25–100 Cr/yr", 20]],
  "51–200 people": [["₹5–25 Cr/yr", 30], ["₹25–100 Cr/yr", 50], ["₹100 Cr+/yr", 20]],
  "201–1000 people": [["₹25–100 Cr/yr", 40], ["₹100 Cr+/yr", 60]],
  "1000+ people": [["₹100 Cr+/yr", 100]],
};
export const B2B_INDUSTRIES = ["D2C / consumer brand", "retail", "real estate", "fintech / NBFC", "education", "healthcare", "hospitality / F&B", "manufacturing", "SaaS / tech", "professional services"];

export type Skeleton = {
  persona_type: "b2c" | "b2b";
  gender: "F" | "M";
  age: number;
  tier: "Tier 1" | "Tier 2" | "Tier 3";
  city: string;
  state: string;
  languages: string;
  income_month_inr: number;
  occupation: string;
  life_stage: string;
  // B2B only
  role?: string;
  company_size?: string;
  revenue_band?: string;
  industry?: string;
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

function lifeStage(rnd: () => number, age: number, occupation: string) {
  if (occupation === "college student") return "single, lives with parents";
  if (age < 26) return pick(rnd, [["single, lives with parents", 55], ["single, lives in a PG or shared flat", 30], ["newly married", 15]]);
  if (age < 34) return pick(rnd, [["married, no kids", 25], ["married, young kids", 45], ["single, working", 30]]);
  if (age < 46) return pick(rnd, [["married, school-going kids", 70], ["married, no kids", 10], ["single", 8], ["joint family, kids", 12]]);
  return pick(rnd, [["married, kids in college or working", 60], ["joint family, grandparent", 25], ["married, empty nest", 15]]);
}

/** Samples one skeleton inside the target. `cell` (optional) forces gender / age band / tier to fill a gap. */
export function sampleSkeleton(target: Target, rnd: () => number, cell?: { gender?: "F" | "M"; band?: [number, number]; tier?: Skeleton["tier"] }): Skeleton {
  const type = target.customer_type === "b2b" ? "b2b" : "b2c";
  const genders = (target.genders?.length ? target.genders : ["F", "M"]).filter((g): g is "F" | "M" => g === "F" || g === "M");
  const gender = cell?.gender ?? (type === "b2b" ? pick(rnd, [["M", 72], ["F", 28]] as W<"F" | "M">) : genders[Math.floor(rnd() * genders.length)] ?? "F");
  const lo = Math.max(cell?.band?.[0] ?? 0, target.age_min ?? (type === "b2b" ? 24 : 18));
  const hi = Math.min(cell?.band?.[1] ?? 99, target.age_max ?? (type === "b2b" ? 58 : 60));
  // 🔴 younger-skewed online population: triangular toward the low end
  const age = Math.round(lo + (hi - lo) * (1 - Math.sqrt(1 - rnd())) );
  const tiers = (target.tiers?.length ? target.tiers : ["Tier 1", "Tier 2", "Tier 3"]) as Skeleton["tier"][];
  const tier = cell?.tier ?? pick(rnd, tiers.map((t) => [t, t === "Tier 1" ? 40 : t === "Tier 2" ? 35 : 25] as [Skeleton["tier"], number]));
  let place = pick(rnd, CITIES[tier]);
  if (target.languages?.length) {
    const wanted = target.languages.map((l) => l.toLowerCase());
    const fits = CITIES[tier].filter(([c]) => wanted.some((l) => c.langs.toLowerCase().includes(l)));
    if (fits.length) place = pick(rnd, fits);
  }

  if (type === "b2b") {
    const size = target.company_sizes?.length ? target.company_sizes[Math.floor(rnd() * target.company_sizes.length)] : pick(rnd, B2B_SIZES);
    const revenue = pick(rnd, B2B_REVENUE[size] ?? B2B_REVENUE["11–50 people"]);
    const role = target.roles?.length ? target.roles[Math.floor(rnd() * target.roles.length)] : pick(rnd, B2B_ROLES);
    const industry = target.industries?.length ? target.industries[Math.floor(rnd() * target.industries.length)] : B2B_INDUSTRIES[Math.floor(rnd() * B2B_INDUSTRIES.length)];
    const [a, b] = pick(rnd, INCOME[tier]);
    const income = Math.round((Math.max(a, 60000) + rnd() * (Math.max(b, 120000) - Math.max(a, 60000))) / 1000) * 1000;
    return { persona_type: "b2b", gender, age, tier, city: place.city, state: place.state, languages: place.langs, income_month_inr: Math.max(income, target.income_min ?? 0), occupation: `${role}, ${industry}`, life_stage: lifeStage(rnd, age, ""), role, company_size: size, revenue_band: revenue, industry };
  }

  let occupation = pick(rnd, B2C_OCCUPATIONS.filter(([o]) => (o === "college student" ? age <= 24 : true) && (o === "homemaker" ? gender === "F" && age >= 22 : true)));
  if (age > 45 && occupation === "college student") occupation = "salaried private-sector employee";
  const bands = INCOME[tier].filter(([[, b]]) => !target.income_min || b >= target.income_min);
  const [a, b] = pick(rnd, bands.length ? bands : INCOME[tier]);
  const income = Math.max(target.income_min ?? 0, Math.round((a + rnd() * (b - a)) / 1000) * 1000);
  return { persona_type: "b2c", gender, age, tier, city: place.city, state: place.state, languages: place.langs, income_month_inr: income, occupation, life_stage: lifeStage(rnd, age, occupation) };
}

/**
 * Gap plan: which (gender × age band × tier) cells of the target are thinnest in the pool.
 * New people are drawn mostly into those cells, so the pool fills out instead of piling up.
 */
export function gapCells(target: Target, existing: { gender: string | null; age: number | null; tier: string | null }[]) {
  const genders = (target.genders?.length ? target.genders : ["F", "M"]) as ("F" | "M")[];
  const tiers = (target.tiers?.length ? target.tiers : ["Tier 1", "Tier 2", "Tier 3"]) as Skeleton["tier"][];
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
