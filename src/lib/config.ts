/**
 * Central settings. Every value here is a Pre-V0 default and easy to change.
 * Prices: Claude API pricing (per million tokens) as published Oct 2026:
 * Haiku 5.5 $0.10 in / $0.50 out (prompts up to 100K), Sonnet 5.5 $2 / $10.
 * Re-check https://platform.claude.com/docs/en/about-claude/pricing before relying on cost figures.
 */
export const USD_TO_INR = 88;

export const MODELS = {
  reactions: process.env.PERFX_REACTION_MODEL ?? "claude-haiku-5-5",
  copy: process.env.PERFX_COPY_MODEL ?? "claude-sonnet-5-5",
  tagging: process.env.PERFX_TAGGING_MODEL ?? "claude-haiku-5-5",
  diagnosis: process.env.PERFX_DIAGNOSIS_MODEL ?? "claude-haiku-5-5",
  ask: process.env.PERFX_ASK_MODEL ?? "claude-haiku-5-5",
  /** Ad card: written once per ad, so a stronger vision model is worth it (about ₹1–2 per ad). */
  adCard: process.env.PERFX_ADCARD_MODEL ?? "claude-sonnet-5-5",
  /** Nature cards: one short card per person, written once. */
  nature: process.env.PERFX_NATURE_MODEL ?? "claude-haiku-5-5",
} as const;

export const PRICES_USD_PER_MTOK: Record<string, { input: number; output: number }> = {
  "claude-haiku-5-5": { input: 0.1, output: 0.5 },
  "claude-sonnet-5-5": { input: 2, output: 10 },
};

export function costInr(model: string, inputTokens: number, outputTokens: number) {
  const p = PRICES_USD_PER_MTOK[model] ?? PRICES_USD_PER_MTOK["claude-sonnet-5-5"];
  return ((inputTokens * p.input + outputTokens * p.output) / 1_000_000) * USD_TO_INR;
}

/** Version tags stored on every run (gym-ready: runs stay comparable over time). */
export const VERSIONS = {
  engine: "engine-0.9", // 0.9 (9 Dec 2026): hybrid engine (ad card + nature cards, 8 people per call for the card group, 10% anchors see the image, drift check), certainty floor (Quick/Deep add people until the winner wins ≥50% of re-draws). 0.8: 0.8 (8 Dec 2026): click / cart / buy outcomes drawn (seeded) from each person's stated chances instead of the model's yes/no; parallel step workers, sector layer (sector pick, sector answers, sector build), origin-scoped cron. 0.7 (1 Dec 2026): the audience is told the brand's products and price range (read from its website or typed in). 0.6 (18 Nov 2026): 0–100 chances per stage (scoring 0.3); Deep = 2 answers per person, averaged. 0.5 (18 Nov 2026): audience sees ad images / video frames; stage questions (noticed first, understood, doubt). 0.4: audience targeting, campaign types, repeat views
  reactionPrompt: "react-0.9", // 0.9 (9 Dec 2026): card variant (ad described in words, several people per call, judged independently). 0.8: 0.8 (8 Dec 2026): adds buy_chance (0–100, IF they tapped), the buy-stage fallback when SSR embeddings are unavailable; when the image is attached, the tagger's judgement tags (clutter, contrast, hook…) are no longer shown to the persona
  diagnosisPrompt: "diag-0.2",
  askPrompt: "ask-0.1",
  copyPrompt: "copy-0.1",
  variationPrompt: "var-0.1",
  insightPrompt: "ins-0.2",
  taggingPrompt: "tag-1.1",
  enrichPrompt: "enrich-0.1",
  generatePrompt: "gen-0.1",
  // Real-estate pool (4 Dec 2026): builder RE question set + "property:" lines in personaLine for RE personas only
  rePool: "re-0.1",
  // Hybrid engine (9 Dec 2026): ad described once (ad card), person described once (nature card)
  adCard: "adcard-0.1",
  nature: "nature-0.1",
  personaSet: process.env.PERFX_PERSONA_SET ?? "test-v2",
} as const;

