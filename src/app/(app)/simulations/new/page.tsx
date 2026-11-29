import { requireBrand } from "@/lib/context";
import { createClient } from "@/lib/supabase/server";
import { startSimulation } from "@/app/actions/simulation";
import { DemoBanner, Field, PageHeader } from "@/components/ui";
import { can } from "@/lib/permissions";
import { signedUrls } from "@/lib/thumbs";
import { SimWizard } from "@/components/sim-wizard";
import { FAMILIARITY, type Familiarity } from "@/lib/competitors";
import { brandTarget } from "@/lib/icp";
import { DEFAULT_COST_CAP_INR, GOALS, OPTIONS_MAX, OPTIONS_MIN, PRESETS } from "@/lib/config";

type SP = Promise<Record<string, string | undefined>>;

export const maxDuration = 60; // starting a run may auto-tag untagged ads first

const GOAL_DESC: Record<string, string> = {
  pick_winner: "Rank your ads and find the one to back with budget.",
  test_angle: "Which message or hook pulls the most attention.",
  test_offer: "% off vs free gift vs COD: which makes people buy.",
  get_leads: "For Meta Lead Ads (instant form): which ad gets people to share their name and phone number.",
};

export default async function NewSimulation({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const ctx = await requireBrand();
  const supabase = await createClient();
  const [{ data: sets }, { data: creatives }, { data: hypothesis }, { data: competitors }] = await Promise.all([
    supabase.from("option_sets").select("id, name, option_set_items(count)").eq("brand_id", ctx.brand.id).order("created_at", { ascending: false }),
    supabase.from("creatives").select("id, name, kind, file_path, tags_source, description, tags").eq("brand_id", ctx.brand.id).order("created_at", { ascending: false }),
    sp.hypothesis ? supabase.from("hypotheses").select("*").eq("id", sp.hypothesis).maybeSingle() : Promise.resolve({ data: null }),
    supabase.from("brand_competitors").select("id, name, familiarity").eq("brand_id", ctx.brand.id).order("created_at"),
  ]);
  const urls = await signedUrls((creatives ?? []).map((c) => c.file_path));

  const canRun = ctx.hasConsent && can(ctx, "run_simulations");
  const blockedReason = !can(ctx, "run_simulations")
    ? "Your role can view simulations but not start them."
    : !ctx.hasConsent
      ? "Give data consent on the Brand page before running simulations."
      : undefined;

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Simulations" title="New simulation" subtitle={hypothesis ? `Testing the idea: ${hypothesis.text}` : "Six quick steps. Your audience reacts in a few minutes."} />
      <DemoBanner />
      {sp.error ? (
        <p role="alert" className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900"><strong>Couldn&apos;t start.</strong> {sp.error}</p>
      ) : null}
      <SimWizard
        action={startSimulation}
        goals={Object.entries(GOALS)
          .filter(([k]) => k !== "backtest")
          .map(([key, label]) => ({ key, label, desc: GOAL_DESC[key] ?? "" }))}
        sets={(sets ?? []).map((s) => ({ id: s.id, name: s.name, count: (s.option_set_items as unknown as { count: number }[])[0]?.count ?? 0 }))}
        creatives={(creatives ?? []).map((c) => ({
          id: c.id,
          name: c.name,
          kind: c.kind,
          url: c.file_path ? urls.get(c.file_path) : undefined,
          untagged: c.tags_source === "none" && !c.description,
          competitorId: ((c.tags ?? {}) as Record<string, unknown>).competitor_id ? String((c.tags as Record<string, unknown>).competitor_id) : null,
          competitorName: ((c.tags ?? {}) as Record<string, unknown>).competitor_brand ? String((c.tags as Record<string, unknown>).competitor_brand) : null,
        }))}
        competitors={(competitors ?? []).map((x) => ({ id: x.id, name: x.name, familiarityLabel: FAMILIARITY[x.familiarity as Familiarity]?.label ?? "" }))}
        presets={Object.entries(PRESETS).map(([key, p]) => ({ key, label: p.label, agents: p.agents, description: p.description }))}
        audience={brandTarget(ctx.brand)}
        min={OPTIONS_MIN}
        max={OPTIONS_MAX}
        defaults={{
          name: hypothesis ? `Test: ${hypothesis.text}`.slice(0, 80) : "",
          goal: hypothesis ? "test_angle" : "pick_winner",
          setId: sp.set,
          hypothesisId: hypothesis?.id,
        }}
        canRun={canRun}
        blockedReason={blockedReason}
        teamOnly={
          false ? (
            <div className="max-w-xs">
              <Field label="Team only · AI cost cap for this run (₹)" hint="The run stops and reports what it has if this is reached.">
                <input name="cost_cap_inr" type="number" min={10} defaultValue={DEFAULT_COST_CAP_INR} className="input" />
              </Field>
            </div>
          ) : null
        }
      />
    </div>
  );
}
