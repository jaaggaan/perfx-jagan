/**
 * Real-estate audience pool (re-skel-1.2): fixed facts for people who are IN THE MARKET for property in India,
 * i.e. the people Meta delivers real-estate ads to when a brand targets real-estate intent.
 *
 * Same method as skeleton.ts: sample fixed facts from sourced tables, then the LLM writes the life story.
 * Location is SOFT: each person has a consideration set (2–4 places they'd seriously consider), never one
 * "buying city". Targeting matches where people LIVE (as Meta does); where they'd buy never filters a run.
 * The ad's location is judged by the persona's own reaction.
 *
 * 🟢 sourced · 🔴 estimate. Full notes: PerfX Master Sheet → tab "RE Buyer Research".
 */
import type { Target } from "@/lib/engine/audience";

export const RE_SKELETON_VERSION = "re-skel-1.2";
export const RE_POOL = "real_estate";

/**
 * Real-estate signals, as whole words or phrases (30 Dec 2026). The text also holds the ad's visual description,
 * so loose substrings misfired: "flat graphic design" sent a food-agency ad to the property pool, and "villa",
 * "plot", "builder" also match "villain", "plotted", "brand builder". Only property-selling phrases count now.
 */
const RE_SIGNALS: RegExp[] = [
  /\breal[- ]estate\b/,
  /\brealty\b/,
  /\brera\b/,
  /\b\d(\.\d)?\s?bhk\b|\bbhk\b/,
  /\bresidential (project|plots?|township|apartments?)\b/,
  /\b(apartments?|flats?|villas?|plots?|homes?|row ?houses?|penthouses?) (for sale|on sale|available|starting|from ₹|at ₹|in sector)\b/,
  /\b(luxury|premium|affordable|gated|ready[- ]to[- ]move|under[- ]construction|new[- ]launch) (apartments?|flats?|villas?|homes?|plots?|residences?|projects?|community)\b/,
  /\b(property|properties) (developer|dealer|consultant|for sale|listing|investment)s?\b/,
  /\b(real[- ]estate|property|home|housing) (developer|builder)s?\b|\bbuilders? (and|&) developers?\b|\bbuilder floors?\b/,
  /\bhousing (project|society|scheme|finance)\b/,
  /\bsite visit\b|\bpossession (date|by|in)\b|\bcarpet area\b|\bsq\.? ?ft\b/,
];

/** Best-guess: is this brand's category, or the ad itself, selling property? Whole phrases only (see RE_SIGNALS). */
export function realEstateFromCategory(category: string | null | undefined): typeof RE_POOL | null {
  const text = String(category ?? "").toLowerCase().trim();
  if (!text) return null;
  if (/^(real estate|realty|property|properties|builder|developer|construction|housing)$/.test(text)) return RE_POOL; // a bare category label
  return RE_SIGNALS.some((re) => re.test(text)) ? RE_POOL : null;
}

export const RE_SOURCES = [
  { key: "re_top7", label: "Where demand is: top 7 cities", source: "ANAROCK Research, Dec 2025: 2025 housing sales — MMR 1,27,875; Pune 65,135; Bengaluru 62,205; NCR 57,220; Hyderabad 44,885; Chennai 22,180; Kolkata 16,125 (total 3,95,625)." },
  { key: "re_tier2", label: "Where demand is: top 15 Tier-2", source: "PropEquity, Feb 2026: 1,56,181 units in 2025; Ahmedabad 51,148, Surat 19,835; other 13 cities split 🔴 by size." },
  { key: "re_rest", label: "Where demand is: rest of India", source: "🔴 Estimate: 1,10,000 units/yr across other Tier-2/3 cities and plotted developments (PropEquity: ~4.7 lakh plots launched Jan 2022–May 2025)." },
  { key: "re_ticket", label: "Ticket sizes", source: "Knight Frank India H2 2025 (top 8): <₹50L 21%, ₹50L–1Cr 29%, >₹1Cr 50%. Split above ₹1Cr and Tier-2/3 mixes 🔴." },
  { key: "re_purpose", label: "End-use vs investment", source: "ANAROCK Consumer Sentiment Survey H1 2025: ≥65% end-users; Bengaluru 43% investors; NCR 26% investors." },
  { key: "re_stage", label: "New launch vs ready", source: "ANAROCK Consumer Sentiment Survey H1 2026: new launch 34%, ready-to-move 18%." },
  { key: "re_nri", label: "NRI buyers", source: "Industry estimate 18–20% of purchases (2025); DLF 32.5% of bookings (9M FY26). Pool uses 🔴 ~15% of buyers. Countries: UAE 20, US 18, UK 7, Canada 6 (Khaleej Times); rest 🔴." },
  { key: "re_loan", label: "Loans and EMI", source: "~75–80% of first-time buyers use a home loan; first-time buyers' EMI-to-income 60–65% in 2026 (NoBroker via Dwello). EMI ₹868 per lakh/month ≈ 8.5%, 20 yrs." },
  { key: "re_funnel", label: "Clickers vs buyers", source: "Practitioner benchmarks 2026: lead → site visit 8–15%, site visit → booking 20–35%. Pool keeps 20% browsers and 10% co-deciders 🔴." },
] as const;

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
const one = <T,>(rnd: () => number, xs: readonly T[]) => xs[Math.floor(rnd() * xs.length)];
const between = (rnd: () => number, lo: number, hi: number) => Math.round(lo + rnd() * (hi - lo));

