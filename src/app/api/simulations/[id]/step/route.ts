import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { stepSimulation } from "@/lib/engine/run";

// Preparing a run (pool read + pick) can pass 60 s on Vercel; 300 s is the Hobby max with Fluid compute (30 Dec 2026)
export const maxDuration = 300;

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  // Row-level security: only returns the simulation if the user can access its brand
  const { data: sim } = await supabase.from("simulations").select("id").eq("id", id).maybeSingle();
  if (!sim) return NextResponse.json({ error: "Not found" }, { status: 404 });
  try {
    const progress = await stepSimulation(id);
    const { data: claims } = await supabase.auth.getClaims(); // local token check, no Auth round trip per step
    const uid = claims?.claims?.sub;
    const { data: profile } = uid ? await supabase.from("profiles").select("is_admin").eq("id", uid).maybeSingle() : { data: null };
    if (progress && !profile?.is_admin) {
      // Brands see progress only: no AI cost, cap or internal error text
      return NextResponse.json({ id: progress.id, status: progress.status, totalCalls: progress.totalCalls, doneCalls: progress.doneCalls, error: progress.error ? "This run stopped early. Partial results are shown." : null });
    }
    return NextResponse.json(progress);
  } catch (e) {
    console.error("step failed", e); // details stay in server logs
    return NextResponse.json({ error: "Something went wrong. It has been logged; try again." }, { status: 500 });
  }
}
