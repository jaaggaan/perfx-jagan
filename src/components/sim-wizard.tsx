"use client";
import { useState, type ReactNode } from "react";
import { AudienceFields } from "@/components/audience-fields";
import { Thumb } from "@/components/thumb";
import type { Target } from "@/lib/engine/audience";
import { PendingButton } from "@/components/button";
import { estimateCost, PRESETS, type PresetKey } from "@/lib/config";

type Goal = { key: string; label: string; desc: string };
type SetRow = { id: string; name: string; count: number };
type CreativeRow = { id: string; name: string; kind: string; url?: string; untagged: boolean; competitorId?: string | null; competitorName?: string | null };
type CompetitorOpt = { id: string; name: string; familiarityLabel: string };
type Preset = { key: string; label: string; agents: number; description: string };

const STEPS = ["Goal", "Ads", "Audience", "Context", "Run size", "Review"];

/** One wizard step. Defined outside the wizard so its inputs keep their state between renders. */
function Section({ show, title, sub, children }: { show: boolean; title: string; sub: string; children: ReactNode }) {
  return (
    <div className={show ? "flex flex-col gap-5" : "hidden"}>
      <div>
        <h2 className="text-2xl font-semibold tracking-[-0.02em]">{title}</h2>
        <p className="mt-1.5 text-sm text-muted">{sub}</p>
      </div>
      {children}
    </div>
  );
}

/**
 * The 6-step "new simulation" flow. All steps live in one form (hidden steps still submit),
 * so the server action receives exactly the same fields as before.
 */
