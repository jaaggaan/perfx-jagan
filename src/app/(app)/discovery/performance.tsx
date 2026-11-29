import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { rollUp, totals, resultLabel, type PastRow, type PerfItem } from "@/lib/performance";
import { signedUrls } from "@/lib/thumbs";
import { analyseMyAds } from "@/app/actions/insights";
import { addHypothesis } from "@/app/actions/misc";
import { Badge, BarList, Button, Card, EmptyState, LinkButton, Stat, Tabs } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { Thumb } from "@/components/thumb";

type Level = "campaign" | "adset" | "ad";
const SORTS = { spend: "Spend", results: "Results", cpr: "Cost / result", ctr: "CTR", roas: "ROAS" } as const;
type Sort = keyof typeof SORTS;
const MIN_SPEND = 2000; // 🔴 below this a line is too small to call a winner or loser

const inr = (x: number | null) => (x === null ? "–" : `₹${Math.round(x).toLocaleString("en-IN")}`);
const num = (x: number | null) => (x === null ? "–" : Math.round(x).toLocaleString("en-IN"));

type Insight = {
  headline?: string;
  findings?: { title: string; stat?: string; detail: string; confidence?: string }[];
  winners?: { name: string; why: string }[];
  losers?: { name: string; why: string }[];
  recommendations?: string[];
  tests?: string[];
};

function sortItems(items: PerfItem[], sort: Sort) {
  const v = (x: PerfItem) => (sort === "spend" ? x.spend : sort === "results" ? x.results : sort === "ctr" ? x.ctr : sort === "roas" ? x.roas : x.cpr);
  return [...items].sort((a, b) => {
    const av = v(a), bv = v(b);
    if (av === null && bv === null) return 0;
    if (av === null) return 1;
    if (bv === null) return -1;
    return sort === "cpr" ? av - bv : bv - av; // lower cost per result is better
  });
}

