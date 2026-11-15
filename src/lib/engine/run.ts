import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  DEFAULT_COST_CAP_INR,
  MODELS,
  PERSONA_BATCH_SIZE,
  PRESETS,
  STEP_CONCURRENCY,
  VERSIONS,
  type GoalKey,
  type PresetKey,
} from "@/lib/config";
import { callClaude, extractJson } from "./claude";
import { anchorEmbeddings, embedTexts, embeddingsEnabled } from "./embed";
import {
  SCORING_VERSION,
  bootstrapOverall,
  confidenceLabel,
  intentScore,
  meanDist,
  overallScore,
  ssrDistribution,
  stageScores,
  weightsFor,
  type ScoredReaction,
  type StageKey,
} from "./scoring";
import {
  DIAGNOSIS_SYSTEM,
  REACTION_SYSTEM,
  optionBlock,
  reactionUserPrompt,
  type OptionForPrompt,
  type PersonaForPrompt,
  type SimContext,
} from "./prompts";

export type NewOption = {
  label: string;
  creative_id?: string | null;
  description?: string | null;
  headline?: string | null;
  primary_text?: string | null;
  offer?: string | null;
  language?: string | null;
  format?: string | null;
  tags?: Record<string, unknown>;
  past_ad_id?: string | null;
};

