import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  MAX_QUESTIONS_PER_SIM,
  MODELS,
  PERSONA_BATCH_SIZE,
  STEP_CONCURRENCY,
  VERSIONS,
} from "@/lib/config";
import { callClaude, extractJson } from "./claude";
import {
  ASK_SUMMARY_SYSTEM,
  ASK_SYSTEM,
  optionBlock,
  personaLine,
  type OptionForPrompt,
  type PersonaForPrompt,
} from "./prompts";

/**
 * Asks the same personas who took part in a simulation one follow-up question about one ad
 * (default: the #1 option), then summarises the answers into themes. Caller checks the role.
 */
export async function askAudience(input: {
  simulationId: string;
  optionId: string | null;
  question: string;
  userId: string | null;
}) {
  const db = createAdminClient();
  const question = input.question.trim().slice(0, 300);
  if (question.length < 3) throw new Error("Write a question first.");

  const { data: sim } = await db
    .from("simulations")
    .select("id, status, cost_inr, cost_cap_inr")
    .eq("id", input.simulationId)
    .single();
  if (!sim || !["done", "capped"].includes(sim.status))
    throw new Error("You can ask the audience once the run has finished.");
  if (Number(sim.cost_inr) >= Number(sim.cost_cap_inr))
    throw new Error("This run has reached its cost cap.");
  const { count } = await db
    .from("sim_questions")
    .select("id", { count: "exact", head: true })
    .eq("simulation_id", sim.id);
  if ((count ?? 0) >= MAX_QUESTIONS_PER_SIM)
    throw new Error(
      `Up to ${MAX_QUESTIONS_PER_SIM} follow-up questions per simulation.`,
    );

  let optionId = input.optionId;
  if (!optionId) {
    const { data: top } = await db
      .from("sim_results")
      .select("option_id")
      .eq("simulation_id", sim.id)
      .eq("rank", 1)
      .single();
    optionId = top?.option_id ?? null;
  }
  const { data: option } = await db
    .from("simulation_options")
    .select("*")
    .eq("id", optionId!)
    .eq("simulation_id", sim.id)
    .single();
  if (!option) throw new Error("Option not found.");

  // Same people as the run (run 1 sample), in a stable order.
  const { data: reacted } = await db
    .from("sim_reactions")
    .select("persona_id")
    .eq("simulation_id", sim.id)
    .eq("option_id", option.id)
    .eq("run_no", 1);
  const personaIds = [...new Set((reacted ?? []).map((r) => r.persona_id))];
  const { data: personas } = await db
    .from("personas")
    .select("*")
    .in("id", personaIds)
    .order("code");
  const list = (personas ?? []) as (PersonaForPrompt & { id: string })[];
  if (!list.length) throw new Error("No personas found for this run.");

  const batches: (typeof list)[] = [];
  for (let i = 0; i < list.length; i += PERSONA_BATCH_SIZE)
    batches.push(list.slice(i, i + PERSONA_BATCH_SIZE));

  let cost = 0;
  const answers: {
    tier: string | null;
    gender: string | null;
    age: number | null;
    answer: string;
  }[] = [];
  const askBatch = async (batch: typeof list) => {
    try {
      const res = await callClaude({
        model: MODELS.ask,
        system: ASK_SYSTEM,
        content: `THE AD THEY SAW\n${optionBlock(option as OptionForPrompt)}\n\nQUESTION FROM THE BRAND: ${question}\n\nTHE PEOPLE (${batch.length})\n${batch.map((p) => personaLine(p)).join("\n")}\n\nReturn the JSON array now.`,
        maxTokens: 90 * batch.length + 200,
      });
      cost += res.costInr;
      const parsed = extractJson<{ code: string; answer: string }[]>(res.text);
      const byCode = new Map(parsed.map((a) => [a.code, a.answer]));
      for (const p of batch) {
        const a = byCode.get(p.code);
        if (a)
          answers.push({
            tier: p.tier,
            gender: p.gender,
            age: p.age,
            answer: String(a).slice(0, 300),
          });
      }
    } catch {
      // a failed call just means fewer answers
    }
  };
  for (let i = 0; i < batches.length; i += STEP_CONCURRENCY)
    await Promise.all(batches.slice(i, i + STEP_CONCURRENCY).map(askBatch));
  if (!answers.length)
    throw new Error("The audience didn't answer (AI call failed). Try again.");

  let summary: unknown = null;
  try {
    const res = await callClaude({
      model: MODELS.ask,
      system: ASK_SUMMARY_SYSTEM,
      content: `QUESTION: ${question}\n\nANSWERS (${answers.length}):\n${answers.map((a) => `- ${a.answer}`).join("\n")}`,
      maxTokens: 600,
    });
    cost += res.costInr;
    summary = extractJson(res.text);
  } catch {
    summary = null;
  }

  await db.from("sim_questions").insert({
    simulation_id: sim.id,
    option_id: option.id,
    question,
    answers,
    summary,
    cost_inr: cost,
    model: MODELS.ask,
    prompt_version: VERSIONS.askPrompt,
    asked_by: input.userId,
  });
  await db.rpc("add_sim_progress", { sim: sim.id, calls: 0, cost });
}
