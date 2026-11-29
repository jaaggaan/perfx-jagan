import Link from "next/link";
import { notFound } from "next/navigation";
import { requireBrand } from "@/lib/context";
import { createClient } from "@/lib/supabase/server";
import { signedUrls } from "@/lib/thumbs";
import { Thumb } from "@/components/thumb";
import { RunProgress } from "@/components/run-progress";
import { askAudienceAction, cancelSimulation, rerunSimulation, createShareLink, revokeShareLink, saveApproval, setBlindPick, skipBlindPick, renameSimulation, pauseSimulation, resumeSimulation, stopAndScoreSimulation } from "@/app/actions/simulation";
import { BenchmarkView } from "@/components/benchmark-view";
import { AudienceSummary, DetailTable, PickComparison, QuestionList, RankedGrid, ScoringNote, StageWinners, type QuestionRow, type ResultRow } from "@/components/results-view";
import { CopyLink, PrintButton } from "@/components/share-tools";
import { SimReport } from "@/components/sim-report";
import { MAX_QUESTIONS_PER_SIM } from "@/lib/config";
import { hasSignal, MIN_STOPS, stopsOf } from "@/lib/signal";
import { Badge, Button, Card, DemoBanner, LinkButton, PageHeader, ReportButton, date, inr } from "@/components/ui";
import { GOALS, type GoalKey } from "@/lib/config";
import { can } from "@/lib/permissions";

export const maxDuration = 60; // "Ask the audience" runs several AI calls

