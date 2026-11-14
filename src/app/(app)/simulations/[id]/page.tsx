import { notFound } from "next/navigation";
import { requireBrand } from "@/lib/context";
import { createClient } from "@/lib/supabase/server";
import { signedUrls } from "@/lib/thumbs";
import { Thumb } from "@/components/thumb";
import { RunProgress } from "@/components/run-progress";
import { cancelSimulation, saveApproval, setBlindPick, skipBlindPick } from "@/app/actions/simulation";
import { Badge, Button, Card, DemoBanner, LinkButton, PageHeader, date, inr, pct } from "@/components/ui";
import { GOALS, type GoalKey } from "@/lib/config";
import { can } from "@/lib/permissions";

type Seg = Record<string, { n: number; click_rate: number }>;

export default async function SimulationDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireBrand();
  const supabase = await createClient();
  const { data: sim } = await supabase.from("simulations").select("*").eq("id", id).eq("brand_id", ctx.brand.id).maybeSingle();
  if (!sim) notFound();

  const [{ data: options }, { data: results }, { data: approvals }] = await Promise.all([
    supabase.from("simulation_options").select("*, creatives(file_path, kind, name)").eq("simulation_id", id).order("position"),
    supabase.from("sim_results").select("*").eq("simulation_id", id).order("rank"),
    supabase.from("approvals").select("*").eq("simulation_id", id).order("version", { ascending: false }),
  ]);
  const urls = await signedUrls((options ?? []).map((o) => (o.creatives as { file_path: string | null } | null)?.file_path));
  const optionById = new Map((options ?? []).map((o) => [o.id, o]));
  const thumbOf = (optionId: string) => {
    const c = optionById.get(optionId)?.creatives as { file_path: string | null; kind: string; name: string } | null;
    return { url: c?.file_path ? urls.get(c.file_path) : undefined, kind: c?.kind ?? "image", name: c?.name ?? "" };
  };

  const isRunning = sim.status === "running" || sim.status === "aggregating";
  const finished = ["done", "capped"].includes(sim.status);
  const showResults = finished && Boolean(sim.blind_pick_at);
  const latestApproval = approvals?.[0];
  const approvedIds = new Set<string>(latestApproval?.approved_option_ids ?? (results ?? []).slice(0, 3).map((r) => r.option_id));
  const brandPickRank = results?.find((r) => r.option_id === sim.blind_pick_option_id)?.rank;

  return (
    <div className="space-y-6">
      <PageHeader
        title={sim.name}
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            {GOALS[sim.goal as GoalKey]} · {options?.length} options · <span className="capitalize">{sim.preset}</span> ({sim.agents_per_run} personas × {sim.repeat_runs} run) · {inr(sim.cost_inr, 2)} · {date(sim.created_at)}
            <Badge tone={sim.status === "done" ? "green" : sim.status === "capped" ? "amber" : sim.status === "failed" ? "red" : "indigo"}>{sim.status}</Badge>
          </span>
        }
        actions={
          finished ? (
            <>
              <LinkButton href={`/creative/studio?from=${sim.id}`} variant="secondary">Brief from winner</LinkButton>
              <LinkButton href={`/deploy?sim=${sim.id}`} variant="secondary">Plan micro-test</LinkButton>
            </>
          ) : isRunning && can(ctx, "run_simulations") ? (
            <form action={cancelSimulation}><input type="hidden" name="simulation_id" value={sim.id} /><Button variant="danger">Cancel</Button></form>
          ) : null
        }
      />
      {sim.is_demo ? <DemoBanner /> : null}
      {sim.error ? <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">{sim.error}</p> : null}

      {isRunning ? (
        <RunProgress
          simulationId={sim.id}
          initial={{ status: sim.status, totalCalls: sim.total_calls, doneCalls: sim.done_calls, costInr: Number(sim.cost_inr), costCapInr: Number(sim.cost_cap_inr), error: sim.error }}
        />
      ) : null}

      {!sim.blind_pick_at && (isRunning || finished) ? (
        <Card title="Your pick first (optional)">
          <p className="mb-3 text-sm text-stone-600">Before seeing the ranking, which option would you have run? It lets you compare your instinct with the simulation. You can skip.</p>
          <form action={setBlindPick} className="space-y-3">
            <input type="hidden" name="simulation_id" value={sim.id} />
            <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
              {(options ?? []).map((o) => {
                const t = thumbOf(o.id);
                return (
                  <label key={o.id} className="cursor-pointer rounded-md border border-stone-200 p-2 text-xs has-[:checked]:border-indigo-500 has-[:checked]:bg-indigo-50">
                    <input type="radio" name="option_id" value={o.id} className="mb-1" required />
                    <Thumb url={t.url} kind={t.kind} name={t.name} />
                    <div className="mt-1 line-clamp-2">{o.label}</div>
                  </label>
                );
              })}
            </div>
            <div className="flex gap-2">
              <Button>Lock my pick</Button>
              <Button variant="ghost" formAction={skipBlindPick}>Skip</Button>
            </div>
          </form>
        </Card>
      ) : null}

      {finished && !sim.blind_pick_at ? <p className="text-sm text-stone-500">Results are ready. Make or skip your pick to see them.</p> : null}

      {showResults && results?.length ? (
        <>
          <Card title="Top picks">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {results.slice(0, 3).map((r) => {
                const t = thumbOf(r.option_id);
                return (
                  <div key={r.id} className="rounded-lg border border-stone-200 p-3">
                    <div className="mb-2 flex items-center justify-between text-sm">
                      <span className="font-semibold">#{r.rank}</span>
                      {r.option_id === sim.blind_pick_option_id ? <Badge tone="indigo">your pick</Badge> : null}
                    </div>
                    <Thumb url={t.url} kind={t.kind} name={t.name} />
                    <div className="mt-2 text-sm font-medium">{optionById.get(r.option_id)?.label}</div>
                    <div className="mt-1 text-sm">Simulated click rate <strong>{pct(r.click_rate)}</strong> <span className="text-stone-500">({pct(r.click_low)}–{pct(r.click_high)})</span></div>
                  </div>
                );
              })}
            </div>
            {sim.blind_pick_option_id ? (
              <p className="mt-4 text-sm text-stone-600">Your pick ranked <strong>#{brandPickRank ?? "–"}</strong> of {results.length} in this simulation.</p>
            ) : null}
          </Card>

          <Card title="Full ranking">
            <p className="mb-3 text-xs text-stone-500">
              Rates are the share of simulated personas who did each step. Click range = 90% range across personas. Score weights: stop 10%, watch 15%, click 35%, cart 20%, buy 20%.
              These are simulation outputs, not calibrated CTR predictions.
            </p>
            <table className="table">
              <thead>
                <tr><th>#</th><th></th><th>Option</th><th>Stop</th><th>Watch</th><th>Click (range)</th><th>Cart</th><th>Buy</th><th>Score</th></tr>
              </thead>
              <tbody>
                {results.map((r) => {
                  const t = thumbOf(r.option_id);
                  const segs = r.segments as { tier: Seg; gender: Seg; price_sensitivity: Seg };
                  const reasons = r.top_reasons as { kind: string; text: string }[];
                  return (
                    <tr key={r.id}>
                      <td className="font-semibold">{r.rank}</td>
                      <td><Thumb url={t.url} kind={t.kind} name={t.name} size="sm" /></td>
                      <td className="max-w-72">
                        <div className="font-medium">{optionById.get(r.option_id)?.label} {r.option_id === sim.blind_pick_option_id ? <Badge tone="indigo">your pick</Badge> : null}</div>
                        <details className="mt-1 text-xs text-stone-600">
                          <summary className="cursor-pointer text-indigo-700">Why + segments</summary>
                          <ul className="mt-2 space-y-1">
                            {reasons.map((x, i) => <li key={i}><Badge tone={x.kind === "for" ? "green" : "red"}>{x.kind === "for" ? "clicked" : "skipped"}</Badge> “{x.text}”</li>)}
                          </ul>
                          <div className="mt-2 grid grid-cols-3 gap-2">
                            {(["tier", "gender", "price_sensitivity"] as const).map((k) => (
                              <div key={k}>
                                <div className="font-medium capitalize">{k.replace("_", " ")}</div>
                                {Object.entries(segs?.[k] ?? {}).map(([seg, v]) => <div key={seg}>{seg}: {pct(v.click_rate, 0)} <span className="text-stone-400">(n={v.n})</span></div>)}
                              </div>
                            ))}
                          </div>
                        </details>
                      </td>
                      <td>{pct(r.stop_rate, 0)}</td>
                      <td>{pct(r.watch_rate, 0)}</td>
                      <td>{pct(r.click_rate)} <span className="text-xs text-stone-400">{pct(r.click_low, 0)}–{pct(r.click_high, 0)}</span></td>
                      <td>{pct(r.cart_rate)}</td>
                      <td>{pct(r.buy_rate)}</td>
                      <td className="tabular-nums">{Number(r.score).toFixed(3)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Card>

          <Card title="Approve options to take forward">
            {can(ctx, "approve") ? (
            <form action={saveApproval} className="space-y-3">
              <input type="hidden" name="simulation_id" value={sim.id} />
              <div className="grid gap-1 text-sm md:grid-cols-2">
                {results.map((r) => (
                  <label key={r.id} className="flex items-center gap-2">
                    <input type="checkbox" name="option_id" value={r.option_id} defaultChecked={approvedIds.has(r.option_id)} />
                    #{r.rank} {optionById.get(r.option_id)?.label}
                  </label>
                ))}
              </div>
              <input name="note" className="input" placeholder="Note (why these, what to change)" />
              <Button>{latestApproval ? "Save new version" : "Approve"}</Button>
            </form>
            ) : <p className="text-sm text-stone-500">Your role can view approvals but not change them.</p>}
            {approvals?.length ? (
              <div className="mt-4">
                <div className="label">Approval history (every change is kept)</div>
                <ul className="space-y-1 text-sm text-stone-600">
                  {approvals.map((a) => (
                    <li key={a.id}>v{a.version} · {date(a.changed_at)} · {a.approved_option_ids.length} options{a.note ? ` · “${a.note}”` : ""}</li>
                  ))}
                </ul>
              </div>
            ) : null}
          </Card>
        </>
      ) : null}

      <details className="text-xs text-stone-500">
        <summary className="cursor-pointer">Run details (versions)</summary>
        <div className="mt-2 grid grid-cols-2 gap-1 md:grid-cols-3">
          <div>Engine: {sim.engine_version}</div><div>Prompt: {sim.prompt_version}</div><div>Persona set: {sim.persona_set_version}</div>
          <div>Model: {sim.model}</div><div>Calls: {sim.done_calls}/{sim.total_calls}</div><div>Cost cap: {inr(sim.cost_cap_inr)}</div>
        </div>
      </details>
    </div>
  );
}
