import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { workspaceFromRequest } from "@/lib/apikeys";
import { createSimulation } from "@/lib/engine/run";
import { DEFAULT_COST_CAP_INR, OPTIONS_MAX } from "@/lib/config";

/**
 * Score interface (gym-ready): an external caller or a future PerfX agent submits ad options
 * and gets them scored on the audience. Submit here, then poll GET /api/v1/score/{id}.
 */
const Body = z.object({
  brand_id: z.string().uuid(),
  name: z.string().max(120).optional(),
  preset: z.enum(["quick", "deep"]).default("quick"),
  cost_cap_inr: z.number().positive().max(5000).optional(),
  context: z
    .object({ placement: z.string().optional(), season: z.string().optional(), competitors: z.string().optional(), brand_familiarity: z.string().optional() })
    .default({}),
  options: z
    .array(
      z.object({
        label: z.string().min(1).max(200),
        description: z.string().min(1).max(2000),
        headline: z.string().max(200).optional(),
        primary_text: z.string().max(1000).optional(),
        offer: z.string().max(200).optional(),
        language: z.string().max(50).optional(),
        format: z.string().max(50).optional(),
        tags: z.record(z.string(), z.unknown()).optional(),
      }),
    )
    .min(1) // the API takes 1–30 (agents may score a single ad); the app keeps 10–30
    .max(OPTIONS_MAX),
});

export async function POST(req: Request) {
  const workspaceId = await workspaceFromRequest(req);
  if (!workspaceId) return NextResponse.json({ error: "Invalid or missing API key" }, { status: 401 });

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid body", issues: parsed.error.issues }, { status: 400 });
  const body = parsed.data;

  const db = createAdminClient();
  const { data: brand } = await db.from("brands").select("id").eq("id", body.brand_id).eq("workspace_id", workspaceId).maybeSingle();
  if (!brand) return NextResponse.json({ error: "Brand not found in this workspace" }, { status: 404 });
  const { data: consent } = await db.from("brand_consents").select("id").eq("brand_id", brand.id).is("withdrawn_at", null).limit(1);
  if (!consent?.length) return NextResponse.json({ error: "Brand has no active data consent" }, { status: 403 });

  const id = await createSimulation({
    brandId: brand.id,
    name: body.name ?? `API score ${new Date().toISOString()}`,
    goal: "pick_winner",
    preset: body.preset,
    context: body.context,
    costCapInr: body.cost_cap_inr ?? DEFAULT_COST_CAP_INR,
    options: body.options,
    createdBy: null,
    source: "score_api",
  });
  return NextResponse.json({ simulation_id: id, status: "running", poll: `/api/v1/score/${id}` }, { status: 202 });
}