export default async function SimulationDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireBrand();
  const supabase = await createClient();
  const { data: sim } = await supabase.from("simulations").select("*").eq("id", id).eq("brand_id", ctx.brand.id).maybeSingle();
  if (!sim) notFound();

  const [{ data: options }, { data: resultsRaw }, { data: approvals }, { data: questionsRaw }] = await Promise.all([
    supabase.from("simulation_options").select("*, creatives(file_path, kind, name)").eq("simulation_id", id).order("position"),
    supabase.from("sim_results").select("*").eq("simulation_id", id).order("rank"),
    supabase.from("approvals").select("*").eq("simulation_id", id).order("version", { ascending: false }),
    supabase.from("sim_questions").select("*").eq("simulation_id", id).order("created_at", { ascending: false }),
  ]);
  const results = (resultsRaw ?? []) as unknown as ResultRow[];
  const questions = (questionsRaw ?? []) as unknown as QuestionRow[];
  const urls = await signedUrls((options ?? []).map((o) => (o.creatives as { file_path: string | null } | null)?.file_path));
  const optionById = new Map((options ?? []).map((o) => [o.id, o]));
  const thumbOf = (optionId: string) => {
    const c = optionById.get(optionId)?.creatives as { file_path: string | null; kind: string; name: string } | null;
    return { url: c?.file_path ? urls.get(c.file_path) : undefined, kind: c?.kind ?? "image", name: c?.name ?? "" };
  };

  const isRunning = ["preparing", "running", "aggregating", "diagnosing"].includes(sim.status);
  const isPaused = sim.status === "paused";
  const labelOf = (optionId: string) => {
    const o = optionById.get(optionId);
    const t = (o?.tags ?? {}) as Record<string, unknown>;
    return t.competitor === true ? `${o?.label ?? "Option"} · ${String(t.competitor_brand || "competitor")}'s ad` : o?.label ?? "Option";
  };
  const finished = ["done", "capped"].includes(sim.status);
  const showResults = finished && Boolean(sim.blind_pick_at);
  const latestApproval = approvals?.[0];
  const approvedIds = new Set<string>(latestApproval?.approved_option_ids ?? results.slice(0, 3).map((r) => r.option_id));

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={<Link href="/simulations" className="hover:text-fg">← Simulations</Link>}
        title={sim.name}
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            {GOALS[sim.goal as GoalKey]} · {options?.length} options · <span className="capitalize">{sim.preset}</span>· {sim.agents_per_run} people · {date(sim.created_at)}
            <Badge tone={sim.status === "done" ? "green" : sim.status === "capped" ? "amber" : sim.status === "failed" ? "red" : "indigo"}>{sim.status}</Badge>
            {can(ctx, "run_simulations") ? (
              <details className="group basis-full">
                <summary className="inline cursor-pointer list-none text-sm text-indigo-700 underline group-open:no-underline">Rename</summary>
                <form action={renameSimulation} className="mt-3 flex w-full max-w-xl flex-wrap items-center gap-2">
                  <input type="hidden" name="simulation_id" value={sim.id} />
                  <input name="name" defaultValue={sim.name} maxLength={120} className="input h-10 min-w-[16rem] flex-1 text-[15px]" aria-label="Simulation name" />
                  <Button>Save name</Button>
                </form>
              </details>
            ) : null}
          </span>
        }
        actions={
          finished ? (
            <>
              <LinkButton href={`/creative/studio?from=${sim.id}`} variant="secondary">Brief from winner</LinkButton>
              <LinkButton href={`/deploy?sim=${sim.id}`} variant="secondary">Plan micro-test</LinkButton>
              {can(ctx, "run_simulations") && sim.source === "app" ? (
                <form action={rerunSimulation} title="Same ads, same audience, same settings. Compare the two to see how steady the result is.">
                  <input type="hidden" name="simulation_id" value={sim.id} />
                  <Button variant="secondary">Run again</Button>
                </form>
              ) : null}
              {showResults ? <ReportButton simulationId={sim.id} /> : null}
              {showResults ? <PrintButton /> : null}
            </>
          ) : (isRunning || isPaused) && can(ctx, "run_simulations") ? (
            <>
              {isPaused ? (
                <form action={resumeSimulation}><input type="hidden" name="simulation_id" value={sim.id} /><Button>Resume</Button></form>
              ) : ["preparing", "running"].includes(sim.status) ? (
                <form action={pauseSimulation} title="Stops using AI credits. Resume any time; nothing is lost."><input type="hidden" name="simulation_id" value={sim.id} /><Button variant="secondary">Pause</Button></form>
              ) : null}
              {sim.status !== "preparing" && Number(sim.done_calls) > 0 && !["aggregating", "diagnosing"].includes(sim.status) ? (
                <form action={stopAndScoreSimulation} title="Ranks the reactions collected so far and skips the rest, so the remaining credits aren't used."><input type="hidden" name="simulation_id" value={sim.id} /><Button variant="secondary">Stop and see results</Button></form>
              ) : null}
              {!["aggregating", "diagnosing"].includes(sim.status) ? (
                <form action={cancelSimulation} title="Throws the run away. Use this if it was started by mistake."><input type="hidden" name="simulation_id" value={sim.id} /><Button variant="danger">Cancel run</Button></form>
              ) : null}
            </>
          ) : null
        }
      />
      {sim.is_demo ? <DemoBanner /> : null}
      <Card><AudienceSummary sim={sim} internal={ctx.isAdmin} /></Card>
      {ctx.isAdmin && sim.audience_quality === "new_audience" ? (
        <p className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <strong>Team only · pool too thin.</strong> Fewer than half the people this run needed were already in the pool, so most were built during the run.
          The nightly agent now builds this segment first.
        </p>
      ) : null}
      {sim.error ? <p className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">{friendlyError(sim.error, false)}</p> : null}

      {isPaused ? (
        <Card title="Paused">
          <p className="text-sm leading-relaxed text-muted">
            Nothing is running and no AI credits are being used. {Number(sim.done_calls).toLocaleString("en-IN")} of {Number(sim.total_calls).toLocaleString("en-IN")} reactions are collected so far.
            <strong className="text-fg"> Resume</strong> carries on where it stopped, <strong className="text-fg">Stop and see results</strong> ranks what&apos;s collected now, and <strong className="text-fg">Cancel run</strong> throws it away.
          </p>
        </Card>
      ) : null}

      {isRunning ? (
        <RunProgress
          simulationId={sim.id}
          initial={{ status: sim.status, totalCalls: sim.total_calls, doneCalls: sim.done_calls, costInr: Number(sim.cost_inr), costCapInr: Number(sim.cost_cap_inr), error: sim.error }}
          internal={false}
          goal={sim.goal}
        />
      ) : null}

      {!sim.blind_pick_at && (isRunning || finished) ? (
        <Card title="Before you see the ranking: which ad would you run?">
          <p className="mb-4 text-sm text-muted">Pick blind. We hide the scores until you choose, so we can tell you honestly whether the audience agreed. You can skip.</p>
          <form action={setBlindPick} className="space-y-3">
            <input type="hidden" name="simulation_id" value={sim.id} />
            <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
              {(options ?? []).map((o) => {
                const t = thumbOf(o.id);
                return (
                  <label key={o.id} className="cursor-pointer rounded-2xl border border-line p-2.5 text-xs transition hover:border-line-strong has-[:checked]:border-indigo-500 has-[:checked]:bg-indigo-50">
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

      {showResults && results.length ? (
        <>
          {!hasSignal(results) ? (
            <div role="status" className="rounded-2xl border border-amber-300 bg-amber-50 px-5 py-4 text-sm text-amber-900">
              <strong>No clear winner.</strong> Fewer than {MIN_STOPS} people stopped for any ad (best: {Math.max(...results.map(stopsOf))} of {Math.max(...results.map((r) => Number(r.n)))}).
              The gaps between ads are a few people, so a re-run can flip the order. Usually this means the audience isn&apos;t the one these ads are made for:
              check the target on the Audience step, or test ads closer to what this audience cares about.
            </div>
          ) : null}
          <Card title="Report" actions={<ReportButton simulationId={sim.id} size="sm" label="Open detailed report" />}>
            <SimReport results={results} labelOf={labelOf} blindPickId={sim.blind_pick_option_id} people={sim.agents_per_run} optionsCount={options?.length ?? results.length} />
          </Card>
          <Card>
            <PickComparison results={results} labelOf={labelOf} blindPickId={sim.blind_pick_option_id} blindPickSkipped={!sim.blind_pick_option_id} />
          </Card>

          <StageWinners results={results} labelOf={labelOf} framed />

          <Card title={`Ranking · ${results.length} ads`}>
            <div className="mb-4"><ScoringNote goal={sim.goal} internal={false} /></div>
            <RankedGrid results={results} goal={sim.goal} labelOf={labelOf} thumbOf={thumbOf} blindPickId={sim.blind_pick_option_id} />
            <div className="mt-4"><DetailTable results={results} labelOf={labelOf} internal={false} /></div>
          </Card>

          {results.some((r) => ((optionById.get(r.option_id)?.tags ?? {}) as Record<string, unknown>).competitor === true) ? (
            <Card title="You vs them">
              <BenchmarkView
                results={results}
                tagsOf={(id) => ((optionById.get(id)?.tags ?? {}) as Record<string, unknown>)}
                labelOf={labelOf}
                mode={((sim.context ?? {}) as Record<string, unknown>).benchmark as string | undefined}
              />
            </Card>
          ) : null}

          <Card title="Ask the audience">
            <p className="mb-3 text-sm text-stone-600">
              Ask the same people one follow-up question about an ad. Answers are grouped into themes. Up to {MAX_QUESTIONS_PER_SIM} questions per run.
            </p>
            {can(ctx, "ask_audience") && questions.length < MAX_QUESTIONS_PER_SIM && Number(sim.cost_inr) < Number(sim.cost_cap_inr) ? (
              <form action={askAudienceAction} className="mb-4 grid gap-2 md:grid-cols-[1fr_16rem_auto] print:hidden">
                <input type="hidden" name="simulation_id" value={sim.id} />
                <input name="question" required minLength={3} maxLength={300} className="input" placeholder="e.g. What would make you trust this brand enough to order?" />
                <select name="option_id" className="input" defaultValue={results[0]?.option_id}>
                  {results.map((r) => <option key={r.option_id} value={r.option_id}>#{r.rank} {labelOf(r.option_id)}</option>)}
                </select>
                <Button>Ask</Button>
              </form>
            ) : null}
            {questions.length ? <QuestionList questions={questions} labelOf={labelOf} /> : <p className="text-sm text-stone-400">No questions asked yet.</p>}
          </Card>

          <Card title="Share with a client" className="print:hidden">
            {sim.share_token && sim.share_expires_at && new Date(sim.share_expires_at) > new Date() ? (
              <div className="space-y-2">
                <p className="text-sm text-stone-600">Anyone with this link can view this result (read-only, no login) until {sim.share_expires_at ? date(sim.share_expires_at) : "it is turned off"}. Persona profiles are not shown.</p>
                <CopyLink path={`/share/${sim.share_token}`} />
                {can(ctx, "share_results") ? (
                  <form action={revokeShareLink}><input type="hidden" name="simulation_id" value={sim.id} /><Button variant="danger">Turn off link</Button></form>
                ) : null}
              </div>
            ) : can(ctx, "share_results") ? (
              <form action={createShareLink} className="flex items-center gap-3">
                <input type="hidden" name="simulation_id" value={sim.id} />
                <Button variant="secondary">Create share link</Button>
                <span className="text-sm text-stone-500">or use Download PDF at the top.</span>
              </form>
            ) : (
              <p className="text-sm text-stone-500">Your role can&apos;t create share links. Use Download PDF at the top.</p>
            )}
          </Card>

          <Card title="Approve ads to take forward" className="print:hidden">
            {can(ctx, "approve") ? (
            <form action={saveApproval} className="space-y-3">
              <input type="hidden" name="simulation_id" value={sim.id} />
              <div className="grid gap-1 text-sm md:grid-cols-2">
                {results.filter((r) => ((optionById.get(r.option_id)?.tags ?? {}) as Record<string, unknown>).competitor !== true).map((r) => (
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

    </div>
  );
}

/** Brands see plain-language notes; the PerfX team sees the raw message. */
function friendlyError(msg: string, internal: boolean) {
  if (internal) return msg;
  if (/cost cap/i.test(msg)) return "This run stopped early to stay within its budget. Results use the reactions collected so far.";
  if (/api|token|model|prompt|rate/i.test(msg)) return "This run hit a problem and stopped early. Our team has been notified.";
  return msg;
}
