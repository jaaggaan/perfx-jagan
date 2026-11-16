import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { MODELS } from "@/lib/config";
import { callClaudeStructured } from "@/lib/engine/claude";
import type { AiThemes } from "@/lib/report-ai";

/**
 * Creative brief for a designer, written from a simulation's results. No ads are generated:
 * the brief is direction that the brand's designer (or our team) turns into ads.
 * Cached in simulations.report_ai.briefs[kind:optionId].
 */

export type BriefKind = "variations" | "fix" | "new_angle";
export type Brief = {
  at?: string;
  title: string;
  objective: string;
  audience: string;
  keep: string[];
  change: string[];
  concepts: { name: string; hook: string; visual: string; on_screen_text: string; caption: string; cta: string; format: string; language: string }[];
  dont: string[];
  evidence: string[];
};

const SYSTEM = `You are a senior creative strategist at an Indian performance agency. Write a creative brief a designer and copywriter can execute today.
Base every point on the test results given: what people did, what they said, which groups responded. Do not invent data or claims the product can't support.
Plain, specific language. Hooks are the first 3 seconds or the first thing seen. Indian context (language, price, trust) matters.
Return exactly 3 concepts.`;

export async function getBrief(simulationId: string, kind: BriefKind, optionId: string | null, facts: string): Promise<Brief | null> {
  const db = createAdminClient();
  const key = `${kind}:${optionId ?? "all"}`;
  const { data: sim } = await db.from("simulations").select("report_ai").eq("id", simulationId).single();
  const ai = (sim?.report_ai ?? {}) as { briefs?: Record<string, Brief>; themes?: AiThemes };
  if (ai.briefs?.[key]) return ai.briefs[key];

  const ask =
    kind === "variations"
      ? "Brief 3 fresh variations of the WINNING ad below: same core idea and what worked, new executions so it doesn't tire. Keep what made it win."
      : kind === "fix"
        ? "Brief a fixed version of the ad below: keep what works (see its strong step), fix its biggest leak and the main objections."
        : "No ad clearly won. Brief 3 NEW angles that answer the biggest objections people gave, for the same audience.";
  const reasons = ai.themes
    ? ai.themes.themes.slice(0, 8).map((t) => `- ${t.kind === "for" ? "Clicked because" : "Passed because"}: ${t.label} (${Math.round(t.share * 100)}%)${t.quotes[0] ? ` e.g. "${t.quotes[0].text}"` : ""}`).join("\n")
    : "";
  const str = { type: "string" as const };
  const list = { type: "array" as const, items: str };
  try {
    const res = await callClaudeStructured<Brief>({
      // The copy model rejects forced tool replies (400 tool_choice), so briefs use the structured-output model
      model: MODELS.diagnosis,
      system: SYSTEM,
      content: `${ask}\n\nTEST RESULTS\n${facts}${reasons ? `\n\nWHAT PEOPLE SAID\n${reasons}` : ""}`,
      maxTokens: 3000,
      schema: {
        type: "object",
        properties: {
          title: str,
          objective: str,
          audience: str,
          keep: list,
          change: list,
          concepts: {
            type: "array",
            items: {
              type: "object",
              properties: { name: str, hook: str, visual: str, on_screen_text: str, caption: str, cta: str, format: str, language: str },
              required: ["name", "hook", "visual", "on_screen_text", "caption", "cta", "format", "language"],
            },
          },
          dont: list,
          evidence: list,
        },
        required: ["title", "objective", "audience", "keep", "change", "concepts", "dont", "evidence"],
      },
    });
    const brief = res.data;
    if (!brief || !Array.isArray(brief.concepts) || !brief.concepts.length) return null; // don't cache an incomplete brief
    for (const k of ["keep", "change", "dont", "evidence"] as const) if (!Array.isArray(brief[k])) brief[k] = [];
    brief.at = new Date().toISOString();
    await db.from("simulations").update({ report_ai: { ...ai, briefs: { ...(ai.briefs ?? {}), [key]: brief } } }).eq("id", simulationId);
    if (res.costInr) await db.rpc("add_sim_progress", { sim: simulationId, calls: 0, cost: res.costInr });
    return brief;
  } catch (e) {
    console.error("getBrief failed", e instanceof Error ? e.message : e);
    return null;
  }
}
