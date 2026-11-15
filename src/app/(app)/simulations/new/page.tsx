import { requireBrand } from "@/lib/context";
import { createClient } from "@/lib/supabase/server";
import { startSimulation } from "@/app/actions/simulation";
import { Button, Card, DemoBanner, Field, PageHeader } from "@/components/ui";
import { can } from "@/lib/permissions";
import { AudienceFields } from "@/components/audience-fields";
import { DEFAULT_COST_CAP_INR, GOALS, OPTIONS_MAX, OPTIONS_MIN, PRESETS } from "@/lib/config";

type SP = Promise<Record<string, string | undefined>>;

export default async function NewSimulation({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const ctx = await requireBrand();
  const supabase = await createClient();
  const [{ data: sets }, { data: creatives }, { data: hypothesis }] = await Promise.all([
    supabase.from("option_sets").select("id, name, option_set_items(count)").eq("brand_id", ctx.brand.id).order("created_at", { ascending: false }),
    supabase.from("creatives").select("id, name, kind, tags_source, description").eq("brand_id", ctx.brand.id).order("created_at", { ascending: false }),
    sp.hypothesis ? supabase.from("hypotheses").select("*").eq("id", sp.hypothesis).maybeSingle() : Promise.resolve({ data: null }),
  ]);

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader title="New simulation" subtitle={`Pick ${OPTIONS_MIN} to ${OPTIONS_MAX} options. Mix option sets and single creatives.`} />
      <DemoBanner>Results come from a test audience that is not yet calibrated to real ad results. Use them to explore, not to decide spend.</DemoBanner>
      {!can(ctx, "run_simulations") ? <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">Your role can view simulations but not start them.</p> : null}
      {!ctx.hasConsent ? <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">Give data consent on the Brand page before running simulations.</p> : null}
      <form action={startSimulation} className="space-y-6">
        {hypothesis ? <input type="hidden" name="hypothesis_id" value={hypothesis.id} /> : null}
        <Card title="1. Goal">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Name">
              <input name="name" className="input" defaultValue={hypothesis ? `Test: ${hypothesis.text}`.slice(0, 80) : ""} placeholder="e.g. Diwali creative test" />
            </Field>
            <Field label="Goal">
              <select name="goal" className="input" defaultValue={hypothesis ? "test_angle" : "pick_winner"}>
                {Object.entries(GOALS).filter(([k]) => k !== "backtest").map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </Field>
          </div>
          {hypothesis ? <p className="mt-2 text-sm text-stone-600">Hypothesis: {hypothesis.text}</p> : null}
        </Card>

        <Card title="2. Options">
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <span className="label">Option sets</span>
              <div className="max-h-64 space-y-1 overflow-y-auto rounded border border-stone-200 p-2 text-sm">
                {(sets ?? []).length ? (sets ?? []).map((s) => (
                  <label key={s.id} className="flex items-center gap-2">
                    <input type="checkbox" name="set_id" value={s.id} defaultChecked={sp.set === s.id} />
                    {s.name} <span className="text-stone-400">({(s.option_set_items as unknown as { count: number }[])[0]?.count ?? 0})</span>
                  </label>
                )) : <p className="text-stone-400">No sets yet</p>}
              </div>
            </div>
            <div>
              <span className="label">Single creatives</span>
              <div className="max-h-64 space-y-1 overflow-y-auto rounded border border-stone-200 p-2 text-sm">
                {(creatives ?? []).length ? (creatives ?? []).map((c) => (
                  <label key={c.id} className="flex items-center gap-2">
                    <input type="checkbox" name="creative_id" value={c.id} />
                    {c.name}
                    {c.tags_source === "none" && !c.description ? <span className="text-xs text-amber-700">(untagged)</span> : null}
                  </label>
                )) : <p className="text-stone-400">No creatives yet</p>}
              </div>
            </div>
          </div>
        </Card>

        <Card title="3. Campaign and audience">
          <AudienceFields />
        </Card>

        <Card title="4. Context">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Placement">
              <select name="placement" className="input">
                <option>Instagram Reels</option>
                <option>Instagram Feed</option>
                <option>Instagram Stories</option>
                <option>Facebook Feed</option>
              </select>
            </Field>
            <Field label="Season">
              <select name="season" className="input">
                <option value="normal week">Normal week</option>
                <option value="festive season (Diwali / Navratri)">Festive (Diwali / Navratri)</option>
                <option value="big sale event (e.g. Big Billion Days)">Big sale event</option>
                <option value="wedding season">Wedding season</option>
                <option value="end of month, salary just credited">Salary week</option>
              </select>
            </Field>
            <Field label="Brand familiarity">
              <select name="brand_familiarity" className="input" defaultValue="">
                <option value="">From brand profile</option>
                <option value="new / little-known brand">New / little-known</option>
                <option value="known brand">Known</option>
              </select>
            </Field>
            <Field label="Competing ads in the feed (optional)"><input name="competitors" className="input" placeholder="e.g. Mamaearth, Minimalist" /></Field>
          </div>
        </Card>

        <Card title="5. Run settings">
          <div className="grid gap-3 md:grid-cols-2">
            {Object.entries(PRESETS).map(([k, p]) => (
              <label key={k} className="flex cursor-pointer gap-3 rounded-md border border-stone-200 p-3 has-[:checked]:border-indigo-500 has-[:checked]:bg-indigo-50">
                <input type="radio" name="preset" value={k} defaultChecked={k === "quick"} />
                <span><span className="font-medium">{p.label}</span><span className="block text-sm text-stone-500">{p.description}</span></span>
              </label>
            ))}
          </div>
          {ctx.isAdmin ? (
            <div className="mt-3 max-w-xs">
              <Field label="Team only · AI cost cap for this run (₹)" hint="The run stops and reports what it has if this is reached.">
                <input name="cost_cap_inr" type="number" min={10} defaultValue={DEFAULT_COST_CAP_INR} className="input" />
              </Field>
            </div>
          ) : null}
        </Card>

        <Button disabled={!ctx.hasConsent || !can(ctx, "run_simulations")}>Run simulation</Button>
      </form>
    </div>
  );
}
