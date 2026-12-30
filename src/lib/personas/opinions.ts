import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { MODELS } from "@/lib/config";
import { callClaudeStructured } from "@/lib/engine/claude";
import { personaLine, type PersonaForPrompt } from "@/lib/engine/prompts";
import { scrub } from "./nemotron";
import { fetchOpinionInputs, opinionInputLine } from "./opinion-input";

/**
 * Opinion bank (pilot, 15 Dec 2026): ~20 first-person opinions per person, written once from their full profile
 * and stored in `profile.opinions` and as rows in persona_opinions (by numbered category, for fast lookup). Grouped by the things an ad can show, so a run can later send only the
 * opinions that match the ad. Real-estate pool only for now; reactions do not read it yet.
 */
export const OPINIONS_VERSION = "opinions-0.3";

export const RE_OPINION_CATEGORIES = {
  location: "where they would buy, connectivity, how they react to projects outside their places",
  price: "budget fit, all-inclusive price vs 'starting from' prices, hidden charges",
  payment: "home loan, EMI, payment plans, down payment",
  builder_trust: "RERA, developer track record, known brand vs new developer",
  possession: "ready-to-move vs under-construction, delays",
  home: "configuration, size, must-haves, amenities, Vastu and direction",
  offers: "festive offers, freebies, pre-launch prices, discounts",
  proof: "real walkthroughs, sample flats, renders vs real photos, testimonials, celebrities",
  ad_style: "language, video vs static, tone, how much text they will read",
  action: "what they do after a good ad: WhatsApp, call, lead form, site visit, sharing their number",
} as const;
export type ReOpinionCategory = keyof typeof RE_OPINION_CATEGORIES;
export type OpinionBank = { v: string } & Record<ReOpinionCategory, string[]>;

const CATS = Object.keys(RE_OPINION_CATEGORIES) as ReOpinionCategory[];

/** Numbered categories (table public.opinion_categories, migration 0033): real estate = sector 12 → 1201–1210. */
export const RE_OPINION_CATEGORY_IDS = Object.fromEntries(CATS.map((c, i) => [c, 1201 + i])) as Record<ReOpinionCategory, number>;

/** Writes a person's opinions as rows (persona_opinions), replacing any older ones. */
export async function saveOpinionRows(personaId: string, bank: OpinionBank) {
  const db = createAdminClient();
  const rows = CATS.flatMap((c) => bank[c].map((opinion, position) => ({ persona_id: personaId, category_id: RE_OPINION_CATEGORY_IDS[c], position, opinion, version: bank.v })));
  const { error: delErr } = await db.from("persona_opinions").delete().eq("persona_id", personaId);
  if (delErr) return delErr.message;
  const { error } = await db.from("persona_opinions").insert(rows);
  return error?.message ?? null;
}

/** Opinions for a batch of people, only in the given categories: one indexed query. */
export async function opinionsFor(personaIds: string[], categoryIds: number[]) {
  const db = createAdminClient();
  const { data, error } = await db.from("persona_opinions").select("persona_id, category_id, position, opinion").in("persona_id", personaIds).in("category_id", categoryIds).order("category_id").order("position");
  if (error) throw error;
  const out = new Map<string, { category_id: number; opinion: string }[]>();
  for (const r of data ?? []) out.set(r.persona_id, [...(out.get(r.persona_id) ?? []), { category_id: r.category_id, opinion: r.opinion }]);
  return out;
}

const SYSTEM = `You turn detailed profiles of simulated Indian property buyers into an "opinion bank": short opinions in the person's own voice that another model uses to predict how they react to real-estate ads on Instagram/Facebook.
Rules:
- Exactly 2 opinions per category, first person, max 18 words each, plain English (a Hindi word is fine).
- Every opinion must follow from THIS person's profile (budget, city, segment, stage, family, risk appetite). Use their real numbers, places and habits. Never generic ("I like good quality").
- Keep doubts, low interest and contradictions honestly. Sceptics stay sceptical; casual browsers stay casual.
- Say what they would DO or THINK when an ad shows that thing.
- Property only: every opinion is about buying a home or plot. The "offers" category is about property offers only: waived stamp duty or registration, free parking, modular kitchen, gold coin, subvention / no EMI till possession, pre-launch price, spot-booking discount.
- People differ: some are won over by offers, renders, celebrities or urgency; some only trust documents; many are just browsing. Do not give everyone the same suspicions or the same wording.
- Never mention religion, caste, places of worship, health conditions, politics or sexuality.`;