/* ───────── Places (tier = HRA class, same as skeleton.ts; psf / land ₹ are 🔴 for sizing only) ───────── */
type Place = { state: string; tier: "Tier 1" | "Tier 2" | "Tier 3"; psf: number; land: number; metro?: "MMR" | "NCR" };
export const RE_PLACES: Record<string, Place> = {
  Mumbai: { state: "Maharashtra", tier: "Tier 1", psf: 26000, land: 0, metro: "MMR" }, Thane: { state: "Maharashtra", tier: "Tier 2", psf: 13500, land: 0, metro: "MMR" },
  "Navi Mumbai": { state: "Maharashtra", tier: "Tier 2", psf: 12500, land: 0, metro: "MMR" }, "Kalyan-Dombivli": { state: "Maharashtra", tier: "Tier 2", psf: 8000, land: 0, metro: "MMR" },
  Pune: { state: "Maharashtra", tier: "Tier 1", psf: 8800, land: 4200 }, Bengaluru: { state: "Karnataka", tier: "Tier 1", psf: 9500, land: 4500 },
  Gurugram: { state: "Haryana", tier: "Tier 2", psf: 15000, land: 0, metro: "NCR" }, Noida: { state: "Uttar Pradesh", tier: "Tier 2", psf: 9500, land: 0, metro: "NCR" },
  "Greater Noida": { state: "Uttar Pradesh", tier: "Tier 2", psf: 6800, land: 3000, metro: "NCR" }, Delhi: { state: "Delhi", tier: "Tier 1", psf: 18000, land: 0, metro: "NCR" },
  Ghaziabad: { state: "Uttar Pradesh", tier: "Tier 2", psf: 6200, land: 0, metro: "NCR" }, Hyderabad: { state: "Telangana", tier: "Tier 1", psf: 8200, land: 3800 },
  Chennai: { state: "Tamil Nadu", tier: "Tier 1", psf: 7600, land: 3600 }, Kolkata: { state: "West Bengal", tier: "Tier 1", psf: 6600, land: 0 },
  Ahmedabad: { state: "Gujarat", tier: "Tier 1", psf: 5600, land: 2600 }, Surat: { state: "Gujarat", tier: "Tier 2", psf: 4600, land: 2200 },
  Jaipur: { state: "Rajasthan", tier: "Tier 2", psf: 5200, land: 2200 }, Lucknow: { state: "Uttar Pradesh", tier: "Tier 2", psf: 5600, land: 2200 },
  Nagpur: { state: "Maharashtra", tier: "Tier 2", psf: 5000, land: 1900 }, Vadodara: { state: "Gujarat", tier: "Tier 2", psf: 4600, land: 2000 },
  Gandhinagar: { state: "Gujarat", tier: "Tier 2", psf: 5000, land: 2300 }, Nashik: { state: "Maharashtra", tier: "Tier 2", psf: 4800, land: 1800 },
  Bhopal: { state: "Madhya Pradesh", tier: "Tier 2", psf: 4300, land: 1700 }, Coimbatore: { state: "Tamil Nadu", tier: "Tier 2", psf: 5200, land: 2100 },
  Kochi: { state: "Kerala", tier: "Tier 2", psf: 6200, land: 2600 }, Bhubaneswar: { state: "Odisha", tier: "Tier 2", psf: 5000, land: 2000 },
  Mohali: { state: "Punjab", tier: "Tier 2", psf: 5800, land: 2600 }, Goa: { state: "Goa", tier: "Tier 3", psf: 8500, land: 3500 },
  Thiruvananthapuram: { state: "Kerala", tier: "Tier 2", psf: 5600, land: 2400 }, Indore: { state: "Madhya Pradesh", tier: "Tier 2", psf: 4800, land: 2000 },
  Ranchi: { state: "Jharkhand", tier: "Tier 2", psf: 4200, land: 1600 }, Patna: { state: "Bihar", tier: "Tier 2", psf: 5000, land: 1800 },
  Dehradun: { state: "Uttarakhand", tier: "Tier 2", psf: 5400, land: 2200 }, Visakhapatnam: { state: "Andhra Pradesh", tier: "Tier 2", psf: 5600, land: 2200 },
  Mysuru: { state: "Karnataka", tier: "Tier 2", psf: 5200, land: 2100 }, Raipur: { state: "Chhattisgarh", tier: "Tier 2", psf: 3900, land: 1500 },
  Guwahati: { state: "Assam", tier: "Tier 2", psf: 5000, land: 1900 }, Kanpur: { state: "Uttar Pradesh", tier: "Tier 2", psf: 4200, land: 1600 },
  Varanasi: { state: "Uttar Pradesh", tier: "Tier 2", psf: 4500, land: 1700 }, Madurai: { state: "Tamil Nadu", tier: "Tier 2", psf: 4300, land: 1700 },
  Mangaluru: { state: "Karnataka", tier: "Tier 2", psf: 5800, land: 2300 }, Jamshedpur: { state: "Jharkhand", tier: "Tier 2", psf: 4000, land: 1500 },
  Vijayawada: { state: "Andhra Pradesh", tier: "Tier 2", psf: 5200, land: 2100 }, Ludhiana: { state: "Punjab", tier: "Tier 2", psf: 4600, land: 2000 },
  Thrissur: { state: "Kerala", tier: "Tier 2", psf: 4800, land: 2000 }, "Hubballi-Dharwad": { state: "Karnataka", tier: "Tier 2", psf: 3800, land: 1500 },
  Dhanbad: { state: "Jharkhand", tier: "Tier 2", psf: 3600, land: 1300 }, Chandigarh: { state: "Chandigarh", tier: "Tier 2", psf: 9000, land: 0 },
};

