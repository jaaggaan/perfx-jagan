import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireBrand } from "@/lib/context";
import { createClient } from "@/lib/supabase/server";
import { buildDetailedReport, type Quote, type SegmentRow } from "@/lib/detailed-report";
import { counts, takeaways } from "@/lib/report";
import { describeTarget, type Target } from "@/lib/engine/audience";
import { QuestionList, type QuestionRow, type ResultRow } from "@/components/results-view";
import { PrintButton } from "@/components/share-tools";
import { Thumb } from "@/components/thumb";
import { Suspense } from "react";
import { AiTakeaways, AiThemeTable } from "@/components/ai-reasons";
import { signedUrls } from "@/lib/thumbs";
import { Badge, Card, DemoBanner, LinkButton, PageHeader, date } from "@/components/ui";
import { CAMPAIGN_TYPES, GOALS, type GoalKey } from "@/lib/config";

export const maxDuration = 60;

const pct = (x: number) => `${Math.round(x * 100)}%`;
const pct1 = (x: number) => `${(x * 100).toFixed(1)}%`;
const DOT = { good: "bg-emerald-400", bad: "bg-rose-400", info: "bg-sky-400" } as const;

export default async function DetailedReport({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireBrand();
  const supabase = await createClient();
  // Access check runs as the signed-in user: only this brand's simulations are found
  const { data: sim } = await supabase.from("simulations").select("*").eq("id", id).eq("brand_id", ctx.brand.id).maybeSingle();
  if (!sim) notFound();
  if (!["done", "capped"].includes(sim.status) || !sim.blind_pick_at) redirect(`/simulations/${id}`);

  const [{ data: options }, { data: resultsRaw }, { data: questionsRaw }] = await Promise.all([
    supabase.from("simulation_options").select("id, label, description, headline, primary_text, offer, language, tags, creatives(kind, name, file_path)").eq("simulation_id", id).order("position"),
    supabase.from("sim_results").select("*").eq("simulation_id", id).order("rank"),
    supabase.from("sim_questions").select("*").eq("simulation_id", id).order("created_at", { ascending: false }),
  ]);
  const results = (resultsRaw ?? []) as unknown as ResultRow[];
  if (!results.length) redirect(`/simulations/${id}`);
  const optionById = new Map((options ?? []).map((o) => [o.id, o]));
  const labelOf = (oid: string) => optionById.get(oid)?.label ?? "Ad";
  const isComp = (oid: string) => ((optionById.get(oid)?.tags ?? {}) as Record<string, unknown>).competitor === true;
  const compBrand = (oid: string) => String(((optionById.get(oid)?.tags ?? {}) as Record<string, unknown>).competitor_brand || "Competitor");
  const own = results.filter((r) => !isComp(r.option_id));
  const comps = results.filter((r) => isComp(r.option_id));
  const ctxt = (sim.context ?? {}) as { placement?: string; season?: string; competitors?: string };
  const competitors = (ctxt.competitors ?? "").split(/[,;\n]/).map((s) => s.trim()).filter((s) => s.length >= 2).slice(0, 8);
  const [d, urls] = await Promise.all([
    buildDetailedReport(id, results, competitors),
    signedUrls((options ?? []).map((o) => (o.creatives as { file_path?: string | null } | null)?.file_path)),
  ]);
  const thumbOf = (oid: string) => {
    const c = optionById.get(oid)?.creatives as { file_path?: string | null; kind?: string; name?: string } | null;
    return { url: c?.file_path ? urls.get(c.file_path) : undefined, kind: c?.kind ?? "image", name: c?.name ?? labelOf(oid) };
  };
  const notes = takeaways(results, labelOf, sim.blind_pick_option_id);
  const top = results[0];
  const close = top.win_chance === null || Number(top.win_chance) < 0.8;
  const formatOf = (oid: string) => {
    const o = optionById.get(oid);
    const k = (o?.creatives as { kind?: string } | null)?.kind;
    const fromLabel = o?.label.match(/^(Reel|Static|Carousel|UGC|Video|Story|Image)\b/i)?.[1];
    return fromLabel ?? (k ? k[0].toUpperCase() + k.slice(1) : "–");
  };

  // Recommendation
  // Only your own ads can be run, reworked or dropped; competitor ads are the yardstick
  const ownClose = own[0] && (own[0].win_chance === null || Number(own[0].win_chance) < 0.8);
  const run = own.length ? (ownClose && own[1] ? [own[0], own[1]] : [own[0]]) : [];
  const rework = d.ads.filter((a) => !isComp(a.optionId) && !run.some((r) => r.option_id === a.optionId) && a.quadrant.tone === "info");
  const drop = d.ads.filter((a) => !isComp(a.optionId) && !run.some((r) => r.option_id === a.optionId) && a.quadrant.tone === "bad");

  const dims = [...new Set(d.segments.map((s) => s.dim))];
  const labelPairs: [string, string][] = results.map((r) => [r.option_id, labelOf(r.option_id)]);
  const tooFewCart = results.every((r) => counts(r).carted < 3);
  const tooFewBuy = results.every((r) => counts(r).bought < 3);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={<Link href={`/simulations/${id}`} className="hover:text-fg">← {sim.name}</Link>}
        title="Detailed report"
        subtitle={<span className="flex flex-wrap items-center gap-x-2 gap-y-1">{sim.name} · {GOALS[sim.goal as GoalKey]} · {date(sim.created_at)}</span>}
        actions={<><LinkButton href="/reports" variant="secondary">All reports</LinkButton><PrintButton /></>}
      />
      {sim.is_demo ? <DemoBanner /> : null}

      {/* 0. The ads, ranked */}
      <Card title={`The ${results.length} ads tested, ranked`}>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
          {results.map((r) => {
            const c = counts(r);
            const t = thumbOf(r.option_id);
            const win = r.rank === 1;
            const mine = sim.blind_pick_option_id === r.option_id;
            return (
              <div key={r.option_id} className={`relative rounded-2xl border p-3 ${win ? "border-emerald-400/70 ring-2 ring-emerald-400/30" : "border-line"}`}>
                <div className="absolute left-5 top-5 z-10 flex gap-1.5">
                  <span className={`inline-flex h-6 items-center rounded-full px-2.5 text-xs font-semibold ${win ? "bg-emerald-400 text-black" : "bg-black/70 text-[#fff]"}`}>{win ? "#1 Winner" : `#${r.rank}`}</span>
                  {isComp(r.option_id) ? <span className="inline-flex h-6 items-center rounded-full bg-amber-500 px-2.5 text-xs font-semibold text-[#fff]">{compBrand(r.option_id)}</span> : null}
                  {mine ? <span className="inline-flex h-6 items-center rounded-full bg-sky-500 px-2.5 text-xs font-semibold text-[#fff]">your pick</span> : null}
                </div>
                <Thumb url={t.url} kind={t.kind} name={t.name} size="tall" />
                <div className="mt-3 line-clamp-2 min-h-[2.5rem] text-sm font-semibold leading-snug">{labelOf(r.option_id)}</div>
                <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                  <MiniStat label="Stopped" value={`${pct(c.n ? c.stopped / c.n : 0)}`} sub={`${c.stopped}/${c.n}`} />
                  <MiniStat label="Would click" value={pct1(c.n ? c.clicked / c.n : 0)} sub={`${c.clicked}/${c.n}`} strong={win} />
                  <MiniStat label="Overall score" value={`${Math.round(Number(r.score))}`} sub={r.win_chance === null || r.win_chance === undefined ? "out of 100" : `wins ${pct(Number(r.win_chance))} of re-runs`} />
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      {/* 1. Summary */}
      <Card title="Summary">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          <Tile label="People" value={String(d.people)} hint={`${d.reactions.toLocaleString("en-IN")} reactions`} />
          <Tile label="Ads tested" value={String(results.length)} />
          <Tile label="Winner" value={labelOf(top.option_id)} small />
          <Tile label="Firm yes to clicking (winner)" value={`${counts(top).clicked} of ${counts(top).n}`} hint={pct1(Number(top.click_rate))} />
          <Tile label="How sure" value={top.win_chance === null ? "Not enough" : pct(Number(top.win_chance))} hint="winner wins this share of 400 re-runs" />
        </div>
        <ul className="mt-5 space-y-2">
          {notes.map((n, i) => (
            <li key={i} className="flex gap-3 text-[15px] leading-relaxed"><span className={`mt-2 h-2 w-2 shrink-0 rounded-full ${DOT[n.tone]}`} /><span>{n.text}</span></li>
          ))}
        </ul>
        <Suspense fallback={<div className="mt-6 animate-pulse rounded-2xl border border-line p-4 text-sm text-muted">Reading every answer people gave…</div>}>
          <AiTakeaways simId={id} labels={labelPairs} />
        </Suspense>
      </Card>

      {/* 2. What to do */}
      <Card title="What to do next">
        <div className="grid gap-3 md:grid-cols-3">
          <Action tone="good" title={ownClose ? "Run (close race: test both live)" : "Run"} items={run.map((r) => ({ text: labelOf(r.option_id), href: `/simulations/${id}/brief?kind=variations&option=${r.option_id}`, cta: "Brief: 3 variations" }))} empty="No ad of yours to run yet." />
          <Action tone="info" title="Rework" items={rework.map((a) => ({ text: `${labelOf(a.optionId)}: ${a.quadrant.advice}`, href: `/simulations/${id}/brief?kind=fix&option=${a.optionId}`, cta: "Brief: fixed version" }))} empty="Nothing to rework." />
          <Action tone="bad" title="Drop" items={drop.map((a) => ({ text: labelOf(a.optionId) }))} empty="Nothing to drop." />
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line px-4 py-3">
          <div className="text-sm">
            <span className="font-semibold">Try a new angle</span>
            <span className="text-muted"> · a brief built on what made people pass</span>
          </div>
          <Link href={`/simulations/${id}/brief?kind=new_angle`} className="inline-flex h-9 items-center rounded-xl border border-line-strong px-3 text-xs font-medium hover:bg-stone-100">Brief: new angles</Link>
        </div>
        <p className="mt-2 text-xs text-faint">Briefs are direction for your designer. You can also have our team make the ads from the brief page.</p>
      </Card>

      {comps.length && own.length ? (
        <Card title="You vs competitor">
          <div className="overflow-x-auto">
            <table className="table min-w-[720px]">
              <thead><tr><th>Ad</th><th className="text-right">Rank</th><th className="text-right">Stopped</th><th className="text-right">Would click</th><th className="text-right">Overall score</th><th>Result</th></tr></thead>
              <tbody>
                {[own[0], ...comps].map((r) => {
                  const c = counts(r);
                  const isYou = r.option_id === own[0].option_id;
                  const beat = isYou ? comps.every((x) => Number(r.score) > Number(x.score)) : Number(r.score) > Number(own[0].score);
                  return (
                    <tr key={r.option_id}>
                      <td className="max-w-[18rem]"><span className={`mr-2 rounded-full px-2 py-0.5 text-[11px] font-semibold ${isYou ? "bg-indigo-500/20 text-indigo-300" : "bg-amber-500/20 text-amber-300"}`}>{isYou ? "Your best" : compBrand(r.option_id)}</span>{labelOf(r.option_id)}</td>
                      <td className="text-right tabular-nums">#{r.rank}</td>
                      <td className="text-right tabular-nums">{pct(c.n ? c.stopped / c.n : 0)} <span className="text-xs text-faint">{c.stopped}/{c.n}</span></td>
                      <td className="text-right tabular-nums">{pct1(c.n ? c.clicked / c.n : 0)} <span className="text-xs text-faint">{c.clicked}/{c.n}</span></td>
                      <td className="text-right tabular-nums">{Math.round(Number(r.score))}</td>
                      <td>{beat ? <Badge tone={isYou ? "green" : "red"}>{isYou ? "you win" : "they win"}</Badge> : <span className="text-xs text-faint">–</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <ul className="mt-4 space-y-2 text-[15px] leading-relaxed">
            {comps.map((cr) => {
              const ad = d.ads.find((a) => a.optionId === cr.option_id);
              const youWin = Number(own[0].score) > Number(cr.score);
              const top = ad?.themes.filter((t) => t.positive > 0).sort((x, y) => y.positive - x.positive)[0];
              return (
                <li key={cr.option_id} className="flex gap-3">
                  <span className={`mt-2 h-2 w-2 shrink-0 rounded-full ${youWin ? "bg-emerald-400" : "bg-rose-400"}`} />
                  <span>
                    {youWin
                      ? `Your best ad beats ${compBrand(cr.option_id)}'s: ${counts(own[0]).clicked} vs ${counts(cr).clicked} would click.`
                      : `${compBrand(cr.option_id)}'s ad beats yours: ${counts(cr).clicked} vs ${counts(own[0]).clicked} would click.`}
                    {top ? ` People who liked theirs talked most about ${top.label.toLowerCase()}.` : ""}
                    {ad?.likes[0] ? <QuoteLine q={ad.likes[0]} /> : null}
                  </span>
                </li>
              );
            })}
          </ul>
          <p className="mt-3 text-xs text-faint">The competitor&apos;s ad was shown as their brand&apos;s ad to the same people, all new to that brand. It is a yardstick: it is never approved, run or added to your ledger.</p>
        </Card>
      ) : null}

      {/* 3. Test setup */}
      <Card title="Who saw the ads">
        <div className="grid gap-4 text-sm md:grid-cols-4">
          <Fact label="Audience" value={describeTarget((sim.target ?? {}) as Target) || "Brand's customer"} />
          <Fact label="Campaign type" value={(CAMPAIGN_TYPES as Record<string, { label: string }>)[sim.campaign_type ?? ""]?.label ?? "Prospecting"} />
          <Fact label="Brand relationship mix" value={sim.audience_mix ? `${pct(sim.audience_mix.cold ?? 1)} new · ${pct(sim.audience_mix.warm ?? 0)} know the brand · ${pct(sim.audience_mix.past_buyer ?? 0)} past buyers` : "All new"} />
          <Fact label="Placement / season" value={[ctxt.placement, ctxt.season].filter(Boolean).join(" · ") || "Not set"} />
        </div>
      </Card>

      {/* 4. Scoreboard */}
      <Card title="How each ad did, step by step">
        <div className="overflow-x-auto">
          <table className="table min-w-[860px]">
            <thead>
              <tr><th>#</th><th>Ad</th><th>Format</th><th>Language</th><th className="text-right">Saw</th><th className="text-right">Stopped</th><th className="text-right">Watched</th><th className="text-right">Clicked</th><th className="text-right">Cart</th><th className="text-right">Buy</th><th className="text-right" title="0–100, combining the steps by the test's goal">Overall score</th></tr>
            </thead>
            <tbody>
              {results.map((r) => {
                const c = counts(r);
                return (
                  <tr key={r.option_id}>
                    <td className="font-mono">{r.rank}</td>
                    <td className="max-w-[15rem] font-medium">{labelOf(r.option_id)}</td>
                    <td>{formatOf(r.option_id)}</td>
                    <td>{optionById.get(r.option_id)?.language ?? "–"}</td>
                    <Num v={c.n} />
                    <Num v={c.stopped} of={c.n} />
                    <Num v={c.watched} of={c.n} />
                    <Num v={c.clicked} of={c.n} strong />
                    {tooFewCart ? <TooFew v={c.carted} /> : <Num v={c.carted} of={c.n} />}
                    {tooFewBuy ? <TooFew v={c.bought} /> : <Num v={c.bought} of={c.n} />}
                    <td className="whitespace-nowrap text-right tabular-nums">{Math.round(Number(r.score))}<span className="ml-1 text-xs text-faint">{r.score_low !== null && r.score_high !== null ? `${Math.round(Number(r.score_low))}–${Math.round(Number(r.score_high))}` : ""}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-faint">Each step counts only people who did the step before. Score combines the steps by the test&apos;s goal; the small range is where it lands 90% of the time if we re-draw the audience.</p>
      </Card>

      {/* 5. Who reacted */}
      <Card title="Who clicked: every group, every ad">
        <p className="mb-4 text-sm text-muted">Click rate for each group of people. Darker = more clicks. Groups under 25 people are faded: treat them as hints, not answers.</p>
        {dims.map((dim) => (
          <SegmentTable key={dim} dim={dim} rows={d.segments.filter((s) => s.dim === dim)} results={results} labelOf={labelOf} />
        ))}
        {d.flips.length ? (
          <div className="mt-2 rounded-2xl border border-sky-400/30 bg-sky-400/5 p-4">
            <div className="mb-2 text-sm font-semibold">Where a different ad wins</div>
            <ul className="space-y-1.5 text-sm">
              {d.flips.slice(0, 6).map((f, i) => (
                <li key={i}>For <strong>{f.segment.toLowerCase()}</strong> ({f.n} people), <strong>{labelOf(f.winner)}</strong> gets {pct1(f.winnerRate)} clicks vs {pct1(f.overallRate)} for the overall winner. Worth its own ad set if you target this group.</li>
              ))}
            </ul>
          </div>
        ) : <p className="text-sm text-muted">The winner leads in every group with 25+ people. One ad can serve this whole audience.</p>}
      </Card>

      {/* 6. Why */}
      <Card title="Why people clicked or scrolled past">
        <Suspense fallback={<p className="mb-4 animate-pulse text-sm text-muted">Grouping every answer into reasons…</p>}>
          <AiThemeTable simId={id} labels={labelPairs} />
        </Suspense>
        <details className="mt-4">
        <summary className="cursor-pointer text-sm text-muted">Quick keyword view</summary>
        <p className="my-3 text-sm text-muted">Topics found by keywords in people&apos;s own words. A reason can touch more than one topic.</p>
        <div className="overflow-x-auto">
          <table className="table min-w-[560px]">
            <thead><tr><th>Topic</th><th className="text-right">Among people who clicked ({d.posTotal})</th><th className="text-right">Among people who didn&apos;t ({d.negTotal})</th></tr></thead>
            <tbody>
              {d.testThemes.map((t) => (
                <tr key={t.label}>
                  <td>{t.label}</td>
                  <td className="text-right tabular-nums">{t.yes}<span className="ml-1 text-xs text-faint">{d.posTotal ? pct(t.yes / d.posTotal) : "–"}</span></td>
                  <td className="text-right tabular-nums">{t.no}<span className="ml-1 text-xs text-faint">{d.negTotal ? pct(t.no / d.negTotal) : "–"}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </details>
      </Card>

      {/* 7. Each ad in depth */}
      {d.ads.map((a) => {
        const r = results.find((x) => x.option_id === a.optionId)!;
        const o = optionById.get(a.optionId);
        const diag = r.diagnosis;
        const worst = a.steps.filter((s) => s.from > 0).slice(0, 3).sort((x, y) => x.to / x.from - y.to / y.from)[0];
        return (
          <Card key={a.optionId} title={<span className="flex flex-wrap items-center gap-2">#{a.rank} · {labelOf(a.optionId)} <Badge tone={a.quadrant.tone === "good" ? "green" : a.quadrant.tone === "bad" ? "red" : "indigo"}>{a.quadrant.label}</Badge></span>}>
            <div className="grid gap-5 lg:grid-cols-[1fr_1.2fr]">
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <Fact label="Format" value={formatOf(a.optionId)} />
                  <Fact label="Language" value={o?.language ?? "–"} />
                  {o?.offer ? <Fact label="Offer" value={o.offer} /> : null}
                  {o?.headline ? <Fact label="Headline" value={o.headline} /> : null}
                </div>
                <div>
                  <div className="eyebrow mb-2">Where people dropped off</div>
                  <div className="space-y-2">
                    {a.steps.map((s) => (
                      <div key={s.label} className="text-sm">
                        <div className="flex justify-between gap-3"><span>{s.label}</span><span className="tabular-nums text-muted">{s.to} of {s.from}{s.from ? ` · ${pct(s.to / s.from)}` : ""}</span></div>
                        <div className="mt-1 h-1.5 rounded-full bg-line"><div className={`h-1.5 rounded-full ${worst?.label === s.label ? "bg-rose-400" : "bg-sky-400"}`} style={{ width: s.from ? `${(s.to / s.from) * 100}%` : "0%" }} /></div>
                      </div>
                    ))}
                  </div>
                  {worst ? <p className="mt-2 text-xs text-muted">Biggest leak: <strong>{worst.label.toLowerCase()}</strong>.</p> : null}
                </div>
                <p className="rounded-xl border border-line p-3 text-sm"><strong>Next step:</strong> {diag?.fix || a.quadrant.advice}</p>
              </div>
              <div className="space-y-4">
                {diag?.verdict ? <p className="text-[15px] leading-relaxed">{diag.verdict}</p> : null}
                <div className="grid gap-4 md:grid-cols-2">
                  <List title="Why people clicked" tone="good" items={[...(diag?.won_because ?? [])]} quotes={a.likes} empty="Few people clicked, so there's little to learn from." />
                  <List title="Why people passed" tone="bad" items={[...(diag?.lost_because ?? [])]} quotes={a.dislikes} empty="No clear objections." />
                </div>
                <div>
                  <div className="eyebrow mb-2">Topics people raised</div>
                  <div className="flex flex-wrap gap-2 text-xs">
                    {a.themes.filter((t) => t.positive + t.negative > 0).sort((x, y) => y.positive + y.negative - (x.positive + x.negative)).map((t) => (
                      <span key={t.key} className="whitespace-nowrap rounded-full border border-line px-2.5 py-1">{t.label}: <span className="text-emerald-400">{t.positive} for</span> · <span className="text-rose-400">{t.negative} against</span></span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </Card>
        );
      })}

      {/* 8. Creative learnings */}
      <Card title="What this test says about your creative">
        <ul className="space-y-2 text-[15px] leading-relaxed">
          {creativeLessons(results, labelOf, formatOf, (oid) => optionById.get(oid)?.language ?? null, (oid) => optionById.get(oid)?.offer ?? null).map((t, i) => (
            <li key={i} className="flex gap-3"><span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-sky-400" /><span>{t}</span></li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-faint">From one test only. A pattern counts once it repeats across tests: see Reports.</p>
      </Card>

      {/* 9. Competitors */}
      <Card title="Competitors">
        {competitors.length ? (
          <div className="space-y-3 text-sm">
            <p className="text-muted">Named in the brief: {competitors.join(", ")}. How often people brought them up unprompted:</p>
            <ul className="space-y-2">
              {d.competitorMentions.map((m) => (
                <li key={m.name}>
                  <strong>{m.name}</strong>: {m.mentions ? `${m.mentions} of ${d.reactions} reactions` : "not mentioned"}
                  {m.quotes.map((q, i) => <QuoteLine key={i} q={q} />)}
                </li>
              ))}
            </ul>
          </div>
        ) : <p className="text-sm text-muted">No competitors were named for this test.</p>}
        <p className="mt-3 text-xs text-faint">This test compared your own ads. For a head-to-head, add a competitor&apos;s ad as one of the options next time and it gets the same audience and scoring.</p>
      </Card>

      {/* 10. Follow-up answers */}
      {questionsRaw?.length ? (
        <Card title="Follow-up questions to the audience">
          <QuestionList questions={questionsRaw as unknown as QuestionRow[]} labelOf={labelOf} />
        </Card>
      ) : null}

      {/* 11. Method */}
      <Card title="How to read this report">
        <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted">
          <li>{d.people} simulated people from India&apos;s population data, matched to this audience. Every person saw every ad, so the ads are compared on the same crowd.</li>
          <li>Counts are what these simulated people said they would do. They predict the ranking of ads; they are not live click or sales numbers.</li>
          <li>&quot;How sure&quot; re-draws the audience 400 times and counts how often the winner stays first.</li>
          <li>Groups under 25 people and differences of one or two people can flip on a re-run.</li>
          <li>Topics are grouped from people&apos;s own words by keywords, so treat them as direction, not exact shares.</li>
        </ul>
      </Card>
    </div>
  );
}

function creativeLessons(results: ResultRow[], labelOf: (id: string) => string, formatOf: (id: string) => string, langOf: (id: string) => string | null, offerOf: (id: string) => string | null) {
  const out: string[] = [];
  const top = results[0];
  if (results.length < 2) return ["Only one ad was tested. Add variations to learn what changes the result."];
  const others = results.slice(1);
  const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const tl = langOf(top.option_id), tf = formatOf(top.option_id);
  if (tl && others.some((r) => langOf(r.option_id) && langOf(r.option_id) !== tl)) out.push(`The ${tl} ad won against ${[...new Set(others.map((r) => langOf(r.option_id)).filter((l) => l && l !== tl))].join(" and ")}. Test the same idea in both languages to check it's the language and not the idea.`);
  const fmt = (f: string) => (f === f.toUpperCase() ? f : f.toLowerCase());
  if (tf !== "–" && others.some((r) => formatOf(r.option_id) !== tf)) out.push(`Format: the ${fmt(tf)} beat the ${[...new Set(others.map((r) => formatOf(r.option_id)).filter((f) => f !== tf))].map(fmt).join(" and ")}. One test isn't proof; repeat it with another idea.`);
  const stopTop = Number(top.stop_rate), stopOthers = avg(others.map((r) => Number(r.stop_rate)));
  const cTop = Number(top.stop_rate) ? Number(top.click_rate) / Number(top.stop_rate) : 0;
  const cOthers = avg(others.map((r) => (Number(r.stop_rate) ? Number(r.click_rate) / Number(r.stop_rate) : 0)));
  if (stopTop < stopOthers && cTop > cOthers) out.push(`The winner didn't stop the most people (${pct(stopTop)} vs ${pct(stopOthers)} on average) but turned far more of them into clicks (${pct(cTop)} vs ${pct(cOthers)}). The message won, not the hook.`);
  else if (stopTop > stopOthers && cTop > cOthers) out.push(`The winner won on both: more people stopped (${pct(stopTop)} vs ${pct(stopOthers)}) and more of them clicked (${pct(cTop)} vs ${pct(cOthers)}).`);
  else if (stopTop > stopOthers) out.push(`The winner's edge is its hook: ${pct(stopTop)} stopped vs ${pct(stopOthers)}. Once stopped, people clicked at a similar rate.`);
  const offers = results.map((r) => offerOf(r.option_id)).filter(Boolean);
  if (offers.length >= 2 && offerOf(top.option_id)) out.push(`Offer that won: "${offerOf(top.option_id)}".`);
  const watchHigh = results.filter((r) => Number(r.watch_rate) / Math.max(Number(r.stop_rate), 0.0001) > 0.85 && Number(r.click_rate) < 0.02);
  if (watchHigh.length) out.push(`${watchHigh.map((r) => labelOf(r.option_id)).join(", ")}: people watched to the end but didn't click. The content is engaging; the reason to act (offer, proof, call to action) is missing.`);
  if (!out.length) out.push("The ads were close on every step. Try bigger differences (a new angle, offer or format) in the next test.");
  return out;
}

function SegmentTable({ dim, rows, results, labelOf }: { dim: string; rows: SegmentRow[]; results: ResultRow[]; labelOf: (id: string) => string }) {
  if (!rows.length) return null;
  const max = Math.max(0.0001, ...rows.flatMap((r) => Object.values(r.cells).map((c) => c.clicked / c.n)));
  return (
    <div className="mb-5 overflow-x-auto">
      <div className="eyebrow mb-1.5">{dim}</div>
      <table className="table min-w-[640px]">
        <thead>
          <tr><th className="w-48">Group</th><th className="text-right">People</th>{results.map((r) => <th key={r.option_id} className="max-w-[12rem] text-right"><span className="line-clamp-2 whitespace-normal text-right">#{r.rank} {labelOf(r.option_id)}</span></th>)}</tr>
        </thead>
        <tbody>
          {rows.map((s) => {
            const best = Object.entries(s.cells).sort((a, b) => b[1].clicked / b[1].n - a[1].clicked / a[1].n)[0]?.[0];
            const small = s.total < 25;
            return (
              <tr key={s.value} className={small ? "opacity-50" : ""}>
                <td className="whitespace-nowrap">{s.value}</td>
                <td className="text-right tabular-nums">{s.total}</td>
                {results.map((r) => {
                  const c = s.cells[r.option_id];
                  if (!c) return <td key={r.option_id} className="text-right text-faint">–</td>;
                  const rate = c.clicked / c.n;
                  return (
                    <td key={r.option_id} className="whitespace-nowrap text-right tabular-nums" style={{ background: `rgb(16 185 129 / ${(rate / max) * 0.35})` }}>
                      <span className={best === r.option_id && c.clicked ? "font-semibold" : ""}>{pct1(rate)}</span>
                      <span className="ml-1 text-xs text-faint">{c.clicked}/{c.n}</span>
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Tile({ label, value, hint, small }: { label: string; value: string; hint?: string; small?: boolean }) {
  return (
    <div className="rounded-2xl border border-line p-4">
      <div className="text-xs text-muted">{label}</div>
      <div className={small ? "mt-1.5 line-clamp-2 text-[15px] font-semibold leading-snug" : "mt-1 text-2xl font-semibold tabular-nums"} title={value}>{value}</div>
      {hint ? <div className="mt-1 truncate text-xs text-faint" title={hint}>{hint}</div> : null}
    </div>
  );
}
function MiniStat({ label, value, sub, strong }: { label: string; value: string; sub: string; strong?: boolean }) {
  return (
    <div className="rounded-xl border border-line px-2 py-2">
      <div className="text-[11px] text-muted">{label}</div>
      <div className={`text-lg font-semibold tabular-nums ${strong ? "text-emerald-400" : ""}`}>{value}</div>
      <div className="text-[11px] tabular-nums text-faint">{sub}</div>
    </div>
  );
}
function Fact({ label, value }: { label: string; value: string }) {
  return <div><div className="text-xs text-muted">{label}</div><div className="mt-0.5">{value}</div></div>;
}
function TooFew({ v }: { v: number }) {
  return <td className="whitespace-nowrap text-right text-xs text-faint" title="Too few people reached this step to compare the ads">too few ({v})</td>;
}
function Num({ v, of, strong }: { v: number; of?: number; strong?: boolean }) {
  return <td className={`whitespace-nowrap text-right tabular-nums ${strong ? "font-semibold" : ""}`}>{v}{of ? <span className="ml-1 text-xs font-normal text-faint">{Math.round((v / of) * 100)}%</span> : null}</td>;
}
function Action({ tone, title, items, empty }: { tone: "good" | "bad" | "info"; title: string; items: { text: string; href?: string; cta?: string }[]; empty?: string }) {
  const border = tone === "good" ? "border-emerald-400/40" : tone === "bad" ? "border-rose-400/40" : "border-sky-400/40";
  return (
    <div className={`rounded-2xl border p-4 ${border}`}>
      <div className="mb-2 flex items-center gap-2 text-sm font-semibold"><span className={`h-2 w-2 rounded-full ${DOT[tone]}`} />{title}</div>
      {items.length ? (
        <ul className="space-y-2.5 text-sm">
          {items.map((t, i) => (
            <li key={i}>
              <div>{t.text}</div>
              {t.href ? <Link href={t.href} className="mt-1.5 inline-flex h-8 items-center rounded-lg border border-line-strong px-2.5 text-xs font-medium hover:bg-stone-100">{t.cta} →</Link> : null}
            </li>
          ))}
        </ul>
      ) : <p className="text-sm text-muted">{empty}</p>}
    </div>
  );
}
function List({ title, tone, items, quotes, empty }: { title: string; tone: "good" | "bad"; items: string[]; quotes: Quote[]; empty: string }) {
  return (
    <div>
      <div className="mb-2 flex items-center gap-2 text-sm font-semibold"><span className={`h-2 w-2 rounded-full ${DOT[tone]}`} />{title}</div>
      {items.length ? <ul className="mb-2 list-disc space-y-1 pl-5 text-sm">{items.map((t, i) => <li key={i}>{t}</li>)}</ul> : null}
      {quotes.length ? quotes.map((q, i) => <QuoteLine key={i} q={q} />) : !items.length ? <p className="text-sm text-muted">{empty}</p> : null}
    </div>
  );
}
function QuoteLine({ q }: { q: Quote }) {
  return (
    <figure className="mt-2 border-l-2 border-line pl-3 text-sm">
      <blockquote>&ldquo;{q.text}&rdquo;</blockquote>
      <figcaption className="mt-0.5 text-xs text-faint">{q.who}</figcaption>
    </figure>
  );
}