/** Deterministic shuffle so a simulation's persona sample can be reproduced from its id. */
function seededShuffle<T>(items: T[], seed: string) {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const rand = () => {
    h ^= h << 13;
    h ^= h >>> 17;
    h ^= h << 5;
    return ((h >>> 0) % 1_000_000) / 1_000_000;
  };
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Creates the simulation, its options and the job queue. Caller must have checked brand access. */
export async function createSimulation(input: {
  brandId: string;
  name: string;
  goal: GoalKey;
  preset: PresetKey;
  context: SimContext;
  options: NewOption[];
  costCapInr?: number;
  createdBy: string | null;
  source?: "app" | "score_api" | "admin_backtest";
}) {
  const db = createAdminClient();
  const preset = PRESETS[input.preset];

  const { data: personas, error: pErr } = await db
    .from("personas")
    .select("id, is_test")
    .eq("set_version", VERSIONS.personaSet);
  if (pErr) throw pErr;
  if (!personas?.length) throw new Error(`No personas found for set "${VERSIONS.personaSet}". Run the persona seed.`);
  const isDemo = personas.some((p) => p.is_test);

  const { data: sim, error } = await db
    .from("simulations")
    .insert({
      brand_id: input.brandId,
      name: input.name,
      goal: input.goal,
      preset: input.preset,
      context: input.context,
      status: "running",
      is_demo: isDemo,
      engine_version: VERSIONS.engine,
      prompt_version: VERSIONS.reactionPrompt,
      scoring_version: SCORING_VERSION,
      persona_set_version: VERSIONS.personaSet,
      model: MODELS.reactions,
      agents_per_run: Math.min(preset.agents, personas.length),
      repeat_runs: preset.runs,
      cost_cap_inr: input.costCapInr ?? DEFAULT_COST_CAP_INR,
      created_by: input.createdBy,
      source: input.source ?? "app",
    })
    .select("id")
    .single();
  if (error) throw error;

  const { data: opts, error: oErr } = await db
    .from("simulation_options")
    .insert(
      input.options.map((o, i) => ({
        simulation_id: sim.id,
        position: i + 1,
        label: o.label,
        creative_id: o.creative_id ?? null,
        description: o.description ?? null,
        headline: o.headline ?? null,
        primary_text: o.primary_text ?? null,
        offer: o.offer ?? null,
        language: o.language ?? null,
        format: o.format ?? null,
        tags: o.tags ?? {},
        past_ad_id: o.past_ad_id ?? null,
      })),
    )
    .select("id");
  if (oErr) throw oErr;

  const sample = seededShuffle(personas.map((p) => p.id as string), sim.id).slice(0, preset.agents);
  const batches: string[][] = [];
  for (let i = 0; i < sample.length; i += PERSONA_BATCH_SIZE) batches.push(sample.slice(i, i + PERSONA_BATCH_SIZE));

  const jobs = [];
  for (let run = 1; run <= preset.runs; run++)
    for (const o of opts!) for (const b of batches) jobs.push({ simulation_id: sim.id, option_id: o.id, run_no: run, persona_ids: b });

  for (let i = 0; i < jobs.length; i += 500) {
    const { error: jErr } = await db.from("sim_jobs").insert(jobs.slice(i, i + 500));
    if (jErr) throw jErr;
  }
  await db.from("simulations").update({ total_calls: jobs.length }).eq("id", sim.id);
  return sim.id as string;
}

type SimJob = { id: string; option_id: string; run_no: number; persona_ids: string[]; attempts: number };

type Reaction = {
  code: string;
  stopped: boolean;
  watched: boolean;
  clicked: boolean;
  carted: boolean;
  bought: boolean;
  reason?: string;
  intent?: string;
};

/** Enforce the ladder: a later step can't be true if an earlier one is false. */
function normalise(r: Reaction): Reaction {
  const stopped = Boolean(r.stopped);
  const watched = stopped && Boolean(r.watched);
  const clicked = watched && Boolean(r.clicked);
  const carted = clicked && Boolean(r.carted);
  const bought = carted && Boolean(r.bought);
  const intent = watched ? String(r.intent ?? "").trim().slice(0, 300) : "";
  return { ...r, stopped, watched, clicked, carted, bought, intent };
}

/** SSR step: free-text intent → 1–5 spread → 0..1 score. Returns nulls if embeddings are unavailable. */
async function scoreIntents(texts: string[]): Promise<{ dist: number[] | null; score: number | null }[]> {
  const empty = texts.map(() => ({ dist: null, score: null }));
  const idx = texts.map((t, i) => (t ? i : -1)).filter((i) => i >= 0);
  if (!idx.length || !embeddingsEnabled()) return empty;
  try {
    const [anchors, vecs] = await Promise.all([anchorEmbeddings(), embedTexts(idx.map((i) => texts[i]))]);
    const out = [...empty] as { dist: number[] | null; score: number | null }[];
    idx.forEach((i, j) => {
      const dist = ssrDistribution(vecs[j], anchors);
      out[i] = { dist, score: intentScore(dist) };
    });
    return out;
  } catch {
    return empty;
  }
}

const ACTIVE = ["running", "diagnosing"];

/**
 * Runs the next few jobs of a simulation. Called by the open run page and by the background cron,
 * so no single request runs long (works within Vercel function time limits).
 */
export async function stepSimulation(simulationId: string) {
  const db = createAdminClient();
  const { data: sim } = await db.from("simulations").select("*, brands(name, category, brand_stage, aov_inr, cod_share_pct)").eq("id", simulationId).single();
  if (!sim) throw new Error("Simulation not found");
  if (!ACTIVE.includes(sim.status)) return progress(sim);
  if (sim.status === "diagnosing") {
    await diagnoseStep(simulationId);
    const { data: fresh } = await db.from("simulations").select("*").eq("id", simulationId).single();
    return progress(fresh);
  }

  if (Number(sim.cost_inr) >= Number(sim.cost_cap_inr)) {
    await db
      .from("simulations")
      .update({ was_capped: true, error: "Cost cap reached; results use the reactions collected so far." })
      .eq("id", simulationId);
    await aggregateSimulation(simulationId);
    const { data: fresh } = await db.from("simulations").select("*").eq("id", simulationId).single();
    return progress(fresh);
  }

  const { data: claimed, error } = await db.rpc("claim_sim_jobs", { sim: simulationId, n: STEP_CONCURRENCY });
  if (error) throw error;
  const jobs = (claimed ?? []) as SimJob[];

  if (!jobs.length) {
    const { count } = await db
      .from("sim_jobs")
      .select("id", { count: "exact", head: true })
      .eq("simulation_id", simulationId)
      .in("status", ["pending", "working"])
      .lt("attempts", 3);
    if (!count) {
      await db.from("sim_jobs").update({ status: "failed" }).eq("simulation_id", simulationId).in("status", ["pending", "working"]);
      await aggregateSimulation(simulationId);
    }
    const { data: fresh } = await db.from("simulations").select("*").eq("id", simulationId).single();
    return progress(fresh);
  }

  const brand = sim.brands as { name: string; category: string | null; brand_stage: string | null; aov_inr: number | null; cod_share_pct: number | null } | null;
  const ctx: SimContext = {
    ...(sim.context as SimContext),
    brand_name: brand?.name,
    category: brand?.category ?? undefined,
    brand_familiarity: (sim.context as SimContext)?.brand_familiarity ?? (brand?.brand_stage === "known" ? "known brand" : "new / little-known brand"),
    price_note: brand?.aov_inr ? `Typical order value about ₹${brand.aov_inr}.${brand.cod_share_pct ? ` About ${brand.cod_share_pct}% of orders are COD.` : ""}` : undefined,
  };

  const optionIds = [...new Set(jobs.map((j) => j.option_id))];
  const personaIds = [...new Set(jobs.flatMap((j) => j.persona_ids as string[]))];
  const [{ data: options }, { data: personas }] = await Promise.all([
    db.from("simulation_options").select("*").in("id", optionIds),
    db.from("personas").select("*").in("id", personaIds),
  ]);
  const optionById = new Map((options ?? []).map((o) => [o.id, o]));
  const personaById = new Map((personas ?? []).map((p) => [p.id, p]));

  const results = await Promise.all(
    jobs.map(async (job) => {
      const option = optionById.get(job.option_id) as OptionForPrompt & { id: string };
      const batch = (job.persona_ids as string[]).map((id) => personaById.get(id)).filter(Boolean) as (PersonaForPrompt & { id: string })[];
      try {
        const res = await callClaude({
          model: sim.model,
          system: REACTION_SYSTEM,
          content: reactionUserPrompt(ctx, option, batch),
          maxTokens: 170 * batch.length + 200,
        });
        const parsed = extractJson<Reaction[]>(res.text);
        const byCode = new Map(parsed.map((r) => [r.code, normalise(r)]));
        const matched = batch.map((p) => ({ p, r: byCode.get(p.code) })).filter((x): x is { p: typeof x.p; r: Reaction } => Boolean(x.r));
        const intents = await scoreIntents(matched.map((x) => x.r.intent ?? ""));
        const rows = matched.map(({ p, r }, i) => ({
          simulation_id: simulationId,
          option_id: job.option_id,
          persona_id: p.id,
          job_id: job.id,
          run_no: job.run_no,
          stopped: r.stopped,
          watched: r.watched,
          clicked: r.clicked,
          carted: r.carted,
          bought: r.bought,
          reason: (r.reason ?? "").slice(0, 300),
          intent_text: r.intent || null,
          intent_dist: intents[i].dist,
          intent_score: intents[i].score,
          raw: r,
        }));
        if (rows.length) await db.from("sim_reactions").insert(rows);
        await db
          .from("sim_jobs")
          .update({ status: "done", input_tokens: res.inputTokens, output_tokens: res.outputTokens, cost_inr: res.costInr, error: null })
          .eq("id", job.id);
        return { ok: true, cost: res.costInr };
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e);
        // Rate limits / overload are not the job's fault: put it back without using up an attempt.
        const status = (e as { status?: number }).status;
        const busy = status === 429 || status === 529;
        await db
          .from("sim_jobs")
          .update(
            busy
              ? { status: "pending", attempts: Math.max(0, job.attempts - 1), error: `API busy (${status}), will retry` }
              : { status: job.attempts >= 3 ? "failed" : "pending", error: message.slice(0, 500) },
          )
          .eq("id", job.id);
        return { ok: false, cost: 0 };
      }
    }),
  );

  const doneCalls = results.filter((r) => r.ok).length;
  const cost = results.reduce((s, r) => s + r.cost, 0);
  await db.rpc("add_sim_progress", { sim: simulationId, calls: doneCalls, cost });

  const { data: fresh } = await db.from("simulations").select("*").eq("id", simulationId).single();
  return progress(fresh);
}