// 🟢 ANAROCK 2025 top 7 (MMR / NCR micro-split 🔴)
const TOP7: W<string> = [["Mumbai", 127875 * 0.35], ["Thane", 127875 * 0.35], ["Navi Mumbai", 127875 * 0.2], ["Kalyan-Dombivli", 127875 * 0.1],
  ["Pune", 65135], ["Bengaluru", 62205], ["Gurugram", 57220 * 0.45], ["Noida", 57220 * 0.25], ["Greater Noida", 57220 * 0.15], ["Delhi", 57220 * 0.1], ["Ghaziabad", 57220 * 0.05],
  ["Hyderabad", 44885], ["Chennai", 22180], ["Kolkata", 16125]];
// 🟢 PropEquity 2025 tier-2 (Ahmedabad, Surat exact; other 13 = 85,198 split 🔴)
const T2_OTHER: W<string> = [["Jaipur", 12], ["Lucknow", 9], ["Nagpur", 8], ["Vadodara", 9], ["Gandhinagar", 6], ["Nashik", 7], ["Bhopal", 6], ["Coimbatore", 8], ["Kochi", 7], ["Bhubaneswar", 6], ["Mohali", 7], ["Goa", 5], ["Thiruvananthapuram", 5]];
const T2_OTHER_TOTAL = T2_OTHER.reduce((s, [, w]) => s + w, 0);
const TIER2: W<string> = [["Ahmedabad", 51148], ["Surat", 19835], ...T2_OTHER.map(([c, w]) => [c, (85198 * w) / T2_OTHER_TOTAL] as [string, number])];
// 🔴 rest of India
const REST: W<string> = [["Indore", 14], ["Ranchi", 6], ["Patna", 7], ["Dehradun", 6], ["Visakhapatnam", 8], ["Mysuru", 7], ["Raipur", 5], ["Guwahati", 6], ["Kanpur", 5], ["Varanasi", 5], ["Madurai", 5], ["Mangaluru", 6], ["Jamshedpur", 4], ["Vijayawada", 6], ["Ludhiana", 5], ["Thrissur", 4], ["Hubballi-Dharwad", 3]];
type Bucket = "top7" | "t2" | "rest";
const BUCKETS: W<Bucket> = [["top7", 395625], ["t2", 156181], ["rest", 110000]];

/** Where metro earners from a state usually live (🔴), for hometown buyers. */
const STATE_METROS: Record<string, string[]> = {
  Jharkhand: ["Bengaluru", "Pune", "Kolkata", "Delhi", "Hyderabad"], Bihar: ["Delhi", "Bengaluru", "Kolkata", "Pune", "Noida"],
  "Uttar Pradesh": ["Noida", "Gurugram", "Delhi", "Bengaluru", "Pune"], "Madhya Pradesh": ["Pune", "Bengaluru", "Mumbai", "Gurugram"],
  Chhattisgarh: ["Pune", "Bengaluru", "Hyderabad"], Rajasthan: ["Gurugram", "Mumbai", "Bengaluru", "Ahmedabad"], Uttarakhand: ["Delhi", "Gurugram", "Noida", "Bengaluru"],
  "Andhra Pradesh": ["Hyderabad", "Bengaluru", "Chennai"], Telangana: ["Hyderabad", "Bengaluru"], Karnataka: ["Bengaluru"], "Tamil Nadu": ["Chennai", "Bengaluru"],
  Kerala: ["Bengaluru", "Chennai", "Mumbai"], Odisha: ["Bengaluru", "Hyderabad", "Kolkata", "Pune"], Assam: ["Bengaluru", "Kolkata", "Delhi"],
  Punjab: ["Gurugram", "Delhi", "Bengaluru"], Gujarat: ["Mumbai", "Ahmedabad", "Bengaluru"], Maharashtra: ["Mumbai", "Pune", "Thane"],
  Goa: ["Mumbai", "Pune", "Bengaluru"], "West Bengal": ["Kolkata", "Bengaluru"], Haryana: ["Gurugram", "Delhi"], Delhi: ["Delhi", "Gurugram"], Chandigarh: ["Chandigarh", "Gurugram"],
};
const MIGRANT_STATES = ["Uttar Pradesh", "Bihar", "Kerala", "Andhra Pradesh", "Rajasthan", "Odisha", "Tamil Nadu", "West Bengal", "Madhya Pradesh", "Jharkhand", "Gujarat", "Punjab"];
const LANG: Record<string, string> = {
  Maharashtra: "Marathi", Karnataka: "Kannada", Haryana: "Hindi", "Uttar Pradesh": "Hindi", Delhi: "Hindi", Telangana: "Telugu", "Tamil Nadu": "Tamil",
  "West Bengal": "Bengali", Gujarat: "Gujarati", Rajasthan: "Hindi", "Madhya Pradesh": "Hindi", Kerala: "Malayalam", Odisha: "Odia", Punjab: "Punjabi",
  Goa: "Konkani", Jharkhand: "Hindi", Bihar: "Hindi", Uttarakhand: "Hindi", "Andhra Pradesh": "Telugu", Chhattisgarh: "Hindi", Assam: "Assamese", Chandigarh: "Punjabi",
};

