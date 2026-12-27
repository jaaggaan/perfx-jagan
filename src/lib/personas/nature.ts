import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { MODELS, VERSIONS } from "@/lib/config";
import { callClaudeStructured } from "@/lib/engine/claude";
import { personaLine, type PersonaForPrompt } from "@/lib/engine/prompts";

/**
 * Nature card (nature-0.1, 9 Dec 2026): a short description of how one person behaves in a feed, written ONCE
 * from their full 48-answer profile and stored in `profile.nature`. Card-path reactions use it instead of the
 * full profile (~100 tokens instead of ~1,200), so 8 people fit in one call. The full profile is still used
 * for the anchor group, sector answers, Ask the audience and building new people.
 */
export type { NatureCard } from "@/lib/engine/prompts";
import type { NatureCard } from "@/lib/engine/prompts";

const KEYS: (keyof NatureCard)[] = ["who", "stops_for", "scrolls_past", "price", "trusts", "turn_offs", "language", "shops"];

const SYSTEM = `You compress detailed profiles of simulated Indian shoppers into short "nature cards" that another model uses to predict how each person reacts to ads in their Instagram/Facebook feed.
Rules:
- Keep what changes ad reactions; drop the rest. Be specific to THIS person (their city, money, habits, brands), never generic ("likes good quality").
- Keep contradictions and low interest honestly ("rarely shops online", "ignores most ads").
- Each field max 14 words. Plain English, Indian context (₹, COD, Hinglish) where it fits.
- Never mention religion, caste, health conditions, politics or sexuality.`;

const PER_CALL = 8;

export function hasNature(profile: Record<string, unknown> | null | undefined) {
  const n = profile?.nature as NatureCard | undefined;
  return Boolean(n && typeof n === "object" && n.v === VERSIONS.nature && n.who);
}

/**
 * Writes nature cards for people who don't have one (or have an old version) and saves them. Several calls run
 * in parallel; anyone who fails is simply left for the next step. Mutates `p.profile` on success.
 */
export async function buildNatureCards(people: (PersonaForPrompt & { id: string })[], maxCalls = 12) {
  const db = createAdminClient();
  const todo = people.filter((p) => !hasNature(p.profile));
  const batches: (typeof todo)[] = [];
  for (let i = 0; i < todo.length && batches.length < maxCalls; i += PER_CALL) batches.push(todo.slice(i, i + PER_CALL));
  let costInr = 0;
  let done = 0;
  await Promise.all(
    batches.map(async (batch) => {
      try {
        const res = await callClaudeStructured<{ people: ({ code: string } & Record<string, string>)[] }>({
          model: MODELS.nature,
          system: SYSTEM,
          content: `Write a nature card for each person.
Fields: who (age, gender, job, city/tier, money situation, life stage in one line); stops_for (what makes them stop scrolling); scrolls_past (what they ignore); price (budget and price stance); trusts (what makes an ad or brand believable to them); turn_offs; language (languages and script they read comfortably); shops (how and where they buy online, COD/UPI, how often).

THE PEOPLE
${batch.map((p) => personaLine(p)).join("\n")}`,
          schema: {
            type: "object",
            properties: {
              people: {
                type: "array",
                items: {
                  type: "object",
                  properties: Object.fromEntries([["code", { type: "string" }], ...KEYS.filter((k) => k !== "v").map((k) => [k, { type: "string" }])]),
                  required: ["code", ...KEYS.filter((k) => k !== "v")],
                },
              },
            },
            required: ["people"],
          },
          maxTokens: 500 * batch.length + 300, // a card runs about 300 tokens; a smaller cap cut replies off and saved nothing (17 Dec)
        });
        costInr += res.costInr;
        const byCode = new Map(batch.map((p) => [p.code, p]));
        await Promise.all(
          (res.data.people ?? []).map(async (a) => {
            const p = byCode.get(a.code);
            if (!p || !a.who) return;
            const nature = Object.fromEntries(KEYS.filter((k) => k !== "v").map((k) => [k, String(a[k] ?? "").slice(0, 160)])) as Omit<NatureCard, "v">;
            const profile = { ...((p.profile ?? {}) as Record<string, unknown>), nature: { v: VERSIONS.nature, ...nature } };
            const { error } = await db.from("personas").update({ profile }).eq("id", p.id);
            if (!error) {
              p.profile = profile;
              done++;
            }
          }),
        );
      } catch {
        // left for the next step
      }
    }),
  );
  return { done, costInr, missing: todo.length - done };
}
