/**
 * Audience logic — pure functions (no DB).
 * 1. Match personas to the brand's target.
 * 2. Give each sampled persona a brand state for this run (cold / warm / past buyer) from the campaign type.
 * 3. Decide how many times each persona has already seen each ad (repeat views → fatigue).
 * 4. Meta-style delivery: how likely Meta would show this ad to this person (relative weight).
 */
import { CAMPAIGN_TYPES, type CampaignType } from "@/lib/config";
import { META_INTERESTS, parseIncomeMonth } from "@/lib/personas/schema";
import { RE_POOL, livesIn } from "@/lib/personas/re-skeleton";
import { SECTORS, isSector, type SectorKey } from "@/lib/personas/sectors";

export type Target = {
  age_min?: number;
  age_max?: number;
  genders?: string[]; // "F" | "M"
  tiers?: string[]; // "Tier 1" | "Tier 2" | "Tier 3"
  interests?: string[]; // META_INTERESTS
  languages?: string[]; // matched as substrings of the persona's languages
  income_min?: number; // household ₹ per month
  customer_type?: "b2c" | "b2b";
  // B2B only (any of)
  roles?: string[];
  company_sizes?: string[];
  industries?: string[];
  /**
   * Industry pool. "real_estate" = people in the market for property (the audience Meta delivers real-estate
   * ads to). "auto" = resolved from the brand's category when the run is created (the default); "none" = the
   * general consumer / business pool, no auto-detection. A run's saved target holds the resolved value
   * ("real_estate" or unset). Pools never mix.
   */
  industry?: typeof RE_POOL | "auto" | "none";
  /**
   * Sector layer (general B2C pool): most people in the run are relevant to this sector, the rest come from the
   * wider target (src/lib/personas/sectors.ts). "auto" = resolved from the brand's category when the run is
   * created; "none" = the whole target. A run's saved target holds the resolved key (or no sector).
   */
  sector?: SectorKey | "auto" | "none";
  /**
   * Meta location targeting: where people LIVE (city, state, "India", or a country / "NRI" for people abroad).
   * Never where they want to buy: in the real-estate pool that is a soft consideration set the persona reacts with.
   */
  locations?: string[];
  /** The brand's own words, kept for the persona builder's context. */
  description?: string;
};

export type AudiencePersona = {
  id: string;
  code: string;
  city?: string | null;
  state?: string | null;
  industry_pool?: string | null;
  age: number | null;
  gender: string | null;
  tier: string | null;
  languages: string | null;
  income: string | null;
  income_month_inr: number | null;
  meta_interests: string[] | null;
  profile: Record<string, unknown> | null;
  shopping?: string | null;
  summary?: string | null;
  relevant_sectors?: string[] | null;
  persona_type?: string | null;
  pool_status?: string | null;
};

export type BrandState = "cold" | "warm" | "past_buyer";

export function describeTarget(t: Target) {
  const parts: string[] = [];
  if (t.industry === RE_POOL) parts.push("in the market for property");
  if (isSector(t.sector)) parts.push(`mostly ${SECTORS[t.sector].label.toLowerCase()} shoppers`);
  if (t.locations?.length) parts.push(`living in ${t.locations.join(" / ")}`);
  if (t.age_min || t.age_max) parts.push(`age ${t.age_min ?? 18}–${t.age_max ?? 65}`);
  if (t.genders?.length) parts.push(t.genders.map((g) => (g === "F" ? "women" : g === "M" ? "men" : g)).join(" + "));
  if (t.tiers?.length) parts.push(t.tiers.join(", "));
  if (t.interests?.length) parts.push(`into ${t.interests.join(", ")}`);
  if (t.languages?.length) parts.push(`speaks ${t.languages.join(" / ")}`);
  if (t.customer_type === "b2b") {
    if (t.roles?.length) parts.push(t.roles.join(" / "));
    if (t.company_sizes?.length) parts.push(`companies of ${t.company_sizes.join(", ")}`);
    if (t.industries?.length) parts.push(`in ${t.industries.join(", ")}`);
  }
  if (t.income_min) parts.push(`household ≥ ₹${t.income_min.toLocaleString("en-IN")}/month`);
  return parts.join(" · ") || "Everyone (no target set)";
}