// 🟢 UAE 20, US 18, UK 7, Canada 6; rest 🔴
const NRI_COUNTRY: W<string> = [["UAE", 20], ["USA", 18], ["UK", 7], ["Canada", 6], ["Saudi Arabia", 8], ["Qatar", 5], ["Kuwait", 4], ["Oman", 4], ["Singapore", 5], ["Australia", 5]];
const NRI_CITY: Record<string, string[]> = {
  UAE: ["Dubai", "Abu Dhabi", "Sharjah"], USA: ["Bay Area", "New Jersey", "Dallas", "Seattle", "Chicago"], UK: ["London", "Leicester", "Birmingham"],
  Canada: ["Toronto", "Brampton", "Vancouver"], "Saudi Arabia": ["Riyadh", "Jeddah", "Dammam"], Qatar: ["Doha"], Kuwait: ["Kuwait City"], Oman: ["Muscat"],
  Singapore: ["Singapore"], Australia: ["Sydney", "Melbourne"],
};
const GULF = new Set(["UAE", "Saudi Arabia", "Qatar", "Kuwait", "Oman"]);

/* ───────── People ───────── */
export const RE_SEGMENTS = [
  "First-time end-user", "Upgrader – family", "Investor – rental", "Investor – land / plot", "NRI buyer", "HNI / luxury",
  "Hometown buyer", "Retiree / second home", "Business owner – Tier 2/3", "Browser (not ready yet)", "Co-decider",
] as const;
export type ReSegment = (typeof RE_SEGMENTS)[number];

const OCC: Record<string, string[]> = {
  tech: ["Senior software engineer at a product company", "Tech lead at an IT services firm", "Data engineer at a global capability centre", "Engineering manager at a SaaS company", "QA lead at an IT services firm", "Cloud architect at a consulting firm", "Product manager at a fintech", "Full-stack developer at a startup"],
  bfsi: ["Relationship manager at a private bank", "Chartered accountant at a Big 4 firm", "Credit manager at an NBFC", "Branch manager at a PSU bank", "Investment analyst at a mutual fund house", "Insurance area manager"],
  sal: ["Regional sales manager at an FMCG company", "HR business partner at a manufacturing MNC", "Marketing manager at a consumer brand", "Civil engineer at an infrastructure company", "Area sales manager at a pharma company", "Operations manager at a logistics company", "Assistant professor at a private university", "Doctor at a private hospital", "Officer at a state PSU", "Central government employee", "Mechanical engineer at an auto plant", "Architect at a design firm"],
  biz: ["Owns a textile trading business", "Runs a pharmacy chain of 3 stores", "Owns a hardware and sanitaryware shop", "Runs a small packaging unit", "Owns a coaching institute", "Runs a building-materials supply business", "Owns two restaurants", "Runs a CA practice", "Runs a dental clinic", "Owns a jewellery store", "Owns a fleet of 12 trucks", "Runs an agri-inputs dealership"],
  hni: ["Founder of a funded SaaS startup", "Promoter of a mid-size manufacturing company", "Managing director at a foreign bank", "Cardiac surgeon with own practice", "Partner at a corporate law firm", "Second-generation owner of an auto-components firm", "CXO at a listed company", "Diamond exporter"],
  nri_gulf: ["Project engineer at an oil and gas contractor", "Nurse at a government hospital", "Finance manager at a trading group", "Owns a supermarket business", "Sales manager at an auto dealership", "IT consultant on a bank project", "Procurement manager at a construction firm"],
  nri_west: ["Software engineer at a big tech company", "Physician", "Pharmacist at a retail chain", "Data scientist at a bank", "Owns convenience stores", "Project manager at a consulting firm", "Research scientist at a biotech"],
  ret: ["Retired bank manager", "Retired central government officer", "Retired army officer", "Retired school principal", "Retired PSU engineer", "Retired professor"],
  young: ["Junior software engineer", "Associate at a BPO", "Sales executive (first job after MBA)", "Digital marketing executive", "Management trainee at a bank", "Graphic designer at an agency", "Medical representative"],
};
/** 🔴 Monthly household income floor by occupation group, so income fits the job. */
const FLOOR: Record<string, number> = { tech: 95000, bfsi: 85000, sal: 65000, biz: 75000, hni: 600000, nri_gulf: 220000, nri_west: 550000, ret: 55000, young: 30000, home: 0 };

export type ReFacts = {
  segment: ReSegment;
  intent: "in market" | "browsing" | "co-deciding";
  consideration_set: string[]; // places they'd seriously consider (first = most likely)
  home_base: string; // "Same city", "Hometown in Jharkhand", "NRI in UAE"…
  origin_state: string;
  nri_country: string | null;
  purpose: string;
  property_type: string;
  configuration: string;
  budget_band: string;
  budget_inr_lakh: number;
  stage_pref: string;
  funding: string;
  buying_horizon: string;
  funnel_stage: string;
};

type Place2 = { city: string; state: string; tier: Place["tier"] | "Overseas"; abroad: boolean; country?: string };

export type ReForce = { city?: string; state?: string; country?: string };