function progress(sim: { id: string; status: string; total_calls: number; done_calls: number; cost_inr: number; cost_cap_inr: number; error?: string | null } | null) {
  if (!sim) return null;
  return {
    id: sim.id,
    status: sim.status,
    totalCalls: sim.total_calls,
    doneCalls: sim.done_calls,
    costInr: Number(sim.cost_inr),
    costCapInr: Number(sim.cost_cap_inr),
    error: sim.error ?? null,
  };
}

type ReactionRow = ScoredReaction & { option_id: string; persona_id: string; reason: string | null; intent_dist: number[] | null };

/**
 * Turns reactions into ranked results: stage scores, goal-weighted overall score,
 * 90% range, chance of being #1, confidence label and segment splits.
 * Then hands over to the why + fix phase (or finishes, for API / back-test / capped runs).
 */
export async function aggregateSimulation(simulationId: string) {
  const db = createAdminClient();
  await db.from("simulations").update({ status: "aggregating" }).eq("id", simulationId).eq("status", "running");
  const { data: sim } = await db.from("simulations").select("goal, source, was_capped").eq("id", simulationId).single();
  const weights = weightsFor(sim?.goal ?? "pick_winner");

  const reactions: ReactionRow[] = [];
  for (let from = 0; ; from += 1000) {
    const { data } = await db
      .from("sim_reactions")
      .select("option_id, persona_id, stopped, watched, clicked, carted, bought, reason, intent_score, intent_dist")
      .eq("simulation_id", simulationId)
      .range(from, from + 999);
    reactions.push(...((data ?? []) as ReactionRow[]).map((r) => ({ ...r, intent_score: r.intent_score === null ? null : Number(r.intent_score) })));
    if (!data || data.length < 1000) break;
  }

  const [{ data: options }, { data: personas }] = await Promise.all([
    db.from("simulation_options").select("id").eq("simulation_id", simulationId),
    db.from("personas").select("id, tier, gender, price_sensitivity"),
  ]);
  const personaById = new Map((personas ?? []).map((p) => [p.id, p]));
  const rate = (xs: boolean[]) => (xs.length ? xs.filter(Boolean).length / xs.length : 0);

  const opts = options ?? [];
  const groups = opts.map((o) => reactions.filter((r) => r.option_id === o.id));
  const boots = bootstrapOverall(groups, weights);

  const rows = opts.map((o, i) => {
    const rs = groups[i];
    const { scores, buySource } = stageScores(rs);
    const score = overallScore(scores, weights);

    // 90% range on raw click rate (kept for the ledger and back-tests)
    const clicks = rs.map((r) => r.clicked);
    let seed = 7;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
    const cb: number[] = [];
    for (let b = 0; b < 400 && clicks.length; b++) {
      let c = 0;
      for (let k = 0; k < clicks.length; k++) if (clicks[Math.floor(rnd() * clicks.length)]) c++;
      cb.push(c / clicks.length);
    }
    cb.sort((a, b) => a - b);

    const segment = (key: "tier" | "gender" | "price_sensitivity") => {
      const g: Record<string, boolean[]> = {};
      for (const r of rs) {
        const v = (personaById.get(r.persona_id)?.[key] as string) ?? "unknown";
        (g[v] ??= []).push(r.clicked);
      }
      return Object.fromEntries(Object.entries(g).map(([k, v]) => [k, { n: v.length, click_rate: rate(v) }]));
    };
    const pick = (filter: (r: ReactionRow) => boolean, n: number) =>
      rs.filter(filter).map((r) => r.reason).filter((x): x is string => Boolean(x)).slice(0, n);

    return {
      simulation_id: simulationId,
      option_id: o.id,
      n: rs.length,
      stop_rate: rate(rs.map((r) => r.stopped)),
      watch_rate: rate(rs.map((r) => r.watched)),
      click_rate: rate(clicks),
      cart_rate: rate(rs.map((r) => r.carted)),
      buy_rate: rate(rs.map((r) => r.bought)),
      click_low: cb.length ? cb[Math.floor(0.05 * cb.length)] : 0,
      click_high: cb.length ? cb[Math.min(cb.length - 1, Math.floor(0.95 * cb.length))] : 0,
      hold_rate: scores.hold / 100,
      click_given_hold: scores.click / 100,
      stage_scores: scores,
      buy_source: buySource,
      intent_dist: meanDist(rs.filter((r) => r.watched && r.intent_dist).map((r) => r.intent_dist as number[])),
      score,
      score_low: boots[i].low,
      score_high: boots[i].high,
      win_chance: boots[i].winChance,
      confidence: confidenceLabel(boots[i].low, boots[i].high),
      top_reasons: [
        ...pick((r) => r.clicked, 3).map((t) => ({ kind: "for", text: t })),
        ...pick((r) => !r.stopped, 2).map((t) => ({ kind: "against", text: t })),
      ],
      segments: { tier: segment("tier"), gender: segment("gender"), price_sensitivity: segment("price_sensitivity") },
      diagnosis_status: "pending",
    };
  });

  // Skip the why + fix notes for API, back-test and capped runs (cost and speed).
  const skipDiagnosis = Boolean(sim?.was_capped) || sim?.source === "score_api" || sim?.source === "admin_backtest";
  rows.sort((a, b) => b.score - a.score);
  const ranked = rows.map((r, i) => ({ ...r, rank: i + 1, diagnosis_status: skipDiagnosis ? "skipped" : "pending" }));
  await db.from("sim_results").delete().eq("simulation_id", simulationId);
  if (ranked.length) await db.from("sim_results").insert(ranked);

  if (skipDiagnosis) await finishSimulation(simulationId);
  else await db.from("simulations").update({ status: "diagnosing" }).eq("id", simulationId);
}

