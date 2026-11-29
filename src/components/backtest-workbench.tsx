import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import type { AppContext } from "@/lib/context";
import { importPastAds, rematchPastAds } from "@/app/actions/brand";
import { startBacktestV2 } from "@/app/actions/backtest";
import { UploadCreative } from "@/components/upload-creative";
import { BacktestGuide } from "@/components/backtest-guide";
import { Badge, Button, Card, Field, date, inr } from "@/components/ui";
import { loadBacktestAds } from "@/lib/backtest-data";
import { GROUPINGS, KPIS, MIN_DELIVERY, compareGroup, groupingOf, ineligibleReason, kpiValue, scoreFromMeta, type BacktestMeta, type Grouping, type Kpi } from "@/lib/backtest";
import { CAMPAIGN_TYPES, OPTIONS_MAX, PRESETS } from "@/lib/config";

function levelText(levels: string | undefined) {
  const names: Record<string, string> = { ad: "ad", adset: "ad set", campaign: "campaign" };
  return (levels ?? "").split(",").filter(Boolean).map((x) => { const [l, n] = x.split(":"); return `${n} ${names[l] ?? l}-level`; }).join(", ") || "level unknown";
}

/** ₹ per AI call with images/frames: ₹0.05 measured on text ads × 1.5 for images 🔴 (B10 still to measure). */
const INR_PER_CALL = 0.075;

/**
 * Back-test workbench (29 Nov 2026), admin only. Works on the brand selected in the top bar:
 * 1 upload the brand's past creatives · 2 upload the Ads Manager export · 3 check the data and run.
 */