function bandFor(rnd: () => number, bucket: Bucket) {
  const w: W<string> =
    bucket === "top7" ? [["<50L", 21], ["50L-1Cr", 29], ["1-2Cr", 25], ["2-5Cr", 17], ["5-10Cr", 5], ["10Cr+", 3]]
      : bucket === "t2" ? [["<50L", 40], ["50L-1Cr", 40], ["1-2Cr", 15], ["2-5Cr", 5]]
        : [["<50L", 60], ["50L-1Cr", 30], ["1-2Cr", 9], ["2-5Cr", 1]];
  const band = pick(rnd, w);
  const [lo, hi] = ({ "<50L": [28, 49], "50L-1Cr": [52, 98], "1-2Cr": [105, 195], "2-5Cr": [210, 480], "5-10Cr": [520, 950], "10Cr+": [1050, 2200] } as Record<string, [number, number]>)[band];
  const l = lo + rnd() * (hi - lo);
  return { band, lakh: l < 100 ? Math.round(l) : Math.round(l / 5) * 5 };
}

function bucketOf(city: string): Bucket {
  if (TOP7.some(([c]) => c === city)) return "top7";
  if (TIER2.some(([c]) => c === city)) return "t2";
  return "rest";
}

/** A place the forced location points to (city, state, or country); null when unknown. */
function forcedPlace(rnd: () => number, f: ReForce): Place2 | null {
  if (f.country) return { city: one(rnd, NRI_CITY[f.country] ?? [f.country]), state: f.country, tier: "Overseas", abroad: true, country: f.country };
  if (f.city && RE_PLACES[f.city]) return { city: f.city, state: RE_PLACES[f.city].state, tier: RE_PLACES[f.city].tier, abroad: false };
  if (f.state) {
    const cities = Object.entries(RE_PLACES).filter(([, p]) => p.state === f.state);
    if (cities.length) {
      const [c, p] = one(rnd, cities);
      return { city: c, state: p.state, tier: p.tier, abroad: false };
    }
  }
  return null;
}

