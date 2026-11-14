import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { costInr } from "@/lib/config";

let client: Anthropic | null = null;
function getClient() {
  if (!process.env.ANTHROPIC_API_KEY) throw new Error("ANTHROPIC_API_KEY is not set");
  client ??= new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  return client;
}

export type ClaudeResult = { text: string; inputTokens: number; outputTokens: number; costInr: number };

export async function callClaude(opts: {
  model: string;
  system: string;
  content: Anthropic.ContentBlockParam[] | string;
  maxTokens?: number;
}): Promise<ClaudeResult> {
  const res = await getClient().messages.create({
    model: opts.model,
    max_tokens: opts.maxTokens ?? 2000,
    system: opts.system,
    messages: [{ role: "user", content: opts.content }],
  });
  const text = res.content
    .filter((b): b is Anthropic.TextBlock => b.type === "text")
    .map((b) => b.text)
    .join("");
  const inputTokens = res.usage.input_tokens + (res.usage.cache_read_input_tokens ?? 0);
  const outputTokens = res.usage.output_tokens;
  return { text, inputTokens, outputTokens, costInr: costInr(opts.model, inputTokens, outputTokens) };
}

/** Pulls the first JSON object or array out of a model reply. */
export function extractJson<T>(text: string): T {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = fenced ? fenced[1] : text;
  const start = body.search(/[[{]/);
  if (start < 0) throw new Error("No JSON in model reply");
  const open = body[start];
  const close = open === "[" ? "]" : "}";
  const end = body.lastIndexOf(close);
  return JSON.parse(body.slice(start, end + 1)) as T;
}
