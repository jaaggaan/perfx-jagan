import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import { createAdminClient } from "@/lib/supabase/admin";
import { MODELS } from "@/lib/config";
import { callClaude, extractJson } from "./claude";
import { TAGGING_SYSTEM } from "./prompts";

type Tags = {
  description: string;
  hook: string;
  format: string;
  angle: string;
  offer: string;
  language: string;
  faces: string;
  on_screen_text: string;
  cta: string;
  meta_interests?: string[];
};

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/gif", "image/webp"] as const;

/**
 * Auto-tags one creative. Images are read by the vision model; videos are tagged from
 * their written description and copy (video frame decoding comes in V0).
 */
export async function autoTagCreative(creativeId: string) {
  const db = createAdminClient();
  const { data: c, error } = await db.from("creatives").select("*").eq("id", creativeId).single();
  if (error || !c) throw new Error("Creative not found");

  const content: Anthropic.ContentBlockParam[] = [];
  if (c.kind === "image" && c.file_path) {
    const { data: file } = await db.storage.from("creatives").download(c.file_path);
    if (file) {
      const type = file.type as (typeof IMAGE_TYPES)[number];
      if (IMAGE_TYPES.includes(type) && file.size < 4_500_000) {
        const b64 = Buffer.from(await file.arrayBuffer()).toString("base64");
        content.push({ type: "image", source: { type: "base64", media_type: type, data: b64 } });
      }
    }
  }
  content.push({
    type: "text",
    text: `Ad name: ${c.name}
Kind: ${c.kind}
${c.description ? `Written description: ${c.description}\n` : ""}${c.headline ? `Headline: ${c.headline}\n` : ""}${c.primary_text ? `Caption: ${c.primary_text}\n` : ""}${c.offer ? `Offer: ${c.offer}\n` : ""}${c.language ? `Language: ${c.language}\n` : ""}
Tag this ad. Return the JSON only.`,
  });

  const res = await callClaude({ model: MODELS.tagging, system: TAGGING_SYSTEM, content, maxTokens: 600 });
  const tags = extractJson<Tags>(res.text);
  const { description, ...rest } = tags;

  await db
    .from("creatives")
    .update({
      tags: rest,
      tags_source: "auto",
      description: c.description || description,
    })
    .eq("id", creativeId);
  return { tags: rest, description, costInr: res.costInr };
}