/** One person's fixed facts. `force` pins where they LIVE (used when a brand targets a location the open sample rarely hits). */
export function sampleReOnce(rnd: () => number, force?: ReForce) {
  const fp = force ? forcedPlace(rnd, force) : null;
  // 1. Main market they're looking at (where demand is, by sales volume)
  let bucket = pick(rnd, BUCKETS);
  let market = pick(rnd, bucket === "top7" ? TOP7 : bucket === "t2" ? TIER2 : REST);
  if (fp && !fp.abroad && rnd() < 0.65) {
    // People mostly shop where they live or in their own state
    const local = Object.keys(RE_PLACES).filter((c) => RE_PLACES[c].state === fp.state);
    market = RE_PLACES[fp.city] ? fp.city : one(rnd, local.length ? local : [market]);
    bucket = bucketOf(market);
  }
  const mp = RE_PLACES[market];
  const intent = pick<ReFacts["intent"]>(rnd, [["in market", 70], ["browsing", 20], ["co-deciding", 10]]);
  const { band, lakh } = bandFor(rnd, bucket);

  // 2. NRI?
  let nri = false;
  if (fp?.abroad) nri = true;
  else if (!fp && intent === "in market") {
    let p = 0.165;
    if (lakh >= 200) p *= 1.8;
    if (["Kerala", "Telangana", "Goa", "Punjab", "Gujarat", "Andhra Pradesh"].includes(mp.state) || mp.metro === "NCR") p *= 1.35;
    if (bucket === "rest") p *= 0.8;
    nri = rnd() < Math.min(p, 0.55);
  }

  // 3. Property type
  let ptype = "Apartment";
  const plotP = mp.land === 0 ? 0 : bucket === "top7" ? 0.08 : bucket === "t2" ? 0.2 : 0.35;
  const r = rnd();
  if (r < plotP) ptype = "Plot (gated / approved layout)";
  else if (lakh >= 300 && rnd() < 0.35) ptype = "Villa";
  else if (bucket !== "top7" && rnd() < 0.06) ptype = "Row house / independent floor";
  else if ((market === "Delhi" || market === "Gurugram") && rnd() < 0.2) ptype = "Builder floor";

  // 4. Where they live
  let home: Place2;
  let homeBase: string;
  let originState: string;
  if (nri) {
    let country = fp?.country ?? pick(rnd, NRI_COUNTRY);
    if (!fp && ["Kerala", "Goa", "Andhra Pradesh", "Telangana"].includes(mp.state) && rnd() < 0.5) country = one(rnd, ["UAE", "Saudi Arabia", "Qatar", "Kuwait", "Oman"]);
    if (!fp && ["Gujarat", "Punjab"].includes(mp.state) && rnd() < 0.5) country = one(rnd, ["USA", "UK", "Canada", "Australia"]);
    home = fp ?? { city: one(rnd, NRI_CITY[country]), state: country, tier: "Overseas", abroad: true, country };
    originState = rnd() < 0.8 ? mp.state : one(rnd, Object.keys(LANG));
    homeBase = `NRI in ${country}`;
  } else if (fp) {
    home = fp;
    originState = rnd() < 0.7 ? fp.state : one(rnd, MIGRANT_STATES);
    homeBase = fp.city === market ? "Same city" : fp.state === mp.state ? "Elsewhere in the same state" : "Lives in another city";
  } else {
    const awayP = (bucket !== "top7" ? 0.3 : 0.08) * (intent === "co-deciding" ? 0.5 : 1);
    if (rnd() < awayP) {
      if (bucket === "top7") {
        const cands = Object.keys(RE_PLACES).filter((c) => RE_PLACES[c].state === mp.state && !RE_PLACES[c].metro && c !== market && RE_PLACES[c].tier !== "Tier 1");
        const c = cands.length ? one(rnd, cands) : one(rnd, REST.map(([x]) => x));
        home = { city: c, state: RE_PLACES[c].state, tier: RE_PLACES[c].tier, abroad: false };
        homeBase = "Lives in a smaller city (job move / investment)";
      } else {
        const c = one(rnd, (STATE_METROS[mp.state] ?? ["Bengaluru"]).filter((x) => x !== market).concat(["Bengaluru"]).slice(0, 5));
        home = { city: c, state: RE_PLACES[c]?.state ?? "Karnataka", tier: RE_PLACES[c]?.tier ?? "Tier 1", abroad: false };
        homeBase = `Hometown buyer (from ${mp.state})`;
      }
      originState = mp.state;
    } else {
      home = { city: market, state: mp.state, tier: mp.tier, abroad: false };
      homeBase = "Same city";
      originState = bucket === "top7" && rnd() < 0.45 ? one(rnd, MIGRANT_STATES) : mp.state;
    }
  }

  // 5. Purpose and segment
  const invP = ptype.startsWith("Plot") ? 0.6 : market === "Bengaluru" ? 0.43 : mp.metro === "NCR" ? 0.26 : 0.35;
  let segment: ReSegment;
  let purpose: string;
  if (intent === "browsing") {
    segment = "Browser (not ready yet)";
    purpose = one(rnd, ["First home someday (saving for down payment)", "Curious whether buying beats renting", "Investment curiosity"]);
  } else if (intent === "co-deciding") {
    segment = "Co-decider";
    purpose = one(rnd, ["Helping the family choose a home", "Helping a son or daughter buy their first home", "Spouse buying jointly – upgrade"]);
  } else if (nri) {
    segment = "NRI buyer";
    purpose = rnd() < 0.53 ? "Home base / return to India" : one(rnd, ["Investment – rental income", "Investment – appreciation", "Retirement home in India"]);
  } else if (lakh >= 500) {
    segment = "HNI / luxury";
    purpose = one(rnd, ["Upgrade to a luxury residence", "Trophy asset", "Second home / weekend villa"]);
  } else if (homeBase.startsWith("Hometown")) {
    segment = "Hometown buyer";
    purpose = one(rnd, ["Home for parents in hometown", "Land in hometown", "Future return-home base"]);
  } else if (rnd() < invP) {
    segment = ptype.startsWith("Plot") ? "Investor – land / plot" : "Investor – rental";
    purpose = ptype.startsWith("Plot") ? "Land appreciation" : one(rnd, ["Rental income", "Appreciation", "Rental income"]);
  } else {
    const r2 = rnd();
    if (r2 < 0.12) {
      segment = "Retiree / second home";
      purpose = one(rnd, ["Retirement home near children", "Downsizing to a managed community", "Second / holiday home"]);
    } else if (bucket !== "top7" && r2 < 0.45) {
      segment = "Business owner – Tier 2/3";
      purpose = one(rnd, ["Upgrade to a bigger home", "First independent home", "Rental income"]);
    } else if (r2 < 0.12 + 0.88 * 0.55) {
      segment = "First-time end-user";
      purpose = "First home (end use)";
    } else {
      segment = "Upgrader – family";
      purpose = one(rnd, ["Upgrade: more space for kids", "Upgrade: better school / commute", "Upgrade to a gated community"]);
    }
  }

  // 6. Age, gender (🔴 ranges per segment; women as lead decision-maker ~26%)
  const AGE: Record<ReSegment, [number, number, number]> = {
    "First-time end-user": [24, 38, 30], "Upgrader – family": [32, 50, 39], "Investor – rental": [30, 60, 42], "Investor – land / plot": [30, 62, 42],
    "NRI buyer": [31, 63, 47], "HNI / luxury": [36, 70, 49], "Hometown buyer": [26, 46, 34], "Retiree / second home": [56, 74, 63],
    "Business owner – Tier 2/3": [28, 60, 42], "Browser (not ready yet)": [22, 34, 27], "Co-decider": [25, 70, 50],
  };
  const [a, b, m] = AGE[segment];
  const u = rnd();
  let age = Math.round(u < (m - a) / (b - a) ? a + Math.sqrt(u * (b - a) * (m - a)) : b - Math.sqrt((1 - u) * (b - a) * (b - m)));
  const FEMALE: Record<ReSegment, number> = {
    "First-time end-user": 0.3, "Upgrader – family": 0.22, "Investor – rental": 0.27, "Investor – land / plot": 0.2, "NRI buyer": 0.2, "HNI / luxury": 0.18,
    "Hometown buyer": 0.2, "Retiree / second home": 0.3, "Business owner – Tier 2/3": 0.15, "Browser (not ready yet)": 0.3, "Co-decider": 0.62,
  };
  const gender: "F" | "M" = rnd() < FEMALE[segment] ? "F" : "M";

  // 7. Work
  let og: string;
  if (segment === "NRI buyer") og = home.country && GULF.has(home.country) ? "nri_gulf" : "nri_west";
  else if (segment === "HNI / luxury") og = "hni";
  else if (segment === "Retiree / second home") og = "ret";
  else if (segment === "Business owner – Tier 2/3") og = "biz";
  else if (segment === "Browser (not ready yet)") og = "young";
  else if (segment === "Co-decider") og = age >= 58 ? "ret" : one(rnd, ["tech", "sal", "bfsi", "home"]);
  else og = home.tier === "Tier 1" ? pick(rnd, [["tech", 42], ["bfsi", 16], ["sal", 28], ["biz", 14]]) : pick(rnd, [["tech", 12], ["bfsi", 14], ["sal", 38], ["biz", 36]]);
  if (lakh >= 250 && ["tech", "bfsi", "sal", "biz"].includes(og) && segment !== "Co-decider") {
    og = "hni";
    if (age < 34) age = between(rnd, 34, 52);
  }
  if (["tech", "bfsi", "sal"].includes(og) && age >= 61) og = "ret";
  if (og === "ret" && age < 55) og = "sal";
  const occupation = og === "home" ? "Homemaker (manages family finances)" : one(rnd, OCC[og]);

  // 8. Money: loan → EMI → household income (EMI 35–62% of income; browsers 70–100%: they can't afford it yet)
  const loanP = segment === "Browser (not ready yet)" ? 0.95 : segment === "Co-decider" ? 0.75 : nri ? 0.45 : segment === "HNI / luxury" ? 0.3 : segment === "Retiree / second home" ? 0.2 : segment === "Investor – land / plot" ? 0.35 : segment === "Business owner – Tier 2/3" ? 0.55 : 0.8;
  const loan = rnd() < loanP;
  let ltv = loan ? one(rnd, [0.7, 0.75, 0.8, 0.8, 0.85]) : 0;
  if (ptype.startsWith("Plot") && loan) ltv = Math.min(ltv, 0.7);
  const emi = lakh * ltv * 868;
  let income = loan ? emi / (segment === "Browser (not ready yet)" ? 0.7 + rnd() * 0.3 : 0.35 + rnd() * 0.27) : (lakh * 100000) / (40 + rnd() * 80);
  if (segment === "Retiree / second home" && !loan) income = 60000 + rnd() * 120000;
  if (nri) income *= 1 + rnd() * 0.4;
  if (FLOOR[og] && income < FLOOR[og]) income = FLOOR[og] * (1 + rnd() * 0.35);
  if (segment === "Browser (not ready yet)" && income > 110000) income = 45000 + rnd() * 65000;
  if (segment === "Co-decider" && age >= 55 && income > 250000) income = 60000 + rnd() * 90000;
  income = Math.max(32000, Math.round(income / 1000) * 1000);
  const lakhTxt = (l: number) => (l >= 100 ? `₹${(l / 100).toFixed(2).replace(/\.?0+$/, "")} Cr` : `₹${Math.round(l)} lakh`);
  const funding = loan ? `Home loan ~${Math.round(ltv * 100)}% (~${lakhTxt(lakh * ltv)}, EMI ~₹${Math.round(emi / 1000)}K/month), rest savings${nri ? "; NRI home loan" : ""}` : "Self-funded (savings / business income / sale of an asset)";

  // 9. Size (psf rises with ticket 🔴)
  let configuration: string;
  if (ptype.startsWith("Plot")) {
    const sqft = (lakh * 100000) / (mp.land || 2000);
    configuration = `Plot ~${Math.round(sqft / 90) * 10} sq yd`;
  } else {
    const mult = lakh < 50 ? 0.85 : lakh < 100 ? 1 : lakh < 200 ? 1.25 : lakh < 500 ? 1.7 : lakh < 1000 ? 2.4 : 3.2;
    let sqft = (lakh * 100000) / (mp.psf * mult);
    if (ptype === "Villa") sqft = Math.min(sqft * 0.8, 9000);
    sqft = Math.max(Math.min(sqft, 7500), 360);
    let bhk = sqft < 650 ? 1 : sqft < 1150 ? 2 : sqft < 1750 ? 3 : sqft < 3200 ? 4 : 5;
    if (ptype === "Villa") bhk = Math.max(bhk, 4);
    if (segment === "Upgrader – family" && bhk < 2) segment = "First-time end-user";
    configuration = `${sqft < 450 ? "1RK / compact 1BHK" : `${bhk}BHK${bhk === 5 ? "+" : ""}`}, ~${Math.round(sqft / 25) * 25} sq ft carpet`;
  }
  if (segment === "First-time end-user") purpose = "First home (end use)";

  // 10. Stage, horizon, funnel (🟢 34 / 48 / 18 for new launch / under construction / ready)
  const stage_pref = ptype.startsWith("Plot")
    ? pick(rnd, [["Ready to register (approved layout)", 70], ["New plotted launch", 30]])
    : nri || segment === "Retiree / second home"
      ? pick(rnd, [["New launch", 25], ["Under construction (possession ≤ 2 yrs)", 40], ["Ready to move", 35]])
      : pick(rnd, [["New launch", 34], ["Under construction (possession ≤ 2 yrs)", 48], ["Ready to move", 18]]);
  const buying_horizon = intent === "browsing" ? one(rnd, ["12–24 months", "18–36 months", "Not sure, 2+ years"]) : intent === "co-deciding" ? one(rnd, ["0–6 months", "6–12 months"]) : pick(rnd, [["0–3 months", 18], ["3–6 months", 27], ["6–12 months", 35], ["12–18 months", 20]]);
  const funnel_stage = intent === "browsing"
    ? one(rnd, ["Watches property reels, never enquired", "Filled one lead form, didn't take the call", "Saved projects on a portal, just browsing"])
    : intent === "co-deciding"
      ? one(rnd, ["Joined one site visit with family", "Reviewing a shortlist on WhatsApp", "Checking the builder's background"])
      : nri
        ? one(rnd, ["Video-call site tour done, comparing", "Enquired from abroad on WhatsApp", "A relative did the site visit", "Will visit on next India trip"])
        : pick(rnd, [["Researching online, no enquiry yet", 22], ["Enquired on 2–4 projects", 30], ["1–2 site visits done, comparing", 28], ["Negotiating on final 2 options", 12], ["Booked recently, loan in process", 8]]);

  // 11. Consideration set (soft): main market + where they live + hometown + maybe one growth city
  const set = [market];
  if (!home.abroad && home.city !== market && RE_PLACES[home.city]) set.push(home.city);
  if (originState !== mp.state && rnd() < 0.5) {
    const hc = Object.keys(RE_PLACES).filter((c) => RE_PLACES[c].state === originState);
    if (hc.length) set.push(one(rnd, hc));
  }
  if (rnd() < (segment.startsWith("Investor") ? 0.7 : 0.35)) set.push(pick(rnd, bucket === "top7" ? TOP7 : bucket === "t2" ? TIER2 : REST));
  const consideration_set = [...new Set(set)].slice(0, 4);

  const langs = [LANG[originState] ?? "Hindi"];
  if (!home.abroad && LANG[home.state] && rnd() < 0.5) langs.push(LANG[home.state]);
  if (!langs.includes("Hindi") && rnd() < 0.55) langs.push("Hindi");
  langs.push("English");

  const re: ReFacts = {
    segment, intent, consideration_set, home_base: homeBase, origin_state: originState, nri_country: home.country ?? null, purpose, property_type: ptype,
    configuration, budget_band: band, budget_inr_lakh: lakh, stage_pref, funding, buying_horizon, funnel_stage,
  };
  return {
    gender, age, tier: home.tier, city: home.city, state: home.state, languages: [...new Set(langs)].join(", "),
    income_month_inr: income, occupation, income_class: "RE buyer model (EMI-linked)", re,
  };
}

