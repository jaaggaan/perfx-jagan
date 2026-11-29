import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import { createAdminClient } from "@/lib/supabase/admin";
import { callClaude, extractJson } from "@/lib/engine/claude";
import { loadMediaFor } from "@/lib/engine/creative-media";
import { optionBlock } from "@/lib/engine/prompts";
import { MODELS } from "@/lib/config";
import { KPIS, type BacktestMeta } from "@/lib/backtest";

/**
 * Plain-AI baseline for back-tests (29 Nov 2026): what you'd get by asking a general AI model
 * "which of these ads will do best?" with no simulated audience. PerfX has to beat this, or the
 * audience isn't adding anything. Same ads, same images, no results, ads shown as letters (never
 * their names, which can leak hints like "winner_v2"). 3 runs per ad set, positions averaged.
 */
export const BASELINE_RUNS = 3;
export const BASELINE_MODEL = MODELS.copy;
export const BASELINE_VERSION = "baseline-1.0";

const SYSTEM = `You are an experienced Indian performance marketer. You will see several Meta (Instagram/Facebook) ads from the same brand that ran against each other in one ad set, to the same audience, at the same time.
Rank them from best to worst on the metric you are given. Judge only from the ads themselves. Reply with JSON only: {"ranking": ["B", "A", ...], "why": "one short sentence"}. Every letter exactly once.`;

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

export async function runBaseline(simulationId: string) {
  const db = createAdminClient();
  const { data: sim } = await db.from("simulations").select("id, cost_inr, backtest, brands(name, category)").eq("id", simulationId).single();
  const meta = sim?.backtest as BacktestMeta | null;
  if (!sim || !meta?.groups) return;
  const save = async (baseline: BacktestMeta["baseline"], extraCost = 0) => {
    const { data: cur } = await db.from("simulations").select("backtest, cost_inr").eq("id", simulationId).single();
    await db
      .from("simulations")
      .update({ backtest: { ...(cur?.backtest as BacktestMeta), baseline }, cost_inr: Number(cur?.cost_inr ?? 0) + extraCost })
      .eq("id", simulationId);
  };
  await save({ status: "running", model: BASELINE_MODEL, runs: BASELINE_RUNS });

  try {
    const { data: options } = await db.from("simulation_options").select("id, past_ad_id, creative_id, description, headline, primary_text, offer, language, format, tags").eq("simulation_id", simulationId);
    const byPast = new Map((options ?? []).map((o) => [o.past_ad_id as string, o]));
    const media = await loadMediaFor((options ?? []).map((o) => o.creative_id).filter(Boolean) as string[]);
    const brand = sim.brands as unknown as { name: string; category: string | null } | null;
    const kpi = KPIS[meta.kpi];

    let cost = 0;
    const avgRank: Record<string, number> = {};
    await Promise.all(
      Object.values(meta.groups).map(async (ids) => {
        const ads = ids.map((id) => byPast.get(id)).filter((o): o is NonNullable<typeof o> => Boolean(o));
        if (ads.length < 2) return;
        const content: Anthropic.ContentBlockParam[] = [
          { type: "text", text: `Brand: ${brand?.name ?? "unknown"} (${brand?.category ?? "category not given"}). Market: India. Metric to rank on: ${kpi.label}, ${kpi.higherIsBetter ? "higher is better" : "lower is better"}.` },
        ];
        ads.forEach((o, i) => {
          const m = o.creative_id ? media.get(o.creative_id) : undefined;
          content.push({ type: "text", text: `\n=== AD ${LETTERS[i]} ===` });
          if (m?.blocks.length) content.push(...m.blocks);
          // Tags are left out on purpose: the baseline sees the ad itself, like a marketer would
          content.push({ type: "text", text: optionBlock({ ...o, label: "", tags: {} }, m) });
        });
        content.push({ type: "text", text: `\nRank all ${ads.length} ads (${LETTERS.slice(0, ads.length).join(", ")}) best to worst on ${kpi.label}. JSON only.` });

        const sums = new Map<string, { total: number; n: number }>();
        const runs = await Promise.all(
          Array.from({ length: BASELINE_RUNS }, async () => {
            try {
              const res = await callClaude({ model: BASELINE_MODEL, system: SYSTEM, content, maxTokens: 300 });
              cost += res.costInr;
              const out = extractJson<{ ranking: string[] }>(res.text);
              const seen = new Set<string>();
              const order = (out.ranking ?? []).map((l) => String(l).trim().toUpperCase()).filter((l) => LETTERS.indexOf(l) >= 0 && LETTERS.indexOf(l) < ads.length && !seen.has(l) && seen.add(l));
              // Any letters the model forgot go last, in order
              for (const l of LETTERS.slice(0, ads.length)) if (!seen.has(l)) order.push(l);
              return order;
            } catch {
              return null;
            }
          }),
        );
        for (const order of runs) {
          if (!order) continue;
          order.forEach((l, pos) => {
            const id = ads[LETTERS.indexOf(l)].past_ad_id as string;
            const s = sums.get(id) ?? { total: 0, n: 0 };
            s.total += pos + 1;
            s.n += 1;
            sums.set(id, s);
          });
        }
        for (const [id, s] of sums) avgRank[id] = s.total / s.n;
      }),
    );
    if (!Object.keys(avgRank).length) throw new Error("The model gave no usable rankings.");
    await save({ status: "done", model: BASELINE_MODEL, runs: BASELINE_RUNS, avg_rank: avgRank, cost_inr: cost, finished_at: new Date().toISOString() }, cost);
  } catch (e) {
    await save({ status: "failed", model: BASELINE_MODEL, error: e instanceof Error ? e.message.slice(0, 300) : "failed" });
  }
}