export function SimWizard({
  action,
  goals,
  sets,
  creatives,
  presets,
  min,
  max,
  defaults,
  canRun,
  blockedReason,
  teamOnly,
  audience,
  competitors = [],
}: {
  action: (formData: FormData) => void | Promise<void>;
  goals: Goal[];
  sets: SetRow[];
  creatives: CreativeRow[];
  presets: Preset[];
  min: number;
  max: number;
  defaults: { name: string; goal: string; setId?: string; hypothesisId?: string };
  canRun: boolean;
  blockedReason?: string;
  teamOnly?: ReactNode;
  audience?: Target;
  competitors?: CompetitorOpt[];
}) {
  const [step, setStep] = useState(0);
  const [goal, setGoal] = useState(defaults.goal);
  const [name, setName] = useState(defaults.name);
  const [setIds, setSetIds] = useState<string[]>(defaults.setId ? [defaults.setId] : []);
  const [creativeIds, setCreativeIds] = useState<string[]>([]);
  // Ads uploaded as a competitor's ad come in already marked
  const [competitorIds, setCompetitorIds] = useState<string[]>(creatives.filter((c) => c.competitorId).map((c) => c.id));
  const [compFor, setCompFor] = useState<Record<string, string>>(Object.fromEntries(creatives.filter((c) => c.competitorId).map((c) => [c.id, c.competitorId!])));
  const [competitorBrand, setCompetitorBrand] = useState("");
  const [fair, setFair] = useState(true);
  const [preset, setPreset] = useState(presets[0]?.key ?? "quick");

  const count = setIds.reduce((n, id) => n + (sets.find((s) => s.id === id)?.count ?? 0), 0) + creativeIds.length;
  const toggle = (list: string[], id: string, set: (v: string[]) => void) => set(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  const p = presets.find((x) => x.key === preset);
  const g = goals.find((x) => x.key === goal);
  const countOk = count >= min && count <= max;
  // B12: expected AI cost before the run. Ads from option sets are assumed to have images (the higher estimate).
  const hasMedia = setIds.length > 0 || creativeIds.some((id) => creatives.find((c) => c.id === id)?.url);
  const est = count > 0 && preset in PRESETS ? estimateCost(count, preset as PresetKey, { b2b: audience?.customer_type === "b2b", media: hasMedia }) : null;
  const rupees = (x: number) => `₹${Math.max(1, Math.round(x)).toLocaleString("en-IN")}`;

  return (
    <form action={action} className="flex flex-wrap items-start gap-6">
      {defaults.hypothesisId ? <input type="hidden" name="hypothesis_id" value={defaults.hypothesisId} /> : null}
      <input type="hidden" name="goal" value={goal} />
      <input type="hidden" name="preset" value={preset} />
      {setIds.map((id) => <input key={id} type="hidden" name="set_id" value={id} />)}
      {creativeIds.map((id) => <input key={id} type="hidden" name="creative_id" value={id} />)}
      {competitorIds.filter((id) => creativeIds.includes(id)).map((id) => <input key={`c-${id}`} type="hidden" name="competitor_id" value={id} />)}
      {competitorIds.filter((id) => creativeIds.includes(id) && compFor[id]).map((id) => <input key={`cf-${id}`} type="hidden" name={`competitor_for_${id}`} value={compFor[id]} />)}
      <input type="hidden" name="competitor_brand" value={competitorBrand} />
      {competitorIds.some((id) => creativeIds.includes(id)) && fair ? <input type="hidden" name="benchmark_fair" value="1" /> : null}

      <nav aria-label="Steps" className="glass flex w-full flex-col gap-1 rounded-2xl p-2 lg:w-[220px]">
        {STEPS.map((s, i) => (
          <button
            key={s}
            type="button"
            onClick={() => setStep(i)}
            aria-current={i === step ? "step" : undefined}
            className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium transition ${i === step ? "bg-indigo-50 text-fg" : "text-muted hover:bg-stone-100"}`}
          >
            <span
              className={`grid h-6 w-6 place-items-center rounded-full font-mono text-xs ${
                i === step ? "bg-indigo-600 text-ink" : i < step ? "bg-indigo-100 text-indigo-700" : "border border-line-strong"
              }`}
            >
              {i < step ? "✓" : i + 1}
            </span>
            {s}
          </button>
        ))}
      </nav>

      <section className="glass flex min-h-[560px] min-w-0 flex-[999_1_520px] flex-col gap-6 rounded-2xl p-7">
        <Section show={step === 0} title="What do you want to find out?" sub="This changes how we score: an offer test leans on buying, an angle test leans on attention.">
          <label className="block max-w-md">
            <span className="label">Name this test</span>
            <input name="name" className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Diwali creative test" />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            {goals.map((x) => (
              <button
                key={x.key}
                type="button"
                onClick={() => setGoal(x.key)}
                aria-pressed={goal === x.key}
                className={`flex flex-col gap-2 rounded-2xl border p-4 text-left transition ${goal === x.key ? "border-indigo-500 bg-indigo-50" : "border-line hover:border-line-strong"}`}
              >
                <span className="flex items-center gap-2 text-[15px] font-semibold">
                  {x.label}
                  {x.key === "get_leads" ? <span className="rounded-full bg-lime/20 px-2 py-0.5 text-[11px] font-semibold text-lime-ink">New</span> : null}
                </span>
                <span className="text-[13px] leading-relaxed text-muted">{x.desc}</span>
              </button>
            ))}
          </div>
        </Section>

        <Section show={step === 1} title="Which ads should compete?" sub={`Pick ${min}–${max} ads: whole sets, single ads, or both.`}>
          {sets.length ? (
            <div>
              <div className="eyebrow mb-2">Ad sets</div>
              <div className="flex flex-wrap gap-2">
                {sets.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    aria-pressed={setIds.includes(s.id)}
                    onClick={() => toggle(setIds, s.id, setSetIds)}
                    className={`h-9 rounded-full border px-3.5 text-[13px] font-medium transition ${setIds.includes(s.id) ? "border-indigo-500 bg-indigo-50 text-indigo-700" : "border-line text-muted hover:border-line-strong"}`}
                  >
                    {s.name} <span className="font-mono text-faint">· {s.count}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}
          <div>
            <div className="eyebrow mb-2">Single ads</div>
            {creatives.length ? (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-5">
                {creatives.map((c) => {
                  const on = creativeIds.includes(c.id);
                  const comp = competitorIds.includes(c.id);
                  return (
                    <div key={c.id} className="flex flex-col gap-1.5">
                    <button
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggle(creativeIds, c.id, setCreativeIds)}
                      className={`relative flex flex-col gap-2 rounded-2xl border p-2 text-left transition ${on ? "border-indigo-500 bg-indigo-50" : "border-line hover:border-line-strong"}`}
                    >
                      <Thumb url={c.url} kind={c.kind} name={c.name} />
                      <span className="line-clamp-2 text-xs font-medium">{c.name}</span>
                      {c.untagged ? <span className="text-[11px] text-amber-700">Not tagged yet</span> : null}
                      {on ? <span className="absolute right-3 top-3 grid h-5 w-5 place-items-center rounded-full bg-indigo-600 text-[11px] text-ink">✓</span> : null}
                      {on && comp ? <span className="absolute left-3 top-3 rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-semibold text-[#fff]">Competitor</span> : null}
                    </button>
                    {on && c.competitorId ? (
                      <span className="px-1 text-[11px] text-amber-700">{c.competitorName}&apos;s ad</span>
                    ) : on ? (
                      <label className="flex cursor-pointer items-center gap-1.5 px-1 text-[11px] text-muted">
                        <input type="checkbox" checked={comp} onChange={() => toggle(competitorIds, c.id, setCompetitorIds)} />
                        Competitor&apos;s ad
                      </label>
                    ) : null}
                    {on && comp && !c.competitorId && competitors.length ? (
                      <select value={compFor[c.id] ?? ""} onChange={(e) => setCompFor({ ...compFor, [c.id]: e.target.value })} className="input h-8 text-[11px]" aria-label={`Which competitor made ${c.name}`}>
                        <option value="">Which competitor?</option>
                        {competitors.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                      </select>
                    ) : null}
                    </div>
                  );
                })}
                {competitorIds.some((id) => creativeIds.includes(id)) ? (
                  <div className="col-span-full space-y-2 rounded-xl border border-amber-400/40 bg-amber-400/5 px-3 py-2.5 text-xs">
                    <div className="font-medium">Competitor benchmark</div>
                    {competitorIds.some((id) => creativeIds.includes(id) && !compFor[id]) ? (
                      <label className="flex flex-wrap items-center gap-2">
                        <span>Brand for unlisted competitor ads</span>
                        <input value={competitorBrand} onChange={(e) => setCompetitorBrand(e.target.value)} placeholder="e.g. Mamaearth" className="input h-8 w-56 text-xs" />
                        {!competitors.length ? <a href="/brand?tab=competitors" className="underline">Save competitors on the Brand page</a> : null}
                      </label>
                    ) : null}
                    <label className="flex cursor-pointer items-start gap-2">
                      <input type="checkbox" checked={fair} onChange={(e) => setFair(e.target.checked)} className="mt-0.5" />
                      <span>
                        <strong>Fair comparison</strong> (recommended): everyone is new to both brands, so your ads don&apos;t get a head start from people who
                        already know you. Untick to keep your warm and past-buyer viewers.
                      </span>
                    </label>
                    <p className="text-faint">Each competitor ad is shown as that brand&apos;s ad. The report adds &ldquo;You vs them&rdquo;.</p>
                  </div>
                ) : null}
              </div>
            ) : (
              <p className="text-sm text-faint">No ads yet. Upload them in Ad Creative first.</p>
            )}
          </div>
          <p className={`text-sm ${countOk ? "text-muted" : "text-amber-700"}`}>
            <span className="font-mono">{count}</span> selected{countOk ? "" : ` · pick between ${min} and ${max}`}
          </p>
        </Section>

        <Section show={step === 2} title="Who should see them?" sub="Set it up like a Meta ad set. We draw matching people from the simulated Indian population.">
          <AudienceFields defaults={audience} />
        </Section>

        <Section show={step === 3} title="Where and when will it run?" sub="Context changes behaviour: a Diwali feed is not a normal week.">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="label">Placement</span>
              <select name="placement" className="input" defaultValue="All placements">
                <option value="All placements">All placements (recommended)</option>
                <option>Instagram Reels</option>
                <option>Instagram Feed</option>
                <option>Instagram Stories</option>
                <option>Facebook Feed</option>
              </select>
            </label>
            <label className="block">
              <span className="label">Season</span>
              <select name="season" className="input">
                <option value="normal week">Normal week</option>
                <option value="festive season (Diwali / Navratri)">Festive (Diwali / Navratri)</option>
                <option value="big sale event (e.g. Big Billion Days)">Big sale event</option>
                <option value="wedding season">Wedding season</option>
                <option value="end of month, salary just credited">Salary week</option>
              </select>
            </label>
            <label className="block">
              <span className="label">Brand familiarity</span>
              <select name="brand_familiarity" className="input" defaultValue="">
                <option value="">From brand profile</option>
                <option value="new / little-known brand">New / little-known</option>
                <option value="known brand">Known</option>
              </select>
            </label>
            <label className="block">
              <span className="label">Competing ads in the feed (optional)</span>
              <input name="competitors" className="input" placeholder="e.g. Mamaearth, Minimalist" />
            </label>
          </div>
        </Section>

        <Section show={step === 4} title="How sure do you need to be?" sub="More people means tighter ranges and higher confidence.">
          <div className="grid gap-3 sm:grid-cols-3">
            {presets.map((x) => (
              <button
                key={x.key}
                type="button"
                aria-pressed={preset === x.key}
                onClick={() => setPreset(x.key)}
                className={`flex flex-col gap-2 rounded-2xl border p-5 text-left transition ${preset === x.key ? "border-indigo-500 bg-indigo-50" : "border-line hover:border-line-strong"}`}
              >
                <span className="text-[15px] font-semibold">{x.label}</span>
                <span className="text-[13px] text-muted">{x.description}</span>
              </button>
            ))}
          </div>
          {teamOnly}
        </Section>

        <Section show={step === 5} title="Ready to run" sub="You'll make a blind pick on the next screen before you see the audience's ranking.">
          <dl className="grid gap-4 sm:grid-cols-2">
            {[
              ["Test", name || "Untitled test"],
              ["Goal", g?.label ?? ""],
              ["Ads", `${count} selected`],
              ["Depth", p?.label ?? ""],
            ].map(([k, v]) => (
              <div key={k} className="rounded-xl border border-line p-4">
                <dt className="eyebrow">{k}</dt>
                <dd className="mt-1.5 text-[15px] font-medium">{v}</dd>
              </div>
            ))}
          </dl>
          {blockedReason ? <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{blockedReason}</p> : null}
          {!countOk ? (
            <p className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
              Pick between {min} and {max} ads to run (you have {count}).{" "}
              <button type="button" onClick={() => setStep(1)} className="font-semibold underline">Go to Ads</button>
            </p>
          ) : null}
        </Section>

        <div className="mt-auto flex items-center gap-3 border-t border-line pt-5">
          <button type="button" onClick={() => setStep(Math.max(0, step - 1))} disabled={step === 0} className="h-10 rounded-xl border border-line-strong px-4 text-sm disabled:opacity-40">
            Back
          </button>
          {step < STEPS.length - 1 ? (
            <button type="button" onClick={() => setStep(step + 1)} className="btn-primary ml-auto h-10 rounded-xl px-5 text-sm font-semibold">
              Continue
            </button>
          ) : (
            <PendingButton disabled={!canRun || !countOk} className="btn-go ml-auto h-10 rounded-xl px-5 text-sm font-semibold disabled:opacity-50">
              Run simulation
            </PendingButton>
          )}
        </div>
      </section>

      <aside className="glass flex w-full flex-col gap-4 rounded-2xl p-5 xl:w-[260px]">
        <span className="eyebrow">Summary</span>
        <dl className="flex flex-col gap-2.5 text-[13px]">
          <div className="flex"><dt className="text-faint">Goal</dt><dd className="ml-auto text-right">{g?.label}</dd></div>
          <div className="flex"><dt className="text-faint">Ads</dt><dd className="ml-auto font-mono">{count}</dd></div>
          <div className="flex"><dt className="text-faint">Depth</dt><dd className="ml-auto">{p?.label}</dd></div>
        </dl>
        <div className="h-px bg-line" />
        <div>
          <div className="eyebrow">Time</div>
          <div className="mt-1 text-[15px]">{preset === "deep" ? "About 10–15 minutes" : "About 5–8 minutes"}</div>
          <p className="mt-1 text-xs text-faint">Runs in the background. Come back any time.</p>
        </div>
        {est ? (
          <div>
            <div className="eyebrow">Expected AI cost</div>
            <div className="mt-1 text-[15px]">{Math.round(est.low) === Math.round(est.high) ? `≈ ${rupees(est.low)}` : `${rupees(est.low)}–${rupees(est.high)}`}</div>
            <p className="mt-1 text-xs text-faint">Stops at {rupees(est.cap)} ({count} ads × ₹40, min ₹500, max ₹2,000) and reports what it has. Estimate 🔴</p>
          </div>
        ) : null}
      </aside>
    </form>
  );
}
