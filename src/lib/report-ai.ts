import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { MODELS } from "@/lib/config";
import { callClaudeStructured } from "@/lib/engine/claude";

/**
 * AI read of everything people said in one simulation.
 * The AI only names themes and says which answers belong to which theme. Shares are counted by us,
 * and every quote shown is a real answer, word for word, so nothing is invented.
 * Cached in simulations.report_ai.themes; about ₹1–3 per simulation 🔴.
 */

export type ThemeOut = {
  key: string;
  label: string;
  kind: "for" | "against";
  share: number; // share of the answers on that side (clicked or passed) that mention it
  count: number;
  base: number;
  byAd: Record<string, { count: number; base: number }>;
  quotes: { text: string; who: string; optionId: string }[];
};
export type AiThemes = { version: 1; at: string; read: number; clicked: number; passed: number; themes: ThemeOut[] };

type R = { id: number; option_id: string; persona_id: string; clicked: boolean; reason: string | null; intent_text: string | null };
type P = { id: string; age: number | null; gender: string | null; occupation: string | null; city: string | null };

const SYSTEM = `You read short answers that simulated Indian shoppers gave after seeing an ad: why they clicked, or why they passed.
Group the answers into clear themes a marketer can act on.
Rules:
- 4 to 8 themes for people who passed ("against") and 2 to 5 for people who clicked ("for").
- Labels in plain words, max 7 words, specific, e.g. "Never heard of the brand", "Wants real reviews first", "Price feels high for a new brand", "Dermatologist made it believable".
- Assign each answer to 0, 1 or 2 themes. Only assign when the answer clearly says it. Leave vague answers unassigned.
- Do not invent anything; use only what the answers say.`;

function who(p?: P) {
  if (!p) return "A shopper";
  const g = /^f/i.test(p.gender ?? "") ? "Woman" : /^m/i.test(p.gender ?? "") ? "Man" : "Person";
  return [g + (p.age ? `, ${p.age}` : ""), p.occupation, p.city].filter(Boolean).join(" · ");
}

export async function getAiThemes(simulationId: string, labelOf: (id: string) => string): Promise<AiThemes | null> {
  const db = createAdminClient();
  const { data: sim } = await db.from("simulations").select("report_ai").eq("id", simulationId).single();
  const cached = (sim?.report_ai as { themes?: AiThemes } | null)?.themes;
  if (cached?.version === 1) return cached;

  const all: R[] = [];
  for (let from = 0; ; from += 1000) {
    const { data } = await db.from("sim_reactions").select("id, option_id, persona_id, clicked, reason, intent_text").eq("simulation_id", simulationId).order("id").range(from, from + 999);
    all.push(...((data ?? []) as R[]));
    if (!data || data.length < 1000) break;
  }
  const text = (r: R) => `${r.reason ?? ""} ${r.intent_text ?? ""}`.replace(/\s+/g, " ").trim();
  const usable = all.filter((r) => text(r).length >= 15);
  if (usable.length < 10) return null;

  // Sample: every clicker (up to 30 per ad) and an even spread of people who passed, about 320 answers in all
  const ads = [...new Set(usable.map((r) => r.option_id))];
  const perAdPass = Math.max(15, Math.floor(160 / ads.length));
  const sample: R[] = [];
  for (const a of ads) {
    const rs = usable.filter((r) => r.option_id === a);
    sample.push(...rs.filter((r) => r.clicked).slice(0, 20));
    const pass = rs.filter((r) => !r.clicked);
    const step = Math.max(1, Math.floor(pass.length / perAdPass));
    for (let i = 0; i < pass.length && sample.filter((x) => x.option_id === a && !x.clicked).length < perAdPass; i += step) sample.push(pass[i]);
  }
  const letter = new Map(ads.map((a, i) => [a, String.fromCharCode(65 + i)]));
  const lines = sample.map((r, i) => `[${i}] ad ${letter.get(r.option_id)} · ${r.clicked ? "clicked" : "passed"} · ${text(r).slice(0, 180)}`);
  const content = `Ads: ${ads.map((a) => `${letter.get(a)} = ${labelOf(a)}`).join("; ")}\n\n${lines.join("\n")}`;

  const str = { type: "string" as const };
  let out: { themes: { key: string; label: string; kind: "for" | "against" }[]; assign: { i: number; keys: string[] }[] };
  let cost = 0;
  try {
    const res = await callClaudeStructured<typeof out>({
      model: MODELS.diagnosis,
      system: SYSTEM,
      content,
      maxTokens: 8000,
      schema: {
        type: "object",
        properties: {
          themes: { type: "array", items: { type: "object", properties: { key: str, label: str, kind: { type: "string", enum: ["for", "against"] } }, required: ["key", "label", "kind"] } },
          assign: { type: "array", items: { type: "object", properties: { i: { type: "integer" }, keys: { type: "array", items: str } }, required: ["i", "keys"] } },
        },
        required: ["themes", "assign"],
      },
    });
    out = { themes: Array.isArray(res.data?.themes) ? res.data.themes : [], assign: Array.isArray(res.data?.assign) ? res.data.assign : [] };
    cost = res.costInr;
    if (!out.themes.length || !out.assign.length) return null; // incomplete reply: show the keyword view instead
  } catch (e) {
    console.error("getAiThemes failed", e instanceof Error ? e.message : e);
    return null;
  }

  const { data: ps } = await db.from("personas").select("id, age, gender, occupation, city").in("id", [...new Set(sample.map((r) => r.persona_id))]);
  const personas = new Map(((ps ?? []) as P[]).map((p) => [p.id, p]));
  const clickedBase = sample.filter((r) => r.clicked).length;
  const passedBase = sample.length - clickedBase;
  const themes: ThemeOut[] = out.themes.map((t) => {
    const members = out.assign.filter((a) => Array.isArray(a.keys) && a.keys.includes(t.key) && sample[a.i]).map((a) => sample[a.i]).filter((r) => (t.kind === "for" ? r.clicked : !r.clicked));
    const byAd: ThemeOut["byAd"] = {};
    for (const a of ads) {
      const base = sample.filter((r) => r.option_id === a && (t.kind === "for" ? r.clicked : !r.clicked)).length;
      byAd[a] = { count: members.filter((r) => r.option_id === a).length, base };
    }
    const seen = new Set<string>();
    const quotes = members
      .filter((r) => {
        const k = text(r).slice(0, 40).toLowerCase();
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      })
      .slice(0, 3)
      .map((r) => ({ text: (r.intent_text || r.reason || "").trim(), who: who(personas.get(r.persona_id)), optionId: r.option_id }));
    const base = t.kind === "for" ? clickedBase : passedBase;
    return { key: t.key, label: t.label, kind: t.kind, count: members.length, base, share: base ? members.length / base : 0, byAd, quotes };
  });
  themes.sort((a, b) => b.share - a.share);
  const result: AiThemes = { version: 1, at: new Date().toISOString(), read: sample.length, clicked: clickedBase, passed: passedBase, themes: themes.filter((t) => t.count > 0) };

  const prev = (sim?.report_ai ?? {}) as Record<string, unknown>;
  await db.from("simulations").update({ report_ai: { ...prev, themes: result } }).eq("id", simulationId);
  if (cost) await db.rpc("add_sim_progress", { sim: simulationId, calls: 0, cost });
  return result;
}
