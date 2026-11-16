import Link from "next/link";
import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { requireBrand } from "@/lib/context";
import { createClient } from "@/lib/supabase/server";
import { getBrief, type BriefKind } from "@/lib/brief";
import { counts } from "@/lib/report";
import { describeTarget, type Target } from "@/lib/engine/audience";
import type { ResultRow } from "@/components/results-view";
import { requestProduction } from "@/app/actions/brief";
import { PrintButton } from "@/components/share-tools";
import { Card, LinkButton, PageHeader } from "@/components/ui";

export const maxDuration = 60;

const KINDS: Record<BriefKind, string> = { variations: "3 variations of the winner", fix: "A fixed version", new_angle: "New angles" };

export default async function BriefPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { id } = await params;
  const sp = await searchParams;
  const kind = (["variations", "fix", "new_angle"].includes(sp.kind ?? "") ? sp.kind : "variations") as BriefKind;
  const ctx = await requireBrand();
  const supabase = await createClient();
  const { data: sim } = await supabase.from("simulations").select("*").eq("id", id).eq("brand_id", ctx.brand.id).maybeSingle();
  if (!sim) notFound();
  if (!sim.blind_pick_at) redirect(`/simulations/${id}`);
  const [{ data: options }, { data: rs }] = await Promise.all([
    supabase.from("simulation_options").select("id, label, description, headline, primary_text, offer, language, format, tags").eq("simulation_id", id),
    supabase.from("sim_results").select("*").eq("simulation_id", id).order("rank"),
  ]);
  const results = (rs ?? []) as unknown as ResultRow[];
  const opt = new Map((options ?? []).map((o) => [o.id, o]));
  const own = results.filter((r) => ((opt.get(r.option_id)?.tags ?? {}) as Record<string, unknown>).competitor !== true);
  const optionId = kind === "new_angle" ? null : sp.option && opt.has(sp.option) ? sp.option : own[0]?.option_id ?? null;

  const adFacts = (r: ResultRow) => {
    const o = opt.get(r.option_id);
    const c = counts(r);
    const d = r.diagnosis;
    return [
      `Ad "${o?.label}" (rank #${r.rank} of ${results.length}${((o?.tags ?? {}) as Record<string, unknown>).competitor ? ", competitor's ad" : ""})`,
      `Format ${o?.format ?? "?"} · language ${o?.language ?? "?"}${o?.offer ? ` · offer ${o.offer}` : ""}${o?.headline ? ` · headline "${o.headline}"` : ""}`,
      o?.description ? `Shows: ${o.description}` : null,
      `Of ${c.n} people: ${c.stopped} stopped, ${c.watched} kept watching, ${c.clicked} would click, ${c.bought} would buy`,
      d?.won_because?.length ? `Worked: ${d.won_because.join("; ")}` : null,
      d?.lost_because?.length ? `Didn't work: ${d.lost_because.join("; ")}` : null,
      d?.fix ? `Suggested fix: ${d.fix}` : null,
    ].filter(Boolean).join("\n");
  };
  const facts = [
    `Brand: ${ctx.brand.name} (${ctx.brand.category ?? "category not given"})`,
    `Audience: ${describeTarget((sim.target ?? {}) as Target) || "brand's customer"}`,
    optionId ? adFacts(results.find((r) => r.option_id === optionId)!) : results.map(adFacts).join("\n\n"),
    optionId && results.length > 1 ? `For comparison, the other ads:\n${results.filter((r) => r.option_id !== optionId).map((r) => `- "${opt.get(r.option_id)?.label}": ${counts(r).clicked} of ${counts(r).n} would click`).join("\n")}` : null,
  ].filter(Boolean).join("\n\n");

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={<Link href={`/simulations/${id}/report`} className="hover:text-fg">← Detailed report · {sim.name}</Link>}
        title={`Creative brief: ${KINDS[kind]}`}
        subtitle={optionId ? `Based on "${opt.get(optionId)?.label}" and what the audience said` : "Based on what the audience said about every ad"}
        actions={<PrintButton />}
      />
      {!sp.requested && ((sim.report_ai ?? {}) as { requests?: Record<string, string> }).requests?.[`${kind}:${optionId ?? "all"}`] ? (
        <p className="rounded-2xl border border-amber-400/40 bg-amber-400/5 px-4 py-3 text-sm">You asked our team to make these ads. We&apos;ll reply by email with timelines and a quote.</p>
      ) : null}
      {sp.requested ? (
        <p className="rounded-2xl border border-emerald-400/40 bg-emerald-400/5 px-4 py-3 text-sm">Request sent. Our team will reply by email with timelines and a quote.</p>
      ) : null}
      <Suspense fallback={<Card><p className="animate-pulse text-sm text-muted">Writing the brief from your results…</p></Card>}>
        <BriefBody simId={id} kind={kind} optionId={optionId} facts={facts} audience={describeTarget((sim.target ?? {}) as Target) || "The brand's customer"} />
      </Suspense>
      <Card title="Who makes it?" className="print:hidden">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-line p-4">
            <div className="font-semibold">Your designer</div>
            <p className="mt-1 text-sm text-muted">Share this page or download it as a PDF. Then upload the new ads and test them again.</p>
            <div className="mt-3 flex gap-2"><PrintButton /><LinkButton href="/creative" variant="secondary">Upload ads</LinkButton></div>
          </div>
          <form action={requestProduction} className="rounded-2xl border border-indigo-400/40 bg-indigo-400/5 p-4">
            <input type="hidden" name="simulation_id" value={id} />
            <input type="hidden" name="kind" value={kind} />
            <input type="hidden" name="option" value={optionId ?? ""} />
            <div className="font-semibold">Get it made by our team</div>
            <p className="mt-1 text-sm text-muted">Our in-house production team makes these ads, ready to test. We&apos;ll reply with timelines and a quote.</p>
            <input name="note" className="input mt-3" placeholder="Anything we should know (optional)" />
            <button className="btn-primary mt-3 rounded-xl px-4 py-2 text-sm font-semibold">Request production</button>
          </form>
        </div>
      </Card>
    </div>
  );
}