export async function BacktestWorkbench({ ctx, sp }: { ctx: AppContext; sp: Record<string, string | undefined> }) {
  const brand = ctx.brand;
  if (!brand)
    return (
      <Card title="Back-test">
        <p className="text-sm text-muted">Create or pick a brand first (top bar). Each back-test runs on one brand&apos;s past ads.</p>
        <Link href="/brand?new=1" className="mt-3 inline-block text-sm text-indigo-700 underline">+ New brand</Link>
      </Card>
    );

  const db = createAdminClient();
  const kpi: Kpi = sp.kpi && sp.kpi in KPIS ? (sp.kpi as Kpi) : "ctr";
  const grouping: Grouping = sp.grouping === "campaign" ? "campaign" : "adset";
  const [ads, { count: creativeCount }, { data: tests }] = await Promise.all([
    loadBacktestAds(brand.id),
    db.from("creatives").select("id", { count: "exact", head: true }).eq("brand_id", brand.id).neq("status", "competitor"),
    db.from("simulations").select("id, name, status, created_at, backtest").eq("brand_id", brand.id).eq("goal", "backtest").order("created_at", { ascending: false }),
  ]);

  // Group by ad set (or campaign); work out what can be scored
  const hasCampaign = ads.some((a) => a.campaign);
  const groups = new Map<string, (typeof ads[number] & { why: string | null })[]>();
  for (const a of ads) {
    const key = compareGroup(a, grouping);
    groups.set(key, [...(groups.get(key) ?? []), { ...a, why: ineligibleReason(a, kpi, Boolean(a.creativeId)) }]);
  }
  const groupList = [...groups.entries()]
    .map(([name, list]) => ({ name, list: list.sort((x, y) => (kpiValue(y, kpi) ?? -1) - (kpiValue(x, kpi) ?? -1)), ok: list.filter((a) => !a.why) }))
    .sort((a, b) => b.ok.length - a.ok.length || a.name.localeCompare(b.name));
  const usable = groupList.filter((g) => g.ok.length >= 2);
  const usableAds = usable.reduce((s, g) => s + g.ok.length, 0);
  const pairsMax = usable.reduce((s, g) => s + (g.ok.length * (g.ok.length - 1)) / 2, 0);
  const matched = ads.filter((a) => a.creativeId).length;

  // Past back-tests on this brand, with their headline score
  const scored = await Promise.all(
    (tests ?? []).map(async (t) => {
      const meta = t.backtest as BacktestMeta | null;
      if (!meta?.groups || !["done", "capped"].includes(t.status)) return { t, px: null };
      const [{ data: options }, { data: results }] = await Promise.all([
        db.from("simulation_options").select("id, past_ad_id").eq("simulation_id", t.id),
        db.from("sim_results").select("option_id, score").eq("simulation_id", t.id),
      ]);
      const s = scoreFromMeta(meta, options ?? [], results ?? []);
      return { t, px: s.byPredictor.perfx, ai: s.byPredictor.plain_ai };
    }),
  );
  const fmt = (x: number | null | undefined) => (x === null || x === undefined ? "–" : `${Math.round(x * 100)}%`);

  return (
    <div className="space-y-6">
      {sp.bt_error ? <p role="alert" className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900"><strong>Couldn&apos;t start.</strong> {sp.bt_error}</p> : null}
      {sp.import_error ? <p role="alert" className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900"><strong>Import didn&apos;t work.</strong> {sp.import_error}</p> : null}
      {sp.imported ? (
        /ad:/.test(sp.levels ?? "") ? (
          <p role="status" className="rounded-2xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">Imported {Number(sp.imported).toLocaleString("en-IN")} rows ({levelText(sp.levels)}){sp.skipped ? ` · skipped: ${sp.skipped}` : ""}.</p>
        ) : (
          <p role="alert" className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            <strong>Imported {Number(sp.imported).toLocaleString("en-IN")} rows, but none are single ads</strong> ({levelText(sp.levels)}). The file has no &quot;Ad name&quot; column, so it can&apos;t be back-tested.
            Export again from Ads Manager&apos;s <strong>Ads</strong> tab (not Campaigns or Ad sets), with the &quot;Ad set name&quot; column, and import that file with &quot;Replace earlier uploads&quot; ticked.
          </p>
        )
      ) : null}

      <div className="glass flex flex-wrap items-center justify-between gap-3 rounded-2xl px-5 py-4">
        <div>
          <div className="eyebrow">Back-testing</div>
          <div className="text-lg font-semibold">{brand.name}</div>
          <div className="text-xs text-muted">Switch brand in the top bar to back-test another one · <Link href="/brand?new=1" className="text-indigo-700 underline">+ New brand</Link></div>
        </div>
        <div className="flex flex-wrap gap-2">
          {ctx.hasConsent ? <Badge tone="green">Data consent given</Badge> : <Link href="/brand?tab=consent"><Badge tone="amber">No data consent yet: give it on Brand → Consent</Badge></Link>}
          <Badge>{creativeCount ?? 0} creatives</Badge>
          <Badge>{ads.length} ads with results · {matched} matched</Badge>
        </div>
      </div>

      <BacktestGuide open={!ads.length} />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="1 · Upload the creatives">
          <p className="mb-3 text-[13px] leading-relaxed text-muted">
            Images or videos of the ads that ran. <strong>Name each one exactly like the Meta ad name</strong> (the file name is used by default), so it links to its results. Each upload is auto-tagged so the audience can &quot;see&quot; it.
          </p>
          <UploadCreative brandId={brand.id} triggerLabel="Upload creatives" />
        </Card>

        <Card title="2 · Upload the results">
          <form action={importPastAds} className="space-y-3">
            <input type="hidden" name="return_to" value="/admin?tab=backtest" />
            <input type="file" name="file" accept=".csv,.xlsx" multiple className="block w-full text-sm" />
            <p className="text-[13px] leading-relaxed text-muted">
              Ads Manager export at <strong>ad level</strong> (CSV or Excel). Needed: ad name, ad set name, impressions, link clicks. For ROAS / CPA also: amount spent, results or purchases, ROAS. Day-by-day rows are added up per ad.
            </p>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="replace" value="1" defaultChecked /> Replace earlier uploads for this brand (otherwise the same ads count twice)</label>
            <Field label="Only ads that started in the last">
              <select name="window_months" defaultValue="24" className="input"><option value="6">6 months</option><option value="12">12 months</option><option value="24">24 months</option><option value="60">5 years</option></select>
            </Field>
            <div className="flex gap-2">
              <Button>Import results</Button>
            </div>
          </form>
          <form action={rematchPastAds} className="mt-3">
            <Button variant="ghost">Re-match ad names to creatives</Button>
          </form>
        </Card>
      </div>

      <Card
        title="3 · Check the data and run"
        actions={
          <form className="flex items-center gap-2">
            <input type="hidden" name="tab" value="backtest" />
            <select name="kpi" defaultValue={kpi} className="input h-9 py-0 text-sm">
              {Object.entries(KPIS).map(([k, v]) => <option key={k} value={k}>Score on {v.label}</option>)}
            </select>
            <select name="grouping" defaultValue={grouping} className="input h-9 py-0 text-sm" aria-label="Compare ads within">
              {Object.entries(GROUPINGS).map(([k, v]) => <option key={k} value={k}>Compare within: {v}</option>)}
            </select>
            <Button variant="secondary">Apply</Button>
          </form>
        }
      >
        {grouping === "campaign" ? (
          <p className="mb-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-[13px] leading-relaxed text-amber-900">
            <strong>Cross-ad-set mode.</strong> Ads in the same campaign are compared even if they were in different ad sets. Each ad set can have its own audience, budget and dates, so a winner here may be the audience, not the creative.
            These back-tests are labelled &quot;cross-ad-set&quot; and kept out of the main accuracy score.
            {!hasCampaign ? <strong> This export has no &quot;Campaign name&quot; column, so ads stay in their ad sets: export again with that column.</strong> : null}
          </p>
        ) : null}
        <p className="mb-4 text-[13px] leading-relaxed text-muted">
          Only ads in the <strong>same {grouping === "campaign" ? "campaign" : "ad set"}</strong> are compared{grouping === "campaign" ? "" : " (they ran against each other)"}. An ad counts if it has a creative and enough delivery
          ({kpi === "ctr" ? `${MIN_DELIVERY.impressions.toLocaleString("en-IN")}+ impressions and ${MIN_DELIVERY.clicks}+ clicks` : `${MIN_DELIVERY.results}+ results`} 🔴). The simulated audience never sees these numbers.
        </p>
        {!ads.length ? (
          <p className="text-sm text-muted">No results uploaded yet for {brand.name}.</p>
        ) : (
          <form action={startBacktestV2} className="space-y-5">
            <input type="hidden" name="brand_id" value={brand.id} />
            <input type="hidden" name="kpi" value={kpi} />
            <input type="hidden" name="grouping" value={grouping} />
            <div className="space-y-4">
              {groupList.map((g) => {
                const can = g.ok.length >= 2;
                return (
                  <div key={g.name} className={`rounded-2xl border border-line ${can ? "" : "opacity-60"}`}>
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-2.5">
                      <label className="flex items-center gap-2 text-sm font-medium">
                        <input type="checkbox" name="group" value={g.name} defaultChecked={can} disabled={!can} />
                        {g.name}
                        <span className="font-normal text-muted">· {g.ok.length} of {g.list.length} ads usable{can ? ` · ${(g.ok.length * (g.ok.length - 1)) / 2} matchups max` : " · needs 2+"}</span>
                      </label>
                      {can ? (
                        <label className="flex items-center gap-2 text-xs text-muted">
                          Brand&apos;s own pick (from the brief, before launch):
                          <select name={`pick__${g.name}`} className="input h-8 py-0 text-xs" defaultValue="">
                            <option value="">Not known</option>
                            {g.ok.map((a) => <option key={a.pastAdId} value={a.pastAdId}>{a.adName}</option>)}
                          </select>
                        </label>
                      ) : null}
                    </div>
                    <div className="overflow-x-auto">
                      <table className="table min-w-[720px] text-sm">
                        <thead><tr><th>Ad</th><th>Creative</th><th className="text-right">Impressions</th><th className="text-right">Clicks</th><th className="text-right">CTR</th><th className="text-right">Results</th><th className="text-right">ROAS</th><th className="text-right">CPA</th><th>Counts?</th></tr></thead>
                        <tbody>
                          {g.list.map((a) => (
                            <tr key={a.pastAdId}>
                              <td className="max-w-[16rem] truncate">{a.adName}{grouping === "campaign" ? <div className="truncate text-xs text-faint">ad set: {a.group}</div> : null}</td>
                              <td>{a.creativeId ? <Badge tone="green">matched</Badge> : <Badge tone="amber">missing</Badge>}</td>
                              <td className="text-right tabular-nums">{a.impressions.toLocaleString("en-IN")}</td>
                              <td className="text-right tabular-nums">{a.clicks.toLocaleString("en-IN")}</td>
                              <td className="text-right tabular-nums">{a.ctr === null ? "–" : `${a.ctr.toFixed(2)}%`}</td>
                              <td className="text-right tabular-nums">{a.results || "–"}</td>
                              <td className="text-right tabular-nums">{a.roas === null ? "–" : `${a.roas.toFixed(2)}×`}</td>
                              <td className="text-right tabular-nums">{a.cpa === null ? "–" : inr(a.cpa)}</td>
                              <td className="text-xs">{a.why ? <span className="text-muted">No: {a.why}</span> : <Badge tone="indigo">yes</Badge>}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="grid gap-4 md:grid-cols-4">
              <Field label="Name"><input name="name" className="input" placeholder={`Back-test · ${brand.name}`} /></Field>
              <Field label="Audience size">
                <select name="preset" defaultValue="quick" className="input">
                  {Object.entries(PRESETS).filter(([k]) => k !== "auto").map(([k, p]) => <option key={k} value={k}>{p.label}: {p.agents} people × {p.runs}</option>)}
                </select>
              </Field>
              <Field label="Campaign type (who saw the ads)">
                <select name="campaign_type" defaultValue="prospecting" className="input">
                  {Object.entries(CAMPAIGN_TYPES).map(([k, c]) => <option key={k} value={k}>{c.label}</option>)}
                </select>
              </Field>
              <Field label="Cost cap (₹)" hint="Max ₹2,000 per back-test">
                <input name="cost_cap_inr" type="number" min="100" max="2000" step="50" defaultValue="1000" className="input" />
              </Field>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-stone-50 px-4 py-3 text-sm">
              <span>
                {usable.length} ad sets · {usableAds} ads · up to {pairsMax} matchups · audience = the brand&apos;s ideal customer (Brand → Profile).
                Estimated cost ≈ {inr(usableAds * PRESETS.quick.agents * INR_PER_CALL)} on Quick, {inr(usableAds * PRESETS.deep.agents * PRESETS.deep.runs * INR_PER_CALL)} on Deep 🔴, plus a few rupees for the plain-AI baseline.
                {usableAds > OPTIONS_MAX ? <strong className="text-amber-700"> One back-test takes up to {OPTIONS_MAX} ads: untick some ad sets.</strong> : null}
              </span>
              <Button>Run back-test</Button>
            </div>
          </form>
        )}
      </Card>

      <Card title={`Back-tests on ${brand.name}`} actions={<Link href="/admin?tab=accuracy" className="text-sm text-indigo-700 underline">All brands →</Link>}>
        {scored.length ? (
          <table className="table text-sm">
            <thead><tr><th>Back-test</th><th>Status</th><th className="text-right">Matchups</th><th className="text-right">PerfX right</th><th className="text-right">Plain AI right</th><th>Date</th></tr></thead>
            <tbody>
              {scored.map(({ t, px, ai }) => (
                <tr key={t.id}>
                  <td><Link href={`/admin/backtest/${t.id}`} className="text-indigo-700 hover:underline">{t.name}</Link> {groupingOf(t.backtest as BacktestMeta | null) === "campaign" ? <Badge tone="amber">cross-ad-set</Badge> : null}</td>
                  <td><Badge tone={t.status === "done" ? "green" : t.status === "failed" ? "red" : "indigo"}>{t.status}</Badge></td>
                  <td className="text-right tabular-nums">{px ? px.scored : "–"}</td>
                  <td className="text-right tabular-nums font-semibold">{fmt(px?.pairwise)}</td>
                  <td className="text-right tabular-nums">{fmt(ai?.pairwise)}</td>
                  <td className="whitespace-nowrap text-muted">{date(t.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="text-sm text-muted">None yet.</p>
        )}
      </Card>
    </div>
  );
}