/** Quick / Deep presets. Each persona × option × run is one AI call. */
/** Sizes follow ad-testing norms (100–200+ per ad; 30–50 per group in B2B). 🔴 Raised 16 Nov 2026, tune on the ledger. */
export const PRESETS = {
  // Auto (founder, 16 Nov 2026): start small, add people until the winner is clear. Listed first = the default.
  auto: { label: "Auto", agents: 200, agentsB2b: 100, runs: 1, description: "Starts with 200 people and adds more until the winner is clear (up to 1,000). Recommended." },
  quick: { label: "Quick", agents: 200, agentsB2b: 100, runs: 1, description: "A fast first look at how your customers react." },
  // Deep (18 Nov 2026): each person answers twice and we average (removes coin-flip noise). 300 people × 2 keeps cost near the old 400 × 1.
  deep: { label: "Deep", agents: 300, agentsB2b: 150, runs: 2, description: "Each person reacts twice and we average, for a steadier ranking. Takes longer." },
} as const;
export type PresetKey = keyof typeof PRESETS;

/** Auto sample size: add `step` people at a time until the top ad wins in `winTarget` of re-draws, up to `max`. 🔴 starting values */
export const AUTO = { step: 200, stepB2b: 100, max: 1000, maxB2b: 500, winTarget: 0.95, costShare: 0.9 } as const;

/** Personas per AI call. 1 = each persona judged alone (more independent, ~2× cost vs 10 per call). Decided 15 Nov 2026. */
export const PERSONA_BATCH_SIZE = 1;

/**
 * Hybrid engine (9 Dec 2026). Most people react to the ad card (a written description of the ad made once) in
 * batches of CARD_BATCH_SIZE; a seeded ANCHOR_SHARE still see the real image one at a time (the old path), and
 * the two groups are compared per ad (drift check). Set PERFX_HYBRID=off to go back to image-per-person. 🔴
 */
export const HYBRID_ON = process.env.PERFX_HYBRID !== "off";
export const ANCHOR_SHARE = Number(process.env.PERFX_ANCHOR_SHARE ?? 0.1);
export const CARD_BATCH_SIZE = Number(process.env.PERFX_CARD_BATCH ?? 8);
/** Card vs anchor: relative gap on a stage above which an ad is flagged as drifting. 🔴 starting value */
export const DRIFT_TOLERANCE = 0.3;
/** Quick / Deep: add people until the winner wins at least this share of re-draws (or the cap is hit). */
export const MIN_WIN_CHANCE = 0.5;
export const DEFAULT_COST_CAP_INR = 500;
/** Minimum ads per simulation. Was 10; lowered to 2 on 16 Nov 2026 so small A/B tests (2–3 ads) can run. Flagged for founder review. */
export const OPTIONS_MIN = 2;
/** Follow-up questions to the audience per simulation. */
export const MAX_QUESTIONS_PER_SIM = 5;
export const OPTIONS_MAX = 30;
/**
 * How many LLM calls one /step request runs in parallel. The open run page runs several /step requests at once
 * (NEXT_PUBLIC_PERFX_STEP_WORKERS, default 4), so up to workers × this many calls are in flight: keep that
 * within the Anthropic account's rate limit (429s are retried, but they slow the run down).
 */
export const STEP_CONCURRENCY = Number(process.env.PERFX_STEP_CONCURRENCY ?? 20);
/**
 * Continuous steps (17 Dec 2026): a step keeps STEP_CONCURRENCY calls in flight and claims the next job as each one
 * finishes, for up to this long, instead of waiting for the slowest of a fixed batch. Same calls, same cost, less
 * idle time. 0 = the old behaviour (one fixed batch per step). Kept well under the 60 s function limit, because a
 * call started just before the deadline still has to finish.
 */