/** Does this sampled person fit the brand's targeting (Meta-style: where they live, age, gender, language, income)? */
export function fitsTarget(s: ReturnType<typeof sampleReOnce>, t: Target, cell?: { gender?: string; band?: [number, number]; tier?: string }) {
  if (t.age_min && s.age < t.age_min) return false;
  if (t.age_max && s.age > t.age_max) return false;
  if (t.genders?.length && !t.genders.includes(s.gender)) return false;
  if (t.tiers?.length && !t.tiers.includes(s.tier)) return false;
  if (t.languages?.length && !t.languages.some((l) => s.languages.toLowerCase().includes(l.toLowerCase()))) return false;
  if (t.income_min && s.income_month_inr < t.income_min) return false;
  if (t.locations?.length && !livesIn(s, t.locations)) return false;
  if (cell?.gender && s.gender !== cell.gender) return false;
  if (cell?.tier && s.tier !== cell.tier) return false;
  if (cell?.band && (s.age < cell.band[0] || s.age > cell.band[1])) return false;
  return true;
}

/** Meta location targeting: where the person lives (city, state, or country for NRIs). "India" = everyone living in India. */
export function livesIn(p: { city?: string | null; state?: string | null; tier?: string | null }, locations: string[]) {
  const city = (p.city ?? "").toLowerCase();
  const state = (p.state ?? "").toLowerCase();
  return locations.some((l) => {
    const x = l.trim().toLowerCase();
    if (!x) return false;
    if (x === "india") return p.tier !== "Overseas";
    return x === city || x === state || (x === "nri" && p.tier === "Overseas");
  });
}

