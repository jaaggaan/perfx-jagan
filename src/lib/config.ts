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
  engine: "engine-0.3", // 0.3: one AI call per persona (was 10 per call)
  reactionPrompt: "react-0.3",
  diagnosisPrompt: "diag-0.1",
  askPrompt: "ask-0.1",
  copyPrompt: "copy-0.1",
  taggingPrompt: "tag-0.1",
  personaSet: process.env.PERFX_PERSONA_SET ?? "test-v1",
} as const;

/** Quick / Deep presets. Each persona × option × run is one AI call. */
export const PRESETS = {
  quick: { label: "Quick", agents: 50, runs: 1, description: "50 personas, 1 run. Fast first look." },
  deep: { label: "Deep", agents: 100, runs: 2, description: "All 100 personas, 2 runs. Slower, steadier." },
} as const;
export type PresetKey = keyof typeof PRESETS;

/** Personas per AI call. 1 = each persona judged alone (more independent, ~2× cost vs 10 per call). Decided 15 Nov 2026. */
export const PERSONA_BATCH_SIZE = 1;
export const DEFAULT_COST_CAP_INR = 500;
export const OPTIONS_MIN = 10;
/** Follow-up questions to the audience per simulation. */
export const MAX_QUESTIONS_PER_SIM = 5;
export const OPTIONS_MAX = 30;
/** How many LLM calls one /step request runs in parallel. */
export const STEP_CONCURRENCY = Number(process.env.PERFX_STEP_CONCURRENCY ?? 20);

export const GOALS = {
  pick_winner: "Pick the winner",
  test_angle: "Test an angle",
  test_offer: "Test an offer",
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