export const STEP_BUDGET_MS = Number(process.env.PERFX_STEP_BUDGET_MS ?? 25_000);
/**
 * Nature cards written during runs (17 Dec 2026): off. Every build since 9 Dec saved nothing (1 card in 33k people:
 * the structured reply came back without its `people` list for long real-estate profiles), yet each prepare step
 * paid for 12 calls and retried up to 30 times, so runs waited 5–20 min and paid ~₹30–90 for nothing. Card-group
 * people already fall back to their full profile. Turn on ("on") once the card builder is fixed (planned, cheaper model).
 */
export const NATURE_BUILD_ON = process.env.PERFX_NATURE_BUILD === "on";

/**
 * Which deployment started a run ("prod" unless PERFX_RUN_ORIGIN is set, e.g. "local" in .env.local).
 * Stored on the run; the background cron only steps runs with its own origin, because local dev and
 * production share one database but may run different code (8 Dec 2026).
 */
export function runOrigin() {
  return normaliseOrigin(process.env.PERFX_RUN_ORIGIN);
}

/** Unset, "prod" and "production" all mean production (same rule as perfx-app's guard, PR #47). */
export function normaliseOrigin(v: string | null | undefined) {
  const o = (v ?? "").trim().toLowerCase();
  return o === "" || o === "prod" || o === "production" ? "prod" : o;
}

export const GOALS = {
  pick_winner: "Pick the winner",
  test_angle: "Test an angle",
  test_offer: "Test an offer",
  get_leads: "Get leads (Lead Ads)",
  backtest: "Back-test (admin)",
} as const;
export type GoalKey = keyof typeof GOALS;

export const ROLES = {
  founder_cmo: "Founder / CMO",
  performance_marketer: "Performance marketer",
  creative_lead: "Creative / brand lead",
  agency_strategist: "Agency strategist",
} as const;
export type RoleKey = keyof typeof ROLES;

export const CONSENT_VERSION = "dpdp-v0.1";
export const CONSENT_TEXT = `We (the brand) allow PerfX to store and use the ads, ad results and brand details we upload, only to run simulations and reports for us. Data is not shared with other brands; cross-brand learning uses only anonymised, pooled category figures. No personal data of our customers is sent to AI models. We can withdraw this consent at any time from Settings, and our data will be deleted on request. [DRAFT: replace with the lawyer-reviewed DPDP consent text before real pilots.]`;

/**
 * Campaign types set who is in the audience (cold / warm / past buyers) and how often they have
 * already seen the ad. 🔴 Starting guesses (15 Nov 2026), editable per run; replace with each
 * brand's own Meta numbers (frequency, new vs returning) once connected.
 */
export const CAMPAIGN_TYPES = {
  prospecting: {
    label: "Prospecting",
    description: "New customers who haven't engaged with the brand.",
    mix: { cold: 0.95, warm: 0.05, past_buyer: 0 },
    exposures: [0.75, 0.2, 0.05], // share seeing it for the 1st, 2nd, 3rd+ time
  },
  retargeting: {
    label: "Retargeting",
    description: "Site visitors, cart drops, video viewers, page engagers.",
    mix: { cold: 0, warm: 0.9, past_buyer: 0.1 },
    exposures: [0.2, 0.4, 0.4],
  },
  retention: {
    label: "Retention / repeat purchase",
    description: "Past buyers, plus some engaged people.",
    mix: { cold: 0, warm: 0.2, past_buyer: 0.8 },
    exposures: [0.3, 0.4, 0.3],
  },
  advantage_sales: {
    label: "Advantage+ sales",
    description: "Meta mixes new and existing people on its own.",
    mix: { cold: 0.75, warm: 0.2, past_buyer: 0.05 },
    exposures: [0.6, 0.3, 0.1],
  },
  launch: {
    label: "Launch / awareness",
    description: "Brand-new product or brand; everyone is new.",
    mix: { cold: 1, warm: 0, past_buyer: 0 },
    exposures: [1, 0, 0],
  },
} as const;
export type CampaignType = keyof typeof CAMPAIGN_TYPES;

