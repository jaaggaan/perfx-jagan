import { PerfXWordmark } from "@/components/wordmark";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { createAdminClient } from "@/lib/supabase/admin";
import { signedUrlsAdmin } from "@/lib/thumbs";
import { AudienceSummary, DetailTable, PickComparison, QuestionList, RankedGrid, ScoringNote, StageWinners, type QuestionRow, type ResultRow } from "@/components/results-view";
import { PrintButton } from "@/components/share-tools";
import { DemoBanner, date } from "@/components/ui";
import { GOALS, type GoalKey } from "@/lib/config";

export const metadata: Metadata = { title: "PerfX result", robots: { index: false, follow: false } };

/** Public read-only result. Access = knowing the share token; the owner can turn the link off any time. */
export default async function SharedResult({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[A-Za-z0-9_-]{20,40}$/.test(token)) notFound();
  const db = createAdminClient();
  const { data: sim } = await db
    .from("simulations")
    .select("id, name, goal, status, is_demo, created_at, share_expires_at, blind_pick_option_id, blind_pick_at, scoring_version, campaign_type, target, audience_mix, agents_per_run, sample_size, matched_count, generated_count, brands(name)")
    .eq("share_token", token)
    .maybeSingle();
  if (!sim || !["done", "capped"].includes(sim.status)) notFound();
  if (!sim.share_expires_at || new Date(sim.share_expires_at) < new Date()) notFound(); // expired links show nothing

  const [{ data: options }, { data: resultsRaw }, { data: questionsRaw }] = await Promise.all([
    db.from("simulation_options").select("id, label, creatives(file_path, kind, name)").eq("simulation_id", sim.id),
    db.from("sim_results").select("*").eq("simulation_id", sim.id).order("rank"),
    db.from("sim_questions").select("id, question, option_id, answers, summary, created_at").eq("simulation_id", sim.id).order("created_at", { ascending: false }),
  ]);
  const results = (resultsRaw ?? []) as unknown as ResultRow[];
  const questions = (questionsRaw ?? []) as unknown as QuestionRow[];
  type C = { file_path: string | null; kind: string; name: string } | null;
  const urls = await signedUrlsAdmin((options ?? []).map((o) => (o.creatives as unknown as C)?.file_path));
  const optionById = new Map((options ?? []).map((o) => [o.id, o]));
  const labelOf = (id: string) => optionById.get(id)?.label ?? "Option";
  const thumbOf = (id: string) => {
    const c = optionById.get(id)?.creatives as unknown as C;
    return { url: c?.file_path ? urls.get(c.file_path) : undefined, kind: c?.kind ?? "image", name: c?.name ?? "" };
  };
  const brandName = (sim.brands as unknown as { name: string } | null)?.name;

  return (
    <div className="relative min-h-screen">
    <div className="aurora print:hidden" aria-hidden="true" />
    <header className="relative z-10 flex h-16 items-center gap-3 border-b border-line px-8 print:hidden">
      <PerfXWordmark height={34} />
      <span className="rounded-full border border-line px-2.5 py-0.5 text-xs text-stone-600">Shared report · read only</span>
      {sim.share_expires_at ? <span className="ml-auto text-[13px] text-stone-400">Link expires {date(sim.share_expires_at)}</span> : null}
    </header>
    <main className="relative z-10 mx-auto max-w-6xl space-y-6 px-6 py-10 print:px-0">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="eyebrow mb-2">{brandName ? `${brandName} · ` : ""}simulated audience test</div>
          <h1 className="text-4xl font-semibold tracking-[-0.035em]">{sim.name}</h1>
          <p className="mt-2 text-[15px] text-stone-500">{GOALS[sim.goal as GoalKey]} · {results.length} ads · {date(sim.created_at)}</p>
        </div>
        <PrintButton />
      </header>
      {sim.is_demo ? <DemoBanner /> : null}
      <div className="glass rounded-2xl p-5"><AudienceSummary sim={sim} /></div>
      <section className="space-y-3">
        <PickComparison results={results} labelOf={labelOf} blindPickId={sim.blind_pick_option_id} blindPickSkipped={!sim.blind_pick_option_id} />
      </section>
      <section className="space-y-3">
        <StageWinners results={results} labelOf={labelOf} />
      </section>
      <section className="space-y-4">
        <ScoringNote goal={sim.goal} />
        <RankedGrid results={results} goal={sim.goal} labelOf={labelOf} thumbOf={thumbOf} blindPickId={sim.blind_pick_option_id} />
        <DetailTable results={results} labelOf={labelOf} />
      </section>
      {questions.length ? (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold">Follow-up questions to the audience</h2>
          <QuestionList questions={questions} labelOf={labelOf} />
        </section>
      ) : null}
      <footer className="border-t border-line pt-4 text-xs text-stone-400">Simulated predictions, not live campaign results. Made with PerfX.</footer>
    </main>
    </div>
  );
}
