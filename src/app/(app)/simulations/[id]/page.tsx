import { notFound } from "next/navigation";
import { requireBrand } from "@/lib/context";
import { createClient } from "@/lib/supabase/server";
import { signedUrls } from "@/lib/thumbs";
import { Thumb } from "@/components/thumb";
import { RunProgress } from "@/components/run-progress";
import { askAudienceAction, cancelSimulation, rerunSimulation, saveApproval, setBlindPick, skipBlindPick, renameSimulation, pauseSimulation, resumeSimulation, stopAndScoreSimulation } from "@/app/actions/simulation";
import { BenchmarkView } from "@/components/benchmark-view";
import { AudienceSummary, DetailTable, FindingCard, PickComparison, QuestionList, RankedGrid, ScoringNote, StageWinners, pickSummaryText, type QuestionRow, type ResultRow } from "@/components/results-view";
import { PrintButton } from "@/components/share-tools";
import { SimReport } from "@/components/sim-report";
import { MAX_QUESTIONS_PER_SIM } from "@/lib/config";
import { hasSignal, MIN_STOPS, stopsOf } from "@/lib/signal";
import { Breadcrumbs, Button, Card, DemoBanner, EmptyState, LinkButton, PageHeader, ReportButton, Tabs, date } from "@/components/ui";
import { GOALS, type GoalKey } from "@/lib/config";
import { can } from "@/lib/permissions";
import { describeTarget, type Target } from "@/lib/engine/audience";
import { ExportsPanel, FilesPanel, PropertiesPanel } from "@/components/side-panel";

export const maxDuration = 60; // "Ask the audience" runs several AI calls

const TABS = ["configuration", "questions", "audiences", "artifacts"] as const;
type TabKey = (typeof TABS)[number];