async function finishSimulation(simulationId: string) {
  const db = createAdminClient();
  const { data: sim } = await db.from("simulations").select("was_capped").eq("id", simulationId).single();
  await db
    .from("simulations")
    .update({ status: sim?.was_capped ? "capped" : "done", completed_at: new Date().toISOString() })
    .eq("id", simulationId);
}

type Diagnosis = { verdict: string; won_because: string[]; lost_because: string[]; weakest_stage: StageKey; fix: string };

/** Writes the why + fix note for a few options per call; finishes the run when all are written. */
export async function diagnoseStep(simulationId: string) {
  const db = createAdminClient();
  const staleBefore = new Date(Date.now() - 120_000).toISOString();
  const { data: candidates } = await db
    .from("sim_results")
    .select("id")
    .eq("simulation_id", simulationId)
    .or(`diagnosis_status.eq.pending,and(diagnosis_status.eq.working,diagnosis_claimed_at.lt."${staleBefore}")`)
    .order("rank")
    .limit(STEP_CONCURRENCY);
  const ids = (candidates ?? []).map((c) => c.id);

  if (ids.length) {
    const { data: claimed } = await db
      .from("sim_results")
      .update({ diagnosis_status: "working", diagnosis_claimed_at: new Date().toISOString() })
      .in("id", ids)
      .or(`diagnosis_status.eq.pending,and(diagnosis_status.eq.working,diagnosis_claimed_at.lt."${staleBefore}")`)
      .select("*");
    if (claimed?.length) {
      const { data: all } = await db.from("sim_results").select("stage_scores").eq("simulation_id", simulationId);
      const median = (k: StageKey) => {
        const xs = (all ?? []).map((r) => Number((r.stage_scores as Record<StageKey, number>)?.[k] ?? 0)).sort((a, b) => a - b);
        return xs.length ? xs[Math.floor(xs.length / 2)] : 0;
      };
      const med = { stop: median("stop"), hold: median("hold"), click: median("click"), buy: median("buy") };
      const { data: sim } = await db.from("simulations").select("goal").eq("id", simulationId).single();
      const w = weightsFor(sim?.goal ?? "pick_winner");

      let cost = 0;
      await Promise.all(
        claimed.map(async (row) => {
          try {
            const [{ data: option }, { data: rs }] = await Promise.all([
              db.from("simulation_options").select("*").eq("id", row.option_id).single(),
              db.from("sim_reactions").select("stopped, watched, clicked, reason, intent_text").eq("option_id", row.option_id).limit(400),
            ]);
            const quotes = (f: (r: NonNullable<typeof rs>[number]) => boolean, field: "reason" | "intent_text", n = 6) =>
              (rs ?? []).filter(f).map((r) => r[field]).filter(Boolean).slice(0, n).map((t) => `- "${t}"`).join("\n") || "- (none)";
            const s = row.stage_scores as Record<StageKey, number>;
            const stages = (["stop", "hold", "click", "buy"] as StageKey[])
              .filter((k) => w[k] > 0)
              .map((k) => `${k}: ${Math.round(s[k])} (test median ${Math.round(med[k])})`)
              .join("; ");
            const content = `THE AD (ranked #${row.rank} of ${all?.length ?? "?"})
${optionBlock(option as OptionForPrompt)}

STAGE SCORES: ${stages}

Scrolled past (did not stop):
${quotes((r) => !r.stopped, "reason")}
Stopped but did not keep watching:
${quotes((r) => r.stopped && !r.watched, "reason")}
Watched but did not click:
${quotes((r) => r.watched && !r.clicked, "reason")}
Clicked:
${quotes((r) => r.clicked, "reason")}
What watchers said about buying:
${quotes((r) => r.watched, "intent_text", 8)}`;
            const res = await callClaude({ model: MODELS.diagnosis, system: DIAGNOSIS_SYSTEM, content, maxTokens: 600 });
            cost += res.costInr;
            const d = extractJson<Diagnosis>(res.text);
            await db
              .from("sim_results")
              .update({
                diagnosis: { ...d, model: MODELS.diagnosis, prompt_version: VERSIONS.diagnosisPrompt },
                diagnosis_status: "done",
              })
              .eq("id", row.id);
          } catch {
            await db.from("sim_results").update({ diagnosis_status: "failed" }).eq("id", row.id);
          }
        }),
      );
      if (cost) await db.rpc("add_sim_progress", { sim: simulationId, calls: 0, cost });
    }
  }

  const { count } = await db
    .from("sim_results")
    .select("id", { count: "exact", head: true })
    .eq("simulation_id", simulationId)
    .in("diagnosis_status", ["pending", "working"]);
  if (!count) await finishSimulation(simulationId);
}
