// PerfX text embeddings, using Supabase's built-in gte-small model (free, no external API).
// Deploy:  supabase functions deploy perfx-embed --no-verify-jwt
// Secret:  supabase secrets set PERFX_EMBED_SECRET=<same value as in Vercel>
// Called only by the PerfX server with the shared secret header.

// deno-lint-ignore no-explicit-any
declare const Supabase: any;

const session = new Supabase.ai.Session("gte-small");
const MAX_TEXTS = 32;

/** Compares secrets in constant time, so response timing reveals nothing about the secret. */
function safeEqual(a: string, b: string) {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

Deno.serve(async (req: Request) => {
  const secret = Deno.env.get("PERFX_EMBED_SECRET")?.trim(); // trim: a pasted secret can carry a stray newline
  if (!secret || secret.length < 32 || !safeEqual((req.headers.get("x-perfx-secret") ?? "").trim(), secret)) {
    return new Response(JSON.stringify({ error: "unauthorised" }), { status: 401 });
  }
  let texts: unknown;
  try {
    ({ texts } = await req.json());
  } catch {
    return new Response(JSON.stringify({ error: "bad json" }), { status: 400 });
  }
  if (!Array.isArray(texts) || texts.length === 0 || texts.length > MAX_TEXTS) {
    return new Response(JSON.stringify({ error: `send 1-${MAX_TEXTS} texts` }), { status: 400 });
  }
  const embeddings: number[][] = [];
  for (const t of texts) {
    const v = await session.run(String(t).slice(0, 1000), { mean_pool: true, normalize: true });
    embeddings.push(Array.from(v as ArrayLike<number>));
  }
  return new Response(JSON.stringify({ model: "gte-small", embeddings }), { headers: { "content-type": "application/json" } });
});