/** Interest filter is soft: a persona with no interest tags yet (not enriched) still counts. */
export function matchesTarget(p: AudiencePersona, t: Target) {
  if (p.pool_status === "rejected" || p.pool_status === "archived") return false; // one method: only data-built people are used
  if ((p.persona_type ?? "b2c") !== (t.customer_type ?? "b2c")) return false;
  if ((p.industry_pool ?? null) !== (t.industry ?? null)) return false; // industry pools never mix with the general pool
  if (t.locations?.length && !livesIn(p, t.locations)) return false; // Meta location = where they live
  if (t.customer_type === "b2b") {
    const prof = (p.profile ?? {}) as Record<string, unknown>;
    const has = (want: string[] | undefined, v: unknown) => !want?.length || want.some((w) => String(v ?? "").toLowerCase().includes(w.toLowerCase()));
    if (!has(t.roles, prof.role) || !has(t.company_sizes, prof.company_size) || !has(t.industries, prof.industry)) return false;
  }
  if (t.age_min && (p.age ?? 0) < t.age_min) return false;
  if (t.age_max && (p.age ?? 999) > t.age_max) return false;
  if (t.genders?.length && !t.genders.includes(p.gender ?? "")) return false;
  if (t.tiers?.length && !t.tiers.includes(p.tier ?? "")) return false;
  if (t.languages?.length) {
    const langs = (p.languages ?? "").toLowerCase();
    if (!t.languages.some((l) => langs.includes(l.toLowerCase()))) return false;
  }
  if (t.income_min) {
    const inc = p.income_month_inr ?? parseIncomeMonth(p.income);
    if (inc !== null && inc < t.income_min) return false;
  }
  if (t.interests?.length && p.meta_interests?.length) {
    if (!t.interests.some((i) => p.meta_interests!.includes(i))) return false;
  }
  return true;
}

