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
import {
  REACTION_SYSTEM,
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
};

/** Enforce the ladder: a later step can't be true if an earlier one is false. */
function normalise(r: Reaction): Reaction {
  const stopped = Boolean(r.stopped);
  const watched = stopped && Boolean(r.watched);
  const clicked = watched && Boolean(r.clicked);
  const carted = clicked && Boolean(r.carted);
  const bought = carted && Boolean(r.bought);
  return { ...r, stopped, watched, clicked, carted, bought };
}

/**
 * Runs the next few jobs of a simulation. The run page calls this repeatedly,
 * so no single request runs long (works within Vercel function time limits).
 */
export async function stepSimulation(simulationId: string) {
  const db = createAdminClient();
  const { data: sim } = await db.from("simulations").select("*, brands(name, category, brand_stage, aov_inr, cod_share_pct)").eq("id", simulationId).single();
  if (!sim) throw new Error("Simulation not found");
  if (!["running"].includes(sim.status)) return progress(sim);

  if (Number(sim.cost_inr) >= Number(sim.cost_cap_inr)) {
    await db.from("simulations").update({ status: "capped", error: "Cost cap reached; results use the reactions collected so far." }).eq("id", simulationId);
    await aggregateSimulation(simulationId);
    return progress({ ...sim, status: "capped" });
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
          maxTokens: 120 * batch.length + 200,
        });
        const parsed = extractJson<Reaction[]>(res.text);
        const byCode = new Map(parsed.map((r) => [r.code, normalise(r)]));
        const rows = batch
          .map((p) => {
            const r = byCode.get(p.code);
            if (!r) return null;
            return {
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
              raw: r,
            };
          })
          .filter((r): r is NonNullable<typeof r> => r !== null);
        if (rows.length) await db.from("sim_reactions").insert(rows);
        await db
          .from("sim_jobs")
          .update({ status: "done", input_tokens: res.inputTokens, output_tokens: res.outputTokens, cost_inr: res.costInr, error: null })
          .eq("id", job.id);
        return { ok: true, cost: res.costInr };
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e);
        await db
          .from("sim_jobs")
          .update({ status: job.attempts >= 3 ? "failed" : "pending", error: message.slice(0, 500) })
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

const WEIGHTS = { stop: 0.1, watch: 0.15, click: 0.35, cart: 0.2, buy: 0.2 };

/** Turns reactions into ranked results with a 90% range on click rate and segment splits. */
export async function aggregateSimulation(simulationId: string) {
  const db = createAdminClient();
  await db.from("simulations").update({ status: "aggregating" }).eq("id", simulationId).eq("status", "running");

  const reactions: {
    option_id: string;
    persona_id: string;
    stopped: boolean;
    watched: boolean;
    clicked: boolean;
    carted: boolean;
    bought: boolean;
    reason: string | null;
  }[] = [];
  for (let from = 0; ; from += 1000) {
    const { data } = await db
      .from("sim_reactions")
      .select("option_id, persona_id, stopped, watched, clicked, carted, bought, reason")
      .eq("simulation_id", simulationId)
      .range(from, from + 999);
    reactions.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }

  const [{ data: options }, { data: personas }] = await Promise.all([
    db.from("simulation_options").select("id").eq("simulation_id", simulationId),
    db.from("personas").select("id, tier, gender, price_sensitivity"),
  ]);
  const personaById = new Map((personas ?? []).map((p) => [p.id, p]));

  const rate = (xs: boolean[]) => (xs.length ? xs.filter(Boolean).length / xs.length : 0);

  const rows = (options ?? []).map((o) => {
    const rs = reactions.filter((r) => r.option_id === o.id);
    const clicks = rs.map((r) => r.clicked);
    // Bootstrap 90% range for click rate (deterministic, 400 resamples)
    let seed = 7;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
    const boots: number[] = [];
    for (let b = 0; b < 400 && clicks.length; b++) {
      let c = 0;
      for (let i = 0; i < clicks.length; i++) if (clicks[Math.floor(rnd() * clicks.length)]) c++;
      boots.push(c / clicks.length);
    }
    boots.sort((a, b) => a - b);
    const low = boots.length ? boots[Math.floor(0.05 * boots.length)] : 0;
    const high = boots.length ? boots[Math.min(boots.length - 1, Math.floor(0.95 * boots.length))] : 0;

    const stop = rate(rs.map((r) => r.stopped));
    const watch = rate(rs.map((r) => r.watched));
    const click = rate(clicks);
    const cart = rate(rs.map((r) => r.carted));
    const buy = rate(rs.map((r) => r.bought));
    const score = WEIGHTS.stop * stop + WEIGHTS.watch * watch + WEIGHTS.click * click + WEIGHTS.cart * cart + WEIGHTS.buy * buy;

    const segment = (key: "tier" | "gender" | "price_sensitivity") => {
      const groups: Record<string, boolean[]> = {};
      for (const r of rs) {
        const v = (personaById.get(r.persona_id)?.[key] as string) ?? "unknown";
        (groups[v] ??= []).push(r.clicked);
      }
      return Object.fromEntries(Object.entries(groups).map(([k, v]) => [k, { n: v.length, click_rate: rate(v) }]));
    };

    const pick = (filter: (r: (typeof rs)[number]) => boolean, n: number) =>
      rs.filter(filter).map((r) => r.reason).filter((x): x is string => Boolean(x)).slice(0, n);

    return {
      simulation_id: simulationId,
      option_id: o.id,
      n: rs.length,
      stop_rate: stop,
      watch_rate: watch,
      click_rate: click,
      cart_rate: cart,
      buy_rate: buy,
      click_low: low,
      click_high: high,
      score,
      top_reasons: [
        ...pick((r) => r.clicked, 3).map((t) => ({ kind: "for", text: t })),
        ...pick((r) => !r.stopped, 2).map((t) => ({ kind: "against", text: t })),
      ],
      segments: { tier: segment("tier"), gender: segment("gender"), price_sensitivity: segment("price_sensitivity") },
    };
  });

  rows.sort((a, b) => b.score - a.score);
  const ranked = rows.map((r, i) => ({ ...r, rank: i + 1 }));
  await db.from("sim_results").delete().eq("simulation_id", simulationId);
  if (ranked.length) await db.from("sim_results").insert(ranked);

  const { data: sim } = await db.from("simulations").select("status").eq("id", simulationId).single();
  await db
    .from("simulations")
    .update({ status: sim?.status === "capped" ? "capped" : "done", completed_at: new Date().toISOString() })
    .eq("id", simulationId);
}
