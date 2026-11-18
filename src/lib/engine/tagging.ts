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
    text: `Ad name: ${c.name}
Kind: ${c.kind}
${media.note ? `${media.note}\n` : "No image or frames available: tag from the written details.\n"}${c.description ? `Written description: ${c.description}\n` : ""}${c.headline ? `Headline: ${c.headline}\n` : ""}${c.primary_text ? `Caption: ${c.primary_text}\n` : ""}${c.offer ? `Offer: ${c.offer}\n` : ""}${c.language ? `Language: ${c.language}\n` : ""}${media.transcript ? `Spoken words: ${media.transcript.slice(0, 800)}\n` : ""}
Tag this ad. Return the JSON only.`,
  });

  const res = await callClaude({ model: MODELS.tagging, system: TAGGING_SYSTEM, content, maxTokens: 1200 });
  const raw = extractJson<Record<string, unknown>>(res.text);
  const description = typeof raw.description === "string" ? raw.description : "";
  const fresh: Record<string, unknown> = {};
  for (const k of TAG_KEYS) if (raw[k] !== undefined && raw[k] !== null) fresh[k] = String(raw[k]).slice(0, 200);
  if (Array.isArray(raw.meta_interests)) fresh.meta_interests = raw.meta_interests.map(String).slice(0, 3);
  const tags = { ...((c.tags ?? {}) as Record<string, unknown>), ...fresh, tag_version: TAG_LIST_VERSION, tag_prompt: VERSIONS.taggingPrompt, seen: media.blocks.length ? "image" : "text" };

  await db
    .from("creatives")
    .update({ tags, tags_source: "auto", description: c.description || description })
    .eq("id", creativeId);
  return { tags, description, costInr: res.costInr };
}
