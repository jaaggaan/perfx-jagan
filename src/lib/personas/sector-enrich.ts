import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { MODELS } from "@/lib/config";
import { callClaudeStructured } from "@/lib/engine/claude";
import { personaLine, type PersonaForPrompt } from "@/lib/engine/prompts";
import { SECTORS, SECTOR_QSET_VERSION, SECTOR_QUESTIONS, sectorProfileKey, sectorQuestionSpec, type SectorKey } from "./sectors";

/** People per AI call when filling sector answers. 🔴 */
const PER_CALL = 4;

const SYSTEM = `You answer extra questions about ONE shopping sector for existing Indian personas in an ad-simulation panel.
Rules:
- Stay fully consistent with each person's profile: income, city, age, job, habits, what they already buy. A ₹20K/month household does not spend ₹5,000 on one shirt.
- Many people only touch this sector lightly; say so honestly instead of inventing enthusiasm. People must not sound alike.
- Short, specific answers (max 15 words), Indian brands and prices where natural. Never mention religion, caste, health conditions, politics or sexuality.`;

/**
 * Fills the sector question set for people who don't have it yet and saves it into their profile
 * (`profile.sector_<key>`). Several calls run in parallel; people that fail are left for the next step.
 */
export async function enrichSectorAnswers(people: (PersonaForPrompt & { id: string })[], sector: SectorKey, maxCalls = 12) {
  const db = createAdminClient();
  const keys = SECTOR_QUESTIONS[sector].map((q) => q.key);
  const batches: (typeof people)[] = [];
  for (let i = 0; i < people.length && batches.length < maxCalls; i += PER_CALL) batches.push(people.slice(i, i + PER_CALL));
  let costInr = 0;
  let done = 0;
  await Promise.all(
    batches.map(async (batch) => {
      try {
        const res = await callClaudeStructured<{ people: { code: string; answers: Record<string, string> }[] }>({
          model: MODELS.reactions,
          system: SYSTEM,
          content: `SECTOR: ${SECTORS[sector].label}\n\nQUESTIONS (answer every key)\n${sectorQuestionSpec(sector)}\n\nTHE PEOPLE\n${batch.map((p) => personaLine(p)).join("\n")}`,
          schema: {
            type: "object",
            properties: {
              people: {
                type: "array",
                items: {
                  type: "object",
                  properties: { code: { type: "string" }, answers: { type: "object", properties: Object.fromEntries(keys.map((k) => [k, { type: "string" }])), required: keys } },
                  required: ["code", "answers"],
                },
              },
            },
            required: ["people"],
          },
          maxTokens: 450 * batch.length + 300,
        });
        costInr += res.costInr;
        const byCode = new Map(batch.map((p) => [p.code, p]));
        await Promise.all(
          (res.data.people ?? []).map(async (a) => {
            const p = byCode.get(a.code);
            if (!p || !a.answers) return;
            const answers = Object.fromEntries(keys.filter((k) => a.answers[k]).map((k) => [k, String(a.answers[k]).slice(0, 200)]));
            if (Object.keys(answers).length < Math.ceil(keys.length * 0.8)) return; // incomplete: try again next step
            const profile = { ...((p.profile ?? {}) as Record<string, unknown>), [sectorProfileKey(sector)]: { ...answers, v: SECTOR_QSET_VERSION } };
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
  return { done, costInr };
}
