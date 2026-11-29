import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { workspaceFromRequest } from "@/lib/apikeys";
import { createSimulation } from "@/lib/engine/run";
import { CAMPAIGN_TYPES, COST_CAP, costCapFor, OPTIONS_MAX, type CampaignType } from "@/lib/config";
import { META_INTERESTS } from "@/lib/personas/schema";

/**
 * Score interface (gym-ready): an external caller or a future PerfX agent submits ad options
 * and gets them scored on the audience. Submit here, then poll GET /api/v1/score/{id}.
 */
const Body = z.object({
  brand_id: z.string().uuid(),
  name: z.string().max(120).optional(),
  preset: z.enum(["quick", "deep"]).default("quick"),
  campaign_type: z.enum(Object.keys(CAMPAIGN_TYPES) as [CampaignType, ...CampaignType[]]).default("prospecting"),
  audience_mix: z.object({ cold: z.number().min(0), warm: z.number().min(0), past_buyer: z.number().min(0) }).partial().optional(),
  target: z
    .object({
      age_min: z.number().int().min(13).max(90).optional(),
      age_max: z.number().int().min(13).max(90).optional(),
      genders: z.array(z.enum(["F", "M"])).optional(),
      tiers: z.array(z.enum(["Tier 1", "Tier 2", "Tier 3", "Rural"])).optional(),
      interests: z.array(z.enum(META_INTERESTS)).optional(),
      languages: z.array(z.string().max(30)).max(6).optional(),
      income_min: z.number().min(0).optional(),
    })
    .default({}),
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

  let id: string;
  try {
    id = await createSimulation({
    brandId: brand.id,
    name: body.name ?? `API score ${new Date().toISOString()}`,
    goal: "pick_winner",
    preset: body.preset,
    context: body.context,
    costCapInr: Math.min(COST_CAP.ceiling, body.cost_cap_inr ?? costCapFor(body.options.length)),
    options: body.options,
    createdBy: null,
    source: "score_api",
    campaignType: body.campaign_type,
    target: body.target,
    mix: body.audience_mix,
    });
  } catch (e) {
    const msg = e instanceof Error && e.message.startsWith("Daily AI spend limit") ? e.message : "Could not start the run.";
    if (!(e instanceof Error && e.message.startsWith("Daily AI spend limit"))) console.error("score api failed", e);
    return NextResponse.json({ error: msg }, { status: msg.startsWith("Daily") ? 429 : 500 });
  }
  return NextResponse.json({ simulation_id: id, status: "started", poll: `/api/v1/score/${id}` }, { status: 202 });
}