const PER_CALL = 5;
/** Online-shopping ideas that bleed in from the general profile; meaningless for property, so those sentences are dropped. */
const OFF_TOPIC = /free delivery|easy returns?|returns? policy|cashback|cash back|warranty|flash sale|no-cost emi/i;
const clean = (s: string) =>
  scrub(s)
    .split(/(?<=[.!?;])\s+/)
    .filter((x) => x && !OFF_TOPIC.test(x))
    .join(" ")
    .trim();

export function hasOpinions(profile: Record<string, unknown> | null | undefined) {
  const o = profile?.opinions as OpinionBank | undefined;
  return Boolean(o && typeof o === "object" && o.v === OPINIONS_VERSION);
}

/** Writes opinion banks for real-estate people who don't have one yet and saves them on the person. */
export async function buildReOpinionBanks(people: (PersonaForPrompt & { id: string })[], maxCalls = 10) {
  const db = createAdminClient();
  const todo = people.filter((p) => !hasOpinions(p.profile));
  const batches: (typeof todo)[] = [];
  for (let i = 0; i < todo.length && batches.length < maxCalls; i += PER_CALL) batches.push(todo.slice(i, i + PER_CALL));
  let costInr = 0;
  let done = 0;
  const failed: string[] = [];
  await Promise.all(
    batches.map(async (batch) => {
      try {
        // Slim input (opinion-input.ts, view persona_opinion_input): 32 fields instead of the whole profile
        const slim = new Map((await fetchOpinionInputs(db, batch.map((p) => p.id))).map((r) => [r.id, r]));
        const res = await callClaudeStructured<{ people: ({ code: string } & Record<string, string[]>)[] }>({
          model: MODELS.nature,
          system: SYSTEM,
          content: `Write an opinion bank for each person.
Categories (2 opinions each):
${CATS.map((c) => `- ${c}: ${RE_OPINION_CATEGORIES[c]}`).join("\n")}

THE PEOPLE
${batch.map((p) => (slim.get(p.id) ? opinionInputLine(slim.get(p.id)!) : personaLine(p))).join("\n")}`,
          schema: {
            type: "object",
            properties: {
              people: {
                type: "array",
                items: {
                  type: "object",
                  properties: Object.fromEntries([["code", { type: "string" }], ...CATS.map((c) => [c, { type: "array", items: { type: "string" } }])]),
                  required: ["code", ...CATS],
                },
              },
            },
            required: ["people"],
          },
          maxTokens: 900 * batch.length + 200,
        });
        costInr += res.costInr;
        const byCode = new Map(batch.map((p) => [p.code, p]));
        await Promise.all(
          (res.data.people ?? []).map(async (a) => {
            const p = byCode.get(a.code);
            if (!p) return;
            // clean: drops sentences naming a religion, caste or place of worship, or online-shopping ideas (the prompt asks; this enforces)
            const bank = { v: OPINIONS_VERSION, ...Object.fromEntries(CATS.map((c) => [c, (Array.isArray(a[c]) ? a[c] : []).map((s) => clean(String(s))).filter(Boolean).slice(0, 2).map((s) => s.slice(0, 160))])) } as OpinionBank;
            if (CATS.some((c) => !bank[c].length)) return failed.push(p.code);
            const profile = { ...((p.profile ?? {}) as Record<string, unknown>), opinions: bank };
            const { error } = await db.from("personas").update({ profile }).eq("id", p.id);
            if (error) return failed.push(p.code);
            p.profile = profile;
            if (await saveOpinionRows(p.id, bank)) return failed.push(p.code);
            done++;
          }),
        );
      } catch {
        failed.push(...batch.map((p) => p.code));
      }
    }),
  );
  return { done, costInr, failed };
}

/** Ids of the real-estate opinion set: everyone with a location opinion row (category 1201). One small indexed read. */
export async function opinionSetIds() {
  const db = createAdminClient();
  const ids = new Set<string>();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from("persona_opinions").select("persona_id").eq("category_id", RE_OPINION_CATEGORY_IDS.location).range(from, from + 999);
    if (error) throw error;
    for (const r of data ?? []) ids.add(r.persona_id);
    if (!data || data.length < 1000) break;
  }
  return ids;
}
