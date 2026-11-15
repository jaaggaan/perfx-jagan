import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Live view of a running simulation for the swarm screen.
 * Returns only what a brand may see: how many simulated people have reacted, how far they got,
 * and a few recent quotes (first name, age, city). No persona codes, costs, prompts or models.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  // Row-level security: returns the simulation only if the caller can access its brand
  const { data: sim } = await supabase.from("simulations").select("id, agents_per_run, status").eq("id", id).maybeSingle();
  if (!sim) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const admin = createAdminClient();
  const { data: rows } = await admin
    .from("sim_reactions")
    .select("persona_id, stopped, clicked, bought, intent_score, reason, created_at")
    .eq("simulation_id", id)
    .order("created_at", { ascending: false })
    .limit(12000);

  type Best = 0 | 1 | 2 | 3 | 4; // 0 scrolled past, 1 stopped, 2 clicked, 3 would buy
  const best = new Map<string, Best>();
  for (const r of rows ?? []) {
    const lvl: Best = r.bought || Number(r.intent_score) >= 0.75 ? 3 : r.clicked ? 2 : r.stopped ? 1 : 0;
    const prev = best.get(r.persona_id);
    if (prev === undefined || lvl > prev) best.set(r.persona_id, lvl);
  }
  let stopped = 0, clicked = 0, wouldBuy = 0;
  for (const v of best.values()) {
    if (v >= 1) stopped++;
    if (v >= 2) clicked++;
    if (v >= 3) wouldBuy++;
  }

  const recent = (rows ?? []).filter((r) => r.reason).slice(0, 5);
  const ids = [...new Set(recent.map((r) => r.persona_id))];
  const { data: people } = ids.length ? await admin.from("personas").select("id, name, age, city").in("id", ids) : { data: [] };
  const who = new Map((people ?? []).map((p) => [p.id, p]));
  const feed = recent.map((r) => {
    const p = who.get(r.persona_id);
    const first = (p?.name ?? "Someone").split(" ")[0];
    const state = r.bought || Number(r.intent_score) >= 0.75 ? "buy" : r.clicked ? "click" : r.stopped ? "stop" : "past";
    return { who: [first, p?.age, p?.city].filter(Boolean).join(" · "), state, quote: String(r.reason).slice(0, 180) };
  });

  return NextResponse.json(
    { total: sim.agents_per_run ?? 0, seen: best.size, stopped, clicked, wouldBuy, feed },
    { headers: { "cache-control": "no-store" } },
  );
}
