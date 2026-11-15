import "server-only";
import { SSR_ANCHOR_SETS, SSR_LEAD_ANCHOR_SETS } from "./scoring";

/**
 * Text embeddings for the SSR purchase-intent step.
 * Runs inside our own stack: a Supabase Edge Function using Supabase's built-in free
 * "gte-small" model (supabase/functions/perfx-embed). No extra vendor or API key.
 * If it isn't deployed or fails, scoring falls back to the yes/no ladder (and says so).
 */
const FUNCTION_NAME = "perfx-embed";
export const EMBED_MODEL = "supabase/gte-small";

export function embeddingsEnabled() {
  return process.env.PERFX_EMBEDDINGS !== "off" && Boolean(process.env.PERFX_EMBED_SECRET && process.env.NEXT_PUBLIC_SUPABASE_URL);
}

export async function embedTexts(texts: string[]): Promise<number[][]> {
  if (!texts.length) return [];
  const url = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/${FUNCTION_NAME}`;
  const out: number[][] = [];
  for (let i = 0; i < texts.length; i += 32) {
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", "x-perfx-secret": process.env.PERFX_EMBED_SECRET?.trim() ?? "" },
      body: JSON.stringify({ texts: texts.slice(i, i + 32) }),
    });
    if (!res.ok) throw new Error(`Embedding function returned ${res.status}`);
    const json = (await res.json()) as { embeddings: number[][] };
    out.push(...json.embeddings);
  }
  return out;
}

const anchorCache = new Map<string, Promise<number[][][]>>();

/** Reference answers embedded once per server instance. `kind` = "buy" (default) or "lead" (lead ads). */
export function anchorEmbeddings(kind: "buy" | "lead" = "buy") {
  const sets = kind === "lead" ? SSR_LEAD_ANCHOR_SETS : SSR_ANCHOR_SETS;
  let p = anchorCache.get(kind);
  if (!p) {
    p = embedTexts(sets.flat())
      .then((flat) => sets.map((set, i) => set.map((_, k) => flat[i * 5 + k])))
      .catch((e) => {
        anchorCache.delete(kind);
        throw e;
      });
    anchorCache.set(kind, p);
  }
  return p;
}