export default async function SimulationDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { id } = await params;
  const tabParam = (await searchParams).tab;
  const tab: TabKey = (TABS as readonly string[]).includes(tabParam ?? "") ? (tabParam as TabKey) : "configuration";
  const ctx = await requireBrand();
  const supabase = await createClient();
  const { data: sim } = await supabase.from("simulations").select("*").eq("id", id).eq("brand_id", ctx.brand.id).maybeSingle();
  if (!sim) notFound();

  const [{ data: options }, { data: resultsRaw }, { data: approvals }, { data: questionsRaw }] = await Promise.all([
    supabase.from("simulation_options").select("*, creatives(file_path, kind, name, language, tags)").eq("simulation_id", id).order("position"),
    supabase.from("sim_results").select("*").eq("simulation_id", id).order("rank"),
    supabase.from("approvals").select("*").eq("simulation_id", id).order("version", { ascending: false }),
    supabase.from("sim_questions").select("*").eq("simulation_id", id).order("created_at", { ascending: false }),
  ]);
  const results = (resultsRaw ?? []) as unknown as ResultRow[];
  const questions = (questionsRaw ?? []) as unknown as QuestionRow[];
  const { data: ownerProfile } = sim.created_by ? await supabase.from("profiles").select("full_name, email").eq("id", sim.created_by).maybeSingle() : { data: null };
  const ownerName = ownerProfile?.full_name || ownerProfile?.email || null;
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

  const blindPick = (
    <article className="flex flex-col gap-4 rounded-xl border-2 border-click/40 bg-white p-6">
      <div className="flex flex-col gap-1">
        <span className="text-xs font-semibold uppercase tracking-wide text-click">Blind pick · beat gut instinct</span>
        <h2 className="font-display text-[22px] font-semibold leading-7 tracking-[-0.15px] text-fg">Before you see the ranking: which ad would you run?</h2>
        <p className="text-sm text-muted">Pick blind. We hide the scores until you choose, so we can tell you honestly whether the audience agreed. You can skip.</p>
      </div>
      <form action={setBlindPick} className="flex flex-col gap-4">
        <input type="hidden" name="simulation_id" value={sim.id} />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2" role="radiogroup" aria-label="Choose your blind pick">
          {(options ?? []).map((o) => {
            const t = thumbOf(o.id);
            const cr = o.creatives as { language?: string | null; tags?: Record<string, unknown> | null } | null;
            const fmt = typeof cr?.tags?.format === "string" && cr.tags.format !== "other" ? cr.tags.format : t.kind;
            const meta = [fmt ? fmt[0].toUpperCase() + fmt.slice(1) : null, cr?.language || null].filter(Boolean);
            return (
              <label key={o.id} className="flex cursor-pointer items-center gap-3 rounded-xl border border-line-strong bg-stone-100/50 p-3 transition-colors duration-100 hover:border-indigo-600 has-[:checked]:border-indigo-600 has-[:checked]:bg-indigo-50">
                <input type="radio" name="option_id" value={o.id} required className="shrink-0" />
                <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg [&>*]:h-full [&>*]:w-full [&>*]:rounded-lg">
                  <Thumb url={t.url} kind={t.kind} name={t.name} size="sm" />
                </div>
                <div className="min-w-0">
                  <p className="truncate font-display text-base font-semibold text-fg">{o.label}</p>
                  {meta.length ? <p className="text-xs text-muted">{meta.join(" · ")}</p> : null}
                </div>
              </label>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <Button>Lock my pick</Button>
          <Button variant="secondary" formAction={skipBlindPick}>Skip</Button>
          <span className="text-xs text-faint">{finished ? "Shows your results right away" : "Unlocks the live leaderboard immediately"}</span>
        </div>
      </form>
    </article>
  );

  const trail = [
    { label: "Simulations", href: "/simulations" },
    ...(ctx.workspace.kind !== "brand" ? [{ label: ctx.brand.name }] : []),
    { label: sim.name },
  ];
  const tabHref = (k: TabKey) => `/simulations/${sim.id}?tab=${k}`;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={<Breadcrumbs trail={trail} />}
        title={sim.name}
        titleAside={<StatusPill status={sim.status} />}
        subtitle={
          <span className="flex flex-wrap items-center gap-x-2 gap-y-2">
            <span className="font-mono tabular-nums">
              {GOALS[sim.goal as GoalKey]} · {options?.length} options · <span className="capitalize">{sim.preset}</span> · {sim.agents_per_run} people · {date(sim.created_at)}
            </span>
            {can(ctx, "run_simulations") ? (
              <details className="group basis-full">
                <summary className="inline-flex h-8 cursor-pointer list-none items-center gap-1.5 rounded-lg border border-line-strong bg-white px-3 text-xs font-semibold text-fg hover:bg-stone-100 group-open:bg-stone-100">
                  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16zM14 6l4 4" /></svg>
                  Rename
                </summary>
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
                <form action={stopAndScoreSimulation} title="Ranks the reactions collected so far and skips the rest, so the remaining credits aren't used."><input type="hidden" name="simulation_id" value={sim.id} /><Button variant="soft">Stop and see results</Button></form>
              ) : null}
              {!["aggregating", "diagnosing"].includes(sim.status) ? (
                <form action={cancelSimulation} title="Throws the run away. Use this if it was started by mistake."><input type="hidden" name="simulation_id" value={sim.id} /><Button variant="danger">Cancel run</Button></form>
              ) : null}
            </>
          ) : null
        }
      />
      {sim.is_demo ? <DemoBanner /> : null}
      {sim.error ? <p className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">{friendlyError(sim.error, false)}</p> : null}

      <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
      <div className="min-w-0 flex-1 space-y-6">
      <Tabs
        active={tab}
        tabs={[
          { key: "configuration", label: "Configuration", href: tabHref("configuration") },
          { key: "questions", label: "Questions", href: tabHref("questions") },
          { key: "audiences", label: "Audiences", href: tabHref("audiences") },
          { key: "artifacts", label: "Artifacts", href: tabHref("artifacts") },
        ]}
      />

      {tab === "configuration" ? (
        <div className="space-y-6">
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
              options={(options ?? []).map((o) => ({ id: o.id, label: labelOf(o.id), thumb: thumbOf(o.id).url, kind: thumbOf(o.id).kind }))}
              blindPick={!sim.blind_pick_at ? blindPick : undefined}
            />
          ) : null}

          {!sim.blind_pick_at && finished ? blindPick : null}
          {finished && !sim.blind_pick_at ? <p className="text-sm text-muted">Results are ready. Make or skip your pick on this tab to see them on Questions.</p> : null}

          <Card title="Run settings">
            <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-4">
              <div><dt className="text-xs text-faint">Goal</dt><dd className="font-medium">{GOALS[sim.goal as GoalKey]}</dd></div>
              <div><dt className="text-xs text-faint">Preset</dt><dd className="font-medium capitalize">{sim.preset}</dd></div>
              <div><dt className="text-xs text-faint">Options</dt><dd className="font-medium">{options?.length ?? 0}</dd></div>
              <div><dt className="text-xs text-faint">Created</dt><dd className="font-medium">{date(sim.created_at)}</dd></div>
            </dl>
          </Card>
        </div>
      ) : null}

      {tab === "questions" ? (
        <div className="space-y-6">
          {ctx.isAdmin && sim.audience_quality === "new_audience" ? (
            <p className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
              <strong>Team only · pool too thin.</strong> Fewer than half the people this run needed were already in the pool, so most were built during the run.
              The nightly agent now builds this segment first.
            </p>
          ) : null}

          {showResults && results.length ? (
            <>
              {!hasSignal(results) ? (
                <div role="status" className="rounded-2xl border border-amber-300 bg-amber-50 px-5 py-4 text-sm text-amber-900">
                  <strong>No clear winner.</strong> Fewer than {MIN_STOPS} people stopped for any ad (best: {Math.max(...results.map(stopsOf))} of {Math.max(...results.map((r) => Number(r.n)))}).
                  The gaps between ads are a few people, so a re-run can flip the order. Usually this means the audience isn&apos;t the one these ads are made for:
                  check the target on the Audiences tab, or test ads closer to what this audience cares about.
                </div>
              ) : null}
              <div>
                <p className="mb-3 text-sm font-medium text-fg">{pickSummaryText(results, labelOf)}</p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {results.map((r) => (
                    <FindingCard key={r.id} r={r} goal={sim.goal} labelOf={labelOf} />
                  ))}
                </div>
              </div>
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
          ) : (
            <EmptyState title="No results yet">
              {isRunning ? "Results will appear here once the run finishes — check Configuration for progress." : finished && !sim.blind_pick_at ? "Make or skip your blind pick on the Configuration tab to see results." : "This run has no results yet."}
            </EmptyState>
          )}
        </div>
      ) : null}

      {tab === "audiences" ? (
        <div className="space-y-6">
          <Card><AudienceSummary sim={sim} internal={ctx.isAdmin} /></Card>
        </div>
      ) : null}

      {tab === "artifacts" ? (
        <div className="space-y-6">
          <Card title={`Ads in this run · ${options?.length ?? 0}`}>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              {(options ?? []).map((o) => {
                const t = thumbOf(o.id);
                const cr = o.creatives as { language?: string | null } | null;
                return (
                  <div key={o.id} className="flex flex-col gap-2">
                    <div className="aspect-square overflow-hidden rounded-xl border border-line [&>*]:h-full [&>*]:w-full">
                      <Thumb url={t.url} kind={t.kind} name={t.name} size="md" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-fg">{labelOf(o.id)}</p>
                      <p className="truncate text-xs text-faint">{t.kind}{cr?.language ? ` · ${cr.language}` : ""}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
        </div>
      ) : null}
      </div>

      <aside className="w-full shrink-0 space-y-4 lg:w-80">
        <PropertiesPanel
          sim={{
            id: sim.id,
            name: sim.name,
            status: sim.status,
            agentsPerRun: sim.agents_per_run,
            ownerName,
            audienceLine: describeTarget((sim.target ?? {}) as Target),
          }}
        />
        <FilesPanel
          files={(options ?? []).map((o) => {
            const t = thumbOf(o.id);
            return { id: o.id, label: labelOf(o.id), kind: t.kind, url: t.url, name: t.name };
          })}
        />
        <ExportsPanel simulationId={sim.id} showResults={showResults} canShare={can(ctx, "share_results")} shareToken={sim.share_token} shareExpiresAt={sim.share_expires_at} />
      </aside>
      </div>
    </div>
  );
}

const STATUS_TONE: Record<string, string> = {
  done: "bg-emerald-50 text-emerald-900",
  capped: "bg-amber-100 text-amber-900",
  failed: "bg-red-200 text-red-800",
  cancelled: "bg-stone-200 text-muted",
  paused: "bg-stone-200 text-fg",
};

/** Run status next to the title; a live dot while the run is going. */
function StatusPill({ status }: { status: string }) {
  const live = ["preparing", "running", "aggregating", "diagnosing"].includes(status);
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_TONE[status] ?? "bg-emerald-50 text-emerald-900"}`}>
      {live ? <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-indigo-600 motion-reduce:animate-none" aria-hidden="true" /> : null}
      {status}
    </span>
  );
}

/** Brands see plain-language notes; the PerfX team sees the raw message. */
function friendlyError(msg: string, internal: boolean) {
  if (internal) return msg;
  if (/cost cap/i.test(msg)) return "This run stopped early to stay within its budget. Results use the reactions collected so far.";
  if (/api|token|model|prompt|rate/i.test(msg)) return "This run hit a problem and stopped early. Our team has been notified.";
  return msg;
}