export async function PastPerformance({ brandId, level, sort, error }: { brandId: string; level: Level; sort: Sort; error?: string }) {
  const supabase = await createClient();
  const [{ data }, { data: insight }] = await Promise.all([
    supabase
      .from("past_ads")
      .select("level, ad_name, adset_name, campaign_name, spend_inr, impressions, clicks, ctr, results, result_type, purchases, roas, cpa_inr, start_date, end_date, creative_id")
      .eq("brand_id", brandId)
      .limit(5000),
    supabase.from("brand_insights").select("content, created_at").eq("brand_id", brandId).order("created_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  const rows = (data ?? []) as PastRow[];
  if (!rows.length)
    return (
      <EmptyState title="No past ads yet" action={<LinkButton href="/brand?tab=data">Add past ads</LinkButton>}>
        Pull them straight from Meta or drop any Ads Manager export on the Brand page. Then you see every campaign, ad set and ad here.
      </EmptyState>
    );

  const levels = { campaign: rollUp(rows, "campaign"), adset: rollUp(rows, "adset"), ad: rollUp(rows, "ad") };
  const base = levels.campaign.length ? levels.campaign : levels.adset.length ? levels.adset : levels.ad;
  const t = totals(base);
  const types = [...new Set(base.map((x) => resultLabel(x.resultType)))];
  const mixed = types.length > 1;
  const from = rows.map((r) => r.start_date).filter(Boolean).sort()[0];
  const to = rows.map((r) => r.end_date).filter(Boolean).sort().at(-1);

  const shown = levels[level].length ? level : (Object.keys(levels) as Level[]).find((k) => levels[k].length)!;
  const items = sortItems(levels[shown], sort);
  const sized = levels[shown].filter((x) => x.spend >= MIN_SPEND && x.results > 0);
  const best = sortItems(sized, "cpr").slice(0, 5);
  const worst = sortItems(sized, "cpr").reverse().slice(0, 5);

  const thumbs = new Map<string, { url?: string; kind: string }>();
  if (shown === "ad") {
    const ids = [...new Set(items.map((x) => x.creativeId).filter((x): x is string => !!x))];
    if (ids.length) {
      const { data: cs } = await supabase.from("creatives").select("id, kind, file_path").in("id", ids);
      const urls = await signedUrls((cs ?? []).map((c) => c.file_path));
      for (const c of cs ?? []) thumbs.set(c.id, { url: c.file_path ? urls.get(c.file_path) : undefined, kind: c.kind });
    }
  }

  const ins = (insight?.content ?? null) as Insight | null;
  // Numbers for a named line come from the data, not the AI text
  const all = [...levels.ad, ...levels.adset, ...levels.campaign];
  const norm = (x: string) => x.toLowerCase().replace(/\s+/g, " ").trim();
  const findItem = (raw: string) => {
    const m = raw.match(/^(.*?)\s*\(in (.*)\)\s*$/);
    const name = norm(m ? m[1] : raw);
    const parent = m ? norm(m[2]) : null;
    return all.find((x) => norm(x.name) === name && (!parent || norm(x.parent ?? "") === parent)) ?? all.find((x) => norm(x.name) === name) ?? null;
  };
  const href = (p: Partial<{ level: Level; sort: Sort }>) => `/discovery?tab=performance&level=${p.level ?? shown}&sort=${p.sort ?? sort}`;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Spend" value={inr(t.spend)} hint={from && to ? `${from} → ${to}` : undefined} />
        <Stat label={mixed ? "Results (mixed types)" : `Total ${types[0]}`} value={num(t.results)} hint={mixed ? types.join(", ") : undefined} />
        <Stat label="Cost per result" value={inr(t.cpr)} hint={mixed ? "Mixed result types: compare within a type" : undefined} />
        <Stat label="CTR (link)" value={t.ctr === null ? "–" : `${t.ctr.toFixed(2)}%`} hint={`${num(t.impressions)} impressions`} />
      </div>

      <section id="analysis" className="glass relative overflow-hidden rounded-2xl p-6">
        <div className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-[radial-gradient(circle,rgba(124,92,255,0.16),transparent_65%)]" aria-hidden="true" />
        <div className="flex flex-wrap items-start gap-4">
          <div className="min-w-0 flex-1">
            <div className="eyebrow">What your ads tell us</div>
            <p className="mt-2 text-lg font-semibold leading-snug tracking-[-0.01em]">
              {ins?.headline ?? "Let PerfX read every campaign, ad set and ad and tell you what worked and why."}
            </p>
            {insight ? <p className="mt-1 text-xs text-faint">Analysed {new Date(insight.created_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</p> : null}
            {error ? <p className="mt-2 text-sm text-red-600">{error === "no_data" ? "Add past ads first." : "The analysis didn't finish. Please try again."}</p> : null}
          </div>
          <form action={analyseMyAds}>
            <SubmitButton pending="Reading your ads…">{ins ? "Analyse again" : "Analyse my ads"}</SubmitButton>
          </form>
        </div>

        {ins ? (
          <div className="mt-6 space-y-7">
            {ins.findings?.length ? (
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {ins.findings.map((f, i) => (
                  <div key={i} className="flex flex-col rounded-2xl border border-line p-4">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-[14px] font-semibold leading-snug">{f.title}</h3>
                      {f.confidence ? <Badge tone={f.confidence === "high" ? "green" : f.confidence === "low" ? "gray" : "indigo"}>{f.confidence}</Badge> : null}
                    </div>
                    {f.stat ? <div className="mt-2 text-2xl font-semibold tabular-nums tracking-[-0.02em]">{f.stat}</div> : null}
                    <p className="mt-1.5 line-clamp-3 text-[13px] leading-relaxed text-muted" title={f.detail}>{f.detail}</p>
                  </div>
                ))}
              </div>
            ) : null}

            <div className="grid gap-5 lg:grid-cols-2">
              <AdList title="Worked" tone="good" list={ins.winners ?? []} find={findItem} />
              <AdList title="Didn't work" tone="bad" list={ins.losers ?? []} find={findItem} />
            </div>

            <div className="grid gap-5 lg:grid-cols-2">
              <div>
                <div className="eyebrow mb-2">Do next</div>
                <div className="grid gap-2">
                  {(ins.recommendations ?? []).map((r, i) => (
                    <div key={i} className="flex items-start gap-3 rounded-xl border border-line p-3">
                      <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-indigo-500/15 text-xs font-semibold text-indigo-300">{i + 1}</span>
                      <span className="line-clamp-2 text-[13px] leading-relaxed" title={r}>{r}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div>
                <div className="eyebrow mb-2">Worth testing</div>
                <div className="grid gap-2">
                  {(ins.tests ?? []).map((x, i) => (
                    <div key={i} className="flex items-center gap-3 rounded-xl border border-line p-3">
                      <span className="text-sky-400" aria-hidden="true">⚗</span>
                      <span className="line-clamp-2 min-w-0 flex-1 text-[13px] leading-relaxed" title={x}>{x}</span>
                      <form action={addHypothesis}>
                        <input type="hidden" name="text" value={x} />
                        <button className="h-8 whitespace-nowrap rounded-lg border border-line-strong px-3 text-xs font-medium hover:bg-stone-100">+ Idea</button>
                      </form>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        ) : null}
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        <Card title={`Cheapest ${shown === "adset" ? "ad sets" : shown + "s"} per result`}>
          {best.length ? <BarList rows={best.map((x) => ({ label: x.name, value: x.cpr ?? 0, note: `${num(x.results)} ${resultLabel(x.resultType)}` }))} format={(v) => inr(v)} /> : <p className="text-sm text-faint">Not enough spend per line yet (needs ₹{MIN_SPEND.toLocaleString("en-IN")}+).</p>}
        </Card>
        <Card title="Most expensive per result">
          {worst.length ? <BarList rows={worst.map((x) => ({ label: x.name, value: x.cpr ?? 0, note: `${num(x.results)} ${resultLabel(x.resultType)}` }))} format={(v) => inr(v)} /> : <p className="text-sm text-faint">Not enough spend per line yet.</p>}
        </Card>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Tabs
          active={shown}
          tabs={[
            { key: "campaign", label: "Campaigns", href: href({ level: "campaign" }), count: levels.campaign.length },
            { key: "adset", label: "Ad sets", href: href({ level: "adset" }), count: levels.adset.length },
            { key: "ad", label: "Ads", href: href({ level: "ad" }), count: levels.ad.length },
          ]}
        />
        <span className="ml-auto text-xs text-faint">Sort by</span>
        <div className="flex flex-wrap gap-1">
          {(Object.keys(SORTS) as Sort[]).map((k) => (
            <Link key={k} href={href({ sort: k })} className={`rounded-lg px-2.5 py-1 text-xs ${k === sort ? "bg-indigo-600 font-semibold text-ink" : "text-muted hover:text-fg"}`}>{SORTS[k]}</Link>
          ))}
        </div>
      </div>

      <div className="glass overflow-x-auto rounded-2xl">
        <table className="table w-full min-w-[820px]">
          <thead>
            <tr>
              <th className="text-left">{shown === "campaign" ? "Campaign" : shown === "adset" ? "Ad set" : "Ad"}</th>
              <th className="text-right">Spend</th>
              <th className="text-right">Impr.</th>
              <th className="text-right">CTR</th>
              <th className="text-right">Results</th>
              <th className="text-right">₹ / result</th>
              <th className="text-right">ROAS</th>
              <th className="text-left">Dates</th>
            </tr>
          </thead>
          <tbody>
            {items.slice(0, 200).map((x) => {
              const th = x.creativeId ? thumbs.get(x.creativeId) : undefined;
              const small = x.spend < MIN_SPEND;
              return (
                <tr key={x.key} className={small ? "opacity-60" : ""}>
                  <td>
                    <div className="flex items-center gap-3">
                      {shown === "ad" ? (th ? <Thumb url={th.url} kind={th.kind} name={x.name} size="sm" /> : <Thumb kind="image" name={x.name} size="sm" />) : null}
                      <div className="min-w-0">
                        <div className="max-w-[340px] truncate font-medium">{x.name}</div>
                        {x.parent ? <div className="max-w-[340px] truncate text-xs text-faint">{x.parent}</div> : null}
                      </div>
                    </div>
                  </td>
                  <td className="text-right tabular-nums">{inr(x.spend)}</td>
                  <td className="text-right tabular-nums">{num(x.impressions || null)}</td>
                  <td className="text-right tabular-nums">{x.ctr === null ? "–" : `${x.ctr.toFixed(2)}%`}</td>
                  <td className="text-right tabular-nums">{x.results ? <>{num(x.results)} <span className="text-xs text-faint">{resultLabel(x.resultType)}</span></> : "–"}</td>
                  <td className="text-right tabular-nums">{inr(x.cpr)}</td>
                  <td className="text-right tabular-nums">{x.roas === null ? "–" : `${x.roas.toFixed(2)}×`}</td>
                  <td className="whitespace-nowrap text-xs text-faint">{x.from ?? "?"} → {x.to ?? "?"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {items.length > 200 ? <p className="px-5 py-3 text-xs text-faint">Showing 200 of {items.length}.</p> : null}
      </div>
      <p className="text-xs text-faint">Faded rows spent under ₹{MIN_SPEND.toLocaleString("en-IN")}: too little to judge.</p>
    </div>
  );
}

function AdList({ title, tone, list, find }: { title: string; tone: "good" | "bad"; list: { name: string; why: string }[]; find: (n: string) => PerfItem | null }) {
  if (!list.length) return null;
  const color = tone === "good" ? "text-emerald-400" : "text-rose-400";
  const ring = tone === "good" ? "border-emerald-400/30" : "border-rose-400/30";
  return (
    <div>
      <div className="eyebrow mb-2 flex items-center gap-2"><span className={`h-2 w-2 rounded-full ${tone === "good" ? "bg-emerald-400" : "bg-rose-400"}`} />{title}</div>
      <div className="grid gap-2">
        {list.map((w, i) => {
          const it = find(w.name);
          const label = w.name.replace(/\s*\(in .*\)\s*$/, "");
          return (
            <div key={i} className={`rounded-xl border p-3 ${ring}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className={`truncate text-[14px] font-semibold ${color}`} title={w.name}>{label}</div>
                  {it?.parent ? <div className="truncate text-[11px] text-faint">in {it.parent}</div> : null}
                </div>
                {it?.roas !== null && it?.roas !== undefined ? (
                  <div className="shrink-0 text-right">
                    <div className={`text-xl font-semibold tabular-nums ${color}`}>{it.roas.toFixed(2)}×</div>
                    <div className="text-[11px] text-faint">ROAS</div>
                  </div>
                ) : null}
              </div>
              {it ? (
                <div className="mt-2 flex flex-wrap gap-1.5 text-[11px]">
                  {it.cpr !== null ? <Chip>₹{Math.round(it.cpr).toLocaleString("en-IN")} / {resultLabel(it.resultType).replace(/s$/, "")}</Chip> : null}
                  <Chip>₹{Math.round(it.spend).toLocaleString("en-IN")} spent</Chip>
                  {it.ctr !== null ? <Chip>CTR {it.ctr.toFixed(2)}%</Chip> : null}
                </div>
              ) : null}
              <p className="mt-2 line-clamp-2 text-[12.5px] text-muted" title={w.why}>{w.why}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Chip({ children }: { children: React.ReactNode }) {
  return <span className="whitespace-nowrap rounded-full border border-line px-2 py-0.5 tabular-nums text-muted">{children}</span>;
}