async function BriefBody({ simId, kind, optionId, facts, audience }: { simId: string; kind: BriefKind; optionId: string | null; facts: string; audience: string }) {
  const b = await getBrief(simId, kind, optionId, facts).catch(() => null);
  if (b && (!Array.isArray(b.concepts) || !Array.isArray(b.keep))) return <Card><p className="text-sm text-muted">The brief came back incomplete. Refresh the page to try again.</p></Card>;
  if (!b) return <Card><p className="text-sm text-muted">The brief couldn&apos;t be written just now. Refresh the page to try again.</p></Card>;
  const List = ({ title, items, tone }: { title: string; items: string[]; tone: string }) =>
    items.length ? (
      <div>
        <div className="eyebrow mb-2 flex items-center gap-2"><span className={`h-2 w-2 rounded-full ${tone}`} />{title}</div>
        <ul className="list-disc space-y-1 pl-5 text-sm">{items.map((x, i) => <li key={i}>{x}</li>)}</ul>
      </div>
    ) : null;
  return (
    <>
      <Card title={b.title}>
        <div className="grid gap-5 md:grid-cols-2">
          <div><div className="eyebrow mb-1">Objective</div><p className="text-[15px]">{b.objective}</p></div>
          <div><div className="eyebrow mb-1">Who it&apos;s for</div><p className="text-[15px]">{b.audience?.trim() || audience}</p></div>
          <List title="Keep" items={b.keep} tone="bg-emerald-400" />
          <List title="Change" items={b.change} tone="bg-sky-400" />
        </div>
      </Card>
      <div className="grid gap-4 lg:grid-cols-3">
        {b.concepts.map((c, i) => (
          <Card key={i} title={<span>Concept {i + 1}: {c.name}</span>}>
            <dl className="space-y-2.5 text-sm">
              {[
                ["Hook (first 3 seconds)", c.hook],
                ["Visual", c.visual],
                ["On-screen text", c.on_screen_text],
                ["Caption", c.caption],
                ["Call to action", c.cta],
                ["Format · language", `${c.format} · ${c.language}`],
              ].map(([k, v]) => (
                <div key={k}><dt className="text-xs text-faint">{k}</dt><dd className="mt-0.5">{v}</dd></div>
              ))}
            </dl>
          </Card>
        ))}
      </div>
      <Card>
        <div className="grid gap-5 md:grid-cols-2">
          <List title="Don't" items={b.dont} tone="bg-rose-400" />
          <List title="Why (from the test)" items={b.evidence} tone="bg-indigo-400" />
        </div>
      </Card>
    </>
  );
}
