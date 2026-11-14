import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { workspaceFromRequest } from "@/lib/apikeys";
import { stepSimulation } from "@/lib/engine/run";

export const maxDuration = 60;

/** Each poll advances the run by one step; returns results once finished. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const workspaceId = await workspaceFromRequest(req);
  if (!workspaceId) return NextResponse.json({ error: "Invalid or missing API key" }, { status: 401 });

  const db = createAdminClient();
  const { data: sim } = await db.from("simulations").select("id, status, is_demo, engine_version, prompt_version, persona_set_version, model, brands!inner(workspace_id)").eq("id", id).eq("brands.workspace_id", workspaceId).maybeSingle();
  if (!sim) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const progress = sim.status === "running" ? await stepSimulation(id) : null;
  const status = progress?.status ?? sim.status;
  if (!["done", "capped"].includes(status)) return NextResponse.json({ simulation_id: id, status, progress });

  const { data: results } = await db
    .from("sim_results")
    .select("rank, score, stop_rate, watch_rate, click_rate, click_low, click_high, cart_rate, buy_rate, simulation_options(label, position)")
    .eq("simulation_id", id)
    .order("rank");
  return NextResponse.json({
    simulation_id: id,
    status,
    is_demo: sim.is_demo,
    versions: { engine: sim.engine_version, prompt: sim.prompt_version, personas: sim.persona_set_version, model: sim.model },
    results,
  });
}
