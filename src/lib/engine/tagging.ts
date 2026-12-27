import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import { createAdminClient } from "@/lib/supabase/admin";
import { MODELS, VERSIONS } from "@/lib/config";
import { TAG_KEYS, TAG_LIST_VERSION } from "@/lib/tags";
import { callClaude, extractJson } from "./claude";
import { loadCreativeMedia } from "./creative-media";
import { TAGGING_SYSTEM } from "./prompts";

/**
 * Auto-tags one creative with tag list v1. Images are read by the vision model; videos are read from their
 * key frames (extracted at upload) plus spoken words; without frames, from the written description and copy.
 * Keeps any keys the team or other steps added (e.g. competitor flags), overwriting only the v1 tag keys.
 */
export async function autoTagCreative(creativeId: string) {
  const db = createAdminClient();
  const { data: c, error } = await db.from("creatives").select("*").eq("id", creativeId).single();
  if (error || !c) throw new Error("Creative not found");

  const media = await loadCreativeMedia(c);
  const content: Anthropic.ContentBlockParam[] = [...media.blocks];
  content.push({
    type: "text",
    // No ad name here (29 Nov 2026): names like "winner_v2" or "TEST_BAD" would bias the tags and description,
    // which the simulated audience then reads. The tagger judges only what the ad shows and says.
    text: `Kind: ${c.kind}
${media.note ? `${media.note}\n` : "No image or frames available: tag from the written details.\n"}${c.description ? `Written description: ${c.description}\n` : ""}${c.headline ? `Headline: ${c.headline}\n` : ""}${c.primary_text ? `Caption: ${c.primary_text}\n` : ""}${c.offer ? `Offer: ${c.offer}\n` : ""}${c.language ? `Language: ${c.language}\n` : ""}${media.transcript ? `Spoken words: ${media.transcript.slice(0, 800)}\n` : ""}
Tag this ad. Return the JSON only.`,
  });

  // 29 Nov 2026: tagging failed for some uploads (cut-off JSON, or an image the model refused).
  // Now: more room for the answer, one retry, then a text-only try without the image.
  const textOnly = content.filter((b) => b.type === "text");
  let raw: Record<string, unknown> | null = null;
  let costInr = 0;
  let lastError: unknown = null;
  for (const attempt of [content, content, textOnly]) {
    try {
      const res = await callClaude({ model: MODELS.tagging, system: TAGGING_SYSTEM, content: attempt, maxTokens: 2500 });
      costInr += res.costInr;
      raw = extractJson<Record<string, unknown>>(res.text);
      break;
    } catch (e) {
      lastError = e;
    }
  }
  if (!raw) throw new Error(`Auto-tag failed: ${lastError instanceof Error ? lastError.message.slice(0, 200) : "no usable answer from the model"}`);
  const description = typeof raw.description === "string" ? raw.description : "";
  const fresh: Record<string, unknown> = {};
  for (const k of TAG_KEYS) if (raw[k] !== undefined && raw[k] !== null) fresh[k] = String(raw[k]).slice(0, 200);
  if (Array.isArray(raw.meta_interests)) fresh.meta_interests = raw.meta_interests.map(String).slice(0, 3);
  const tags = { ...((c.tags ?? {}) as Record<string, unknown>), ...fresh, tag_version: TAG_LIST_VERSION, tag_prompt: VERSIONS.taggingPrompt, seen: media.blocks.length ? "image" : "text" };

  await db
    .from("creatives")
    .update({ tags, tags_source: "auto", description: c.description || description })
    .eq("id", creativeId);
  // Ad card right after the tags (sequential, so the two writes to `tags` can't overwrite each other)
  const { buildAdCard } = await import("./ad-card");
  const card = await buildAdCard({ ...c, tags }).catch(() => ({ card: null, costInr: 0 }));
  return { tags: card.card ? { ...tags, ad_card: card.card } : tags, description, costInr: costInr + card.costInr };
}
