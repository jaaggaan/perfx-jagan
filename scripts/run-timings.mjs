/**
 * Timing of recent finished simulations (read-only, no AI cost): wait before the first reaction, time spent
 * reacting, total time and ₹ cost. Use it to compare runs before and after an engine change.
 *
 *   set -a; source .env.local; set +a
 *   node scripts/run-timings.mjs [count=15]
 *
 * Baseline (17 Dec 2026, before continuous steps and with nature-card builds still on): recent Quick 200-person
 * runs waited 350–500 s before the first reaction, reacted for 120–330 s, and cost ₹77–121.
 */
import { createClient } from "@supabase/supabase-js";

const N = Number(process.argv[2] ?? 15);
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

const { data: sims, error } = await db
  .from("simulations")
  .select("id, preset, status, agents_per_run, total_calls, done_calls, cost_inr, created_at, completed_at, context")
  .not("completed_at", "is", null)
  .order("created_at", { ascending: false })
  .limit(N);
if (error) throw error;

const sec = (a, b) => (a && b ? Math.round((b - a) / 1000) : "?");
for (const s of sims) {
  const [{ data: first }, { data: last }] = await Promise.all([
    db.from("sim_reactions").select("created_at").eq("simulation_id", s.id).order("created_at").limit(1),
    db.from("sim_reactions").select("created_at").eq("simulation_id", s.id).order("created_at", { ascending: false }).limit(1),
  ]);
  const t0 = new Date(s.created_at);
  const f = first?.[0] && new Date(first[0].created_at);
  const l = last?.[0] && new Date(last[0].created_at);
  console.log(
    [
      s.created_at.slice(0, 16),
      s.preset,
      s.status,
      s.context?.origin ?? "prod",
      `${s.agents_per_run} people`,
      `calls ${s.done_calls}/${s.total_calls}`,
      `₹${Number(s.cost_inr).toFixed(0)}`,
      `first reaction ${sec(t0, f)}s`,
      `reacting ${sec(f, l)}s`,
      `total ${sec(t0, new Date(s.completed_at))}s`,
    ].join(" | "),
  );
}