/** Below this many matched people, the run generates more test personas for the target (🔴). */
export const GENERATE_BATCH = 3; // personas per generate call (keeps each call well under the 60 s function limit)
export const GENERATE_CALLS_PER_STEP = 12;
export const MAX_GENERATED_PER_RUN = 400;
/**
 * Founder, 10 Dec 2026: no new personas for now — runs use the people we already have. A run whose exact audience
 * is short takes the rest from the general pool instead of building, and the nightly top-up stays idle.
 * Set PERFX_GENERATE=on to build again.
 */
export const GENERATION_ON = process.env.PERFX_GENERATE === "on";

/** Security limits (15 Nov 2026, Claude's call — flagged for review). */
export const SHARE_LINK_DAYS = 30;
/** Max AI spend per workspace per 24 hours across all runs (protects against a leaked API key or a runaway script). */
export const WORKSPACE_DAILY_CAP_INR = Number(process.env.PERFX_WORKSPACE_DAILY_CAP_INR ?? 2000);
/** B12 (29 Nov 2026): agencies run tests for many brands, so their workspace gets a higher daily cap. 🔴 */
export const AGENCY_DAILY_CAP_INR = Number(process.env.PERFX_AGENCY_DAILY_CAP_INR ?? 5000);
export function dailyCapFor(kind: string | null | undefined) {
  return kind === "agency" ? AGENCY_DAILY_CAP_INR : WORKSPACE_DAILY_CAP_INR;
}

/** B12: the cost cap grows with test size: ₹40 per ad, at least ₹500, at most ₹2,000. 🔴 */
export const COST_CAP = { perAd: 40, floor: 500, ceiling: 2000 } as const;
export function costCapFor(nAds: number) {
  return Math.min(COST_CAP.ceiling, Math.max(COST_CAP.floor, Math.round(COST_CAP.perAd * nAds)));
}

/** ₹ per persona call: ₹0.05 measured on text ads (18 Nov); with images / video frames assumed 1.5× until B10 measures it. 🔴 */
export const INR_PER_CALL = { text: 0.05, media: 0.075 } as const;
/** Hybrid engine: one card-group reaction (8 people share the system prompt and ad card). 🔴 estimate, measure on sim_jobs */
export const INR_PER_CARD_REACTION = 0.025;

/** Average ₹ per person per ad: anchors cost like before, the card group much less. */
function perReaction(media: boolean | undefined) {
  const old = media ? INR_PER_CALL.media : INR_PER_CALL.text;
  return HYBRID_ON ? ANCHOR_SHARE * old + (1 - ANCHOR_SHARE) * INR_PER_CARD_REACTION : old;
}
/** Why + fix note per ad (one Haiku call). 🔴 */
export const INR_PER_DIAGNOSIS = 0.5;
/** Ad card: one stronger vision call per ad, once (reused across runs). 🔴 */
export const INR_PER_AD_CARD = 1.5;

/** Expected AI cost of a run, shown before it starts. Auto starts at the normal size and can grow to AUTO.max. */
export function estimateCost(nAds: number, preset: PresetKey, opts: { b2b?: boolean; media?: boolean } = {}) {
  const p = PRESETS[preset] ?? PRESETS.quick;
  const per = perReaction(opts.media);
  const agents = opts.b2b ? p.agentsB2b : p.agents;
  const low = nAds * agents * p.runs * per + nAds * INR_PER_DIAGNOSIS + nAds * INR_PER_AD_CARD;
  // Auto grows to its max; Quick / Deep can also add people until the winner wins at least half the re-draws
  const maxAgents = opts.b2b ? AUTO.maxB2b : AUTO.max;
  const cap = costCapFor(nAds);
  const high = Math.min(cap, nAds * maxAgents * p.runs * per + nAds * INR_PER_DIAGNOSIS);
  return { low: Math.min(low, cap), high, cap };
}