/**
 * Samples one real-estate person inside the target (and gap cell). Rejection sampling from the open mix keeps the
 * real proportions; if the target is rare (e.g. people living in Ranchi), the person is pinned to that location.
 */
export function sampleReSkeleton(t: Target, rnd: () => number, cell?: { gender?: string; band?: [number, number]; tier?: string }) {
  for (let i = 0; i < 300; i++) {
    const s = sampleReOnce(rnd);
    if (fitsTarget(s, t, cell)) return s;
  }
  const locs = t.locations?.length ? t.locations : [];
  for (let i = 0; i < 300; i++) {
    const l = locs.length ? one(rnd, locs).trim() : "";
    const force: ReForce = !l ? {} : NRI_CITY[l] ? { country: l } : RE_PLACES[l] ? { city: l } : { state: l };
    const s = sampleReOnce(rnd, force);
    if (fitsTarget(s, t, cell)) return s;
  }
  // Last resort: honour the target's hard limits on the closest draw
  const s = sampleReOnce(rnd);
  if (t.age_min && s.age < t.age_min) s.age = t.age_min;
  if (t.age_max && s.age > t.age_max) s.age = t.age_max;
  if (t.genders?.length && !t.genders.includes(s.gender)) s.gender = t.genders[0] as "F" | "M";
  return s;
}
