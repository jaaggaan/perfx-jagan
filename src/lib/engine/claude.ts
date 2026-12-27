import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { costInr } from "@/lib/config";

let client: Anthropic | null = null;
function getClient() {
  if (!process.env.ANTHROPIC_API_KEY) throw new Error("ANTHROPIC_API_KEY is not set");
  // 2 min per request (the SDK default is 10 min): a hung call used to hold a run's prepare lock until it expired,
  // over and over, so the run never left "preparing" (17 Dec 2026)
  client ??= new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, timeout: 120_000 });
  return client;
}

export type ClaudeResult = { text: string; inputTokens: number; outputTokens: number; costInr: number };

export async function callClaude(opts: {
  model: string;
  system: string;
  content: Anthropic.ContentBlockParam[] | string;
  maxTokens?: number;
  /** Per-call limit; when set, the SDK's own retries are off so the caller decides what a timeout means. */
  timeoutMs?: number;
}): Promise<ClaudeResult> {
  const res = await getClient().messages.create(
    {
      model: opts.model,
      max_tokens: opts.maxTokens ?? 2000,
      system: opts.system,
      messages: [{ role: "user", content: opts.content }],
    },
    opts.timeoutMs ? { timeout: opts.timeoutMs, maxRetries: 0 } : undefined,
  );
  const text = res.content
    .filter((b): b is Anthropic.TextBlock => b.type === "text")
    .map((b) => b.text)
    .join("");
  const cacheRead = res.usage.cache_read_input_tokens ?? 0;
  const cacheWrite = res.usage.cache_creation_input_tokens ?? 0;
  const inputTokens = res.usage.input_tokens + cacheRead + cacheWrite;
  const outputTokens = res.usage.output_tokens;
  // Prompt caching (ad images are cached across persona calls): reads cost 0.1×, writes 1.25× the input price.
  const billedInput = res.usage.input_tokens + cacheRead * 0.1 + cacheWrite * 1.25;
  return { text, inputTokens, outputTokens, costInr: costInr(opts.model, billedInput, outputTokens) };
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

/** Forces a structured reply through a tool call, so the output is always valid JSON. */
export async function callClaudeStructured<T>(opts: {
  model: string;
  system: string;
  content: string;
  schema: Anthropic.Tool.InputSchema;
  maxTokens?: number;
}): Promise<{ data: T; costInr: number }> {
  const res = await getClient().messages.create({
    model: opts.model,
    max_tokens: opts.maxTokens ?? 3000,
    system: opts.system,
    tools: [{ name: "report", description: "Return the analysis.", input_schema: opts.schema }],
    tool_choice: { type: "tool", name: "report" },
    messages: [{ role: "user", content: opts.content }],
  });
  const block = res.content.find((b): b is Anthropic.ToolUseBlock => b.type === "tool_use");
  if (!block) throw new Error("No structured reply");
  return { data: block.input as T, costInr: costInr(opts.model, res.usage.input_tokens, res.usage.output_tokens) };
}
