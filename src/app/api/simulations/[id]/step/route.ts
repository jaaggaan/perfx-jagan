import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { stepSimulation } from "@/lib/engine/run";

export const maxDuration = 60;

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  // Row-level security: only returns the simulation if the user can access its brand
  const { data: sim } = await supabase.from("simulations").select("id").eq("id", id).maybeSingle();
  if (!sim) return NextResponse.json({ error: "Not found" }, { status: 404 });
  try {
    const progress = await stepSimulation(id);
    return NextResponse.json(progress);
  } catch (e) {
    console.error("step failed", e); // details stay in server logs
    return NextResponse.json({ error: "Something went wrong. It has been logged; try again." }, { status: 500 });
  }
}