/** Small deterministic hash → [0,1), so a run's assignments can be reproduced from its ids. */
export function hash01(...parts: string[]) {
  let h = 2166136261;
  for (const ch of parts.join("|")) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  h ^= h >>> 13;
  h = Math.imul(h, 0x5bd1e995);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

export type Mix = { cold: number; warm: number; past_buyer: number };

export function normaliseMix(m: Partial<Mix> | null | undefined, campaign: CampaignType): Mix {
  const base = CAMPAIGN_TYPES[campaign].mix;
  const raw = { cold: m?.cold ?? base.cold, warm: m?.warm ?? base.warm, past_buyer: m?.past_buyer ?? base.past_buyer };
  const total = raw.cold + raw.warm + raw.past_buyer;
  if (total <= 0) return { ...base };
  return { cold: raw.cold / total, warm: raw.warm / total, past_buyer: raw.past_buyer / total };
}

const WARM_DETAILS = [
  "visited the brand's website {d} days ago and looked at a product page",
  "added an item to cart on the brand's site {d} days ago but didn't buy",
  "watched about half of one of the brand's videos {d} days ago",
  "follows the brand's Instagram page and has liked a post",
  "clicked one of the brand's ads {d} days ago but left",
];
const PAST_BUYER_DETAILS = [
  "bought from this brand about {m} months ago and was happy with it",
  "bought from this brand about {m} months ago; delivery was slow",
  "bought once from this brand about {m} months ago and returned it",
  "has bought from this brand twice in the last year",
];

/** Assigns exact shares (largest-remainder), shuffled deterministically by the simulation id. */
export function assignBrandStates(personaIds: string[], mix: Mix, simulationId: string) {
  const n = personaIds.length;
  const counts = { cold: Math.floor(mix.cold * n), warm: Math.floor(mix.warm * n), past_buyer: Math.floor(mix.past_buyer * n) };
  const remainders = (["cold", "warm", "past_buyer"] as BrandState[]).sort((a, b) => mix[b] * n - Math.floor(mix[b] * n) - (mix[a] * n - Math.floor(mix[a] * n)));
  let left = n - counts.cold - counts.warm - counts.past_buyer;
  for (const k of remainders) {
    if (left > 0) {
      counts[k]++;
      left--;
    }
  }

  const order = [...personaIds].sort((a, b) => hash01(simulationId, a) - hash01(simulationId, b));
  const states: BrandState[] = [
    ...Array<BrandState>(counts.past_buyer).fill("past_buyer"),
    ...Array<BrandState>(counts.warm).fill("warm"),
    ...Array<BrandState>(counts.cold).fill("cold"),
  ];
  return order.map((id, i) => {
    const state = states[i] ?? "cold";
    const r = hash01(simulationId, id, "detail");
    let detail: string | null = null;
    if (state === "warm") detail = WARM_DETAILS[Math.floor(r * WARM_DETAILS.length)].replace("{d}", String(1 + Math.floor(r * 13)));
    if (state === "past_buyer") detail = PAST_BUYER_DETAILS[Math.floor(r * PAST_BUYER_DETAILS.length)].replace("{m}", String(2 + Math.floor(r * 9)));
    return { persona_id: id, brand_state: state, state_detail: detail };
  });
}

/** How many times this persona has seen this exact ad, counting this view (1 = first time). */
export function exposureFor(campaign: CampaignType, simulationId: string, personaId: string, optionId: string) {
  const [p1, p2] = CAMPAIGN_TYPES[campaign].exposures;
  const r = hash01(simulationId, personaId, optionId, "exposure");
  if (r < p1) return 1;
  if (r < p1 + p2) return 2;
  return 3 + Math.floor(hash01(personaId, optionId) * 3); // 3–5
}

/**
 * Meta-style delivery weight (🔴 rough stand-in for Andromeda + auction, to be calibrated in V0).
 * Higher when the ad's interest categories match the persona's feed, when the persona is an
 * engaged shopper, and for warm / past-buyer people (Meta favours people likely to act).
 * Relative only: weights are normalised within each ad.
 */
export function deliveryWeight(input: {
  personaInterests: string[] | null;
  adInterests: string[] | null;
  brandState: BrandState;
  engagedShopper: boolean;
}) {
  let w = 1;
  const ad = (input.adInterests ?? []).filter((x) => (META_INTERESTS as readonly string[]).includes(x));
  const person = input.personaInterests ?? [];
  if (ad.length && person.length) {
    const overlap = ad.filter((x) => person.includes(x)).length / ad.length;
    w *= 0.35 + 1.65 * overlap; // no overlap → 0.35×, full overlap → 2×
  }
  if (input.engagedShopper) w *= 1.3;
  if (input.brandState === "warm") w *= 1.5;
  if (input.brandState === "past_buyer") w *= 1.3;
  return w;
}

/** Plain-words line for the reaction prompt. */
export function stateLine(state: BrandState, detail: string | null, exposure: number) {
  const rel =
    state === "cold" ? "Has never interacted with this brand." : state === "warm" ? `Knows the brand a little: ${detail}.` : `Past customer: ${detail}.`;
  const seen =
    exposure <= 1
      ? "This is the first time they see this ad."
      : `They have already seen this exact ad ${exposure - 1} time${exposure - 1 > 1 ? "s" : ""} recently (ad fatigue: repeat views usually lower attention unless something new catches them).`;
  return `${rel} ${seen}`;
}

/** Engaged shopper = clicked "Shop now"/bought from ads recently, read from the profile. */
export function isEngagedShopper(profile: Record<string, unknown> | null) {
  const t = String(profile?.ad_purchase_history ?? "").toLowerCase();
  return /shop now|bought|purchased|orders? from (insta|facebook|ads)/.test(t) && !/never/.test(t);
}


/** "All placements" (like Meta Advantage+): each person sees the ad where they usually scroll. */
export const ALL_PLACEMENTS = "All placements";
// 🔴 Default split when a persona's profile doesn't say where they scroll. Assumption, not Meta data.
const DEFAULT_PLACEMENT_MIX: [string, number][] = [
  ["Instagram Reels", 0.35],
  ["Instagram Feed", 0.25],
  ["Facebook Feed", 0.25],
  ["Instagram Stories", 0.15],
];
const PLACEMENT_WORDS: [RegExp, string][] = [
  [/reel/i, "Instagram Reels"],
  [/stor(y|ies)/i, "Instagram Stories"],
  [/facebook|fb/i, "Facebook Feed"],
  [/feed|instagram|insta/i, "Instagram Feed"],
];

export function placementFor(simulationId: string, personaId: string, profile: Record<string, unknown> | null) {
  const raw = profile ? String((profile as Record<string, unknown>).placements ?? "") : "";
  // Placements the persona says they use, minus ones they say they rarely use
  const used = PLACEMENT_WORDS.filter(([re]) => {
    const m = raw.match(new RegExp(`[^.;,]*${re.source}[^.;,]*`, "i"));
    return m && !/rarely|never|don.t|not/i.test(m[0]);
  }).map(([, name]) => name);
  const pool: [string, number][] = used.length ? DEFAULT_PLACEMENT_MIX.filter(([n]) => used.includes(n)) : DEFAULT_PLACEMENT_MIX;
  const total = pool.reduce((a, [, w]) => a + w, 0);
  let r = hash01(simulationId, personaId, "placement") * total;
  for (const [name, w] of pool) {
    r -= w;
    if (r <= 0) return name;
  }
  return pool[pool.length - 1][0];
}
