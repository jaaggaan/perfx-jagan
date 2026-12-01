import { UploadCreative } from "@/components/upload-creative";
import { getContext } from "@/lib/context";
import { createClient } from "@/lib/supabase/server";
import { saveBrand, importPastAds, withdrawConsent, deletePastAds, rematchPastAds, deleteBrand } from "@/app/actions/brand";
import { Badge, Button, Card, Field, PageHeader, Stat, Tabs, date, inr } from "@/components/ui";
import { CONSENT_TEXT } from "@/lib/config";
import { brandConnection, metaConfigured } from "@/lib/meta/graph";
import { listAccountsAndPages } from "@/lib/meta/lists";
import { saveMetaAccount, disconnectMeta, syncFromMeta } from "@/app/actions/meta";
import { SubmitButton } from "@/components/submit-button";
import { FetchSiteButton } from "@/components/fetch-site-button";
import { can } from "@/lib/permissions";
import { CustomerTab } from "./customer";
import { addCompetitor, removeCompetitor, updateCompetitor } from "@/app/actions/competitors";
import { FAMILIARITY, adLibraryUrl, type Competitor } from "@/lib/competitors";

type SP = Promise<Record<string, string | undefined>>;

const TIERS = ["Tier 1", "Tier 2", "Tier 3"];

export const maxDuration = 60; // pulling ads from Meta / reading the brand website makes many calls

export default async function BrandPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const ctx = await getContext();
  const isNew = sp.new === "1" || !ctx.brand;
  const tab = isNew ? "profile" : sp.tab ?? "profile";
  const b = isNew ? null : ctx.brand;
  const supabase = await createClient();
  const canEdit = can(ctx, "edit_brand");
  const canConsent = can(ctx, "consent");
  const canUpload = can(ctx, "upload_past_ads");
  const canDelete = can(ctx, "delete_data");
  const canCreatives = can(ctx, "creatives");

  let ads: { ad_name: string; level: string; source: string; spend_inr: number | null; ctr: number | null; roas: number | null; results: number | null; creative_id: string | null; start_date: string | null }[] = [];
  let imports: { id: string; file_name: string | null; row_count: number; matched_count: number; created_at: string }[] = [];
  if (b) {
    const [a, i] = await Promise.all([
      supabase.from("past_ads").select("ad_name, level, source, spend_inr, ctr, roas, results, creative_id, start_date").eq("brand_id", b.id),
      supabase.from("past_ad_imports").select("id, file_name, row_count, matched_count, created_at").eq("brand_id", b.id).order("created_at", { ascending: false }),
    ]);
    ads = a.data ?? [];
    imports = i.data ?? [];
  }

  let competitors: (Competitor & { ads: number })[] = [];
  if (b && tab === "competitors") {
    const [{ data: comps }, { data: compAds }] = await Promise.all([
      supabase.from("brand_competitors").select("id, name, familiarity, instagram, website").eq("brand_id", b.id).order("created_at"),
      supabase.from("creatives").select("tags").eq("brand_id", b.id).not("tags->>competitor_id", "is", null),
    ]);
    const countBy = new Map<string, number>();
    for (const c of compAds ?? []) {
      const id = String((c.tags as Record<string, unknown>)?.competitor_id ?? "");
      if (id) countBy.set(id, (countBy.get(id) ?? 0) + 1);
    }
    competitors = ((comps ?? []) as Competitor[]).map((c) => ({ ...c, ads: countBy.get(c.id) ?? 0 }));
  }

  const metaReady = metaConfigured();
  const meta = b && tab === "data" && metaReady ? await brandConnection(b.id).catch(() => null) : null;
  const metaLists = meta ? await listAccountsAndPages(meta.token) : null;
  const customerMeta = b && tab === "customer" && metaReady ? await brandConnection(b.id).catch(() => null) : null;
  const META_MSG: Record<string, { tone: "green" | "amber" | "red"; text: string }> = {
    connected: { tone: "green", text: "Meta connected. Now choose the ad account and Page to use." },
    cancelled: { tone: "amber", text: "Meta login was cancelled." },
    expired: { tone: "amber", text: "That login link expired. Try again." },
    no_access: { tone: "red", text: "Your role can't connect Meta for this brand." },
    failed: { tone: "red", text: "Meta didn't accept the login. Try again, or check the app is set up." },
    not_configured: { tone: "amber", text: "Meta login isn't switched on for PerfX yet." },
  };
  const metaMsg = sp.meta ? META_MSG[sp.meta] : null;

  const adRows = ads.filter((a) => a.level === "ad");
  const withResults = adRows.filter((a) => a.ctr !== null || a.roas !== null || a.results !== null);
  const rowsWithResults = ads.filter((a) => a.ctr !== null || a.roas !== null || a.results !== null);
  const levelCounts = (["ad", "adset", "campaign"] as const).map((l) => [l, ads.filter((a) => a.level === l).length] as const).filter(([, n]) => n > 0);
  const matched = ads.filter((a) => a.creative_id);
  const spend = ads.reduce((s, a) => s + (Number(a.spend_inr) || 0), 0);
  const healthVerdict =
    withResults.length >= 30 ? { tone: "green" as const, text: "Enough history to tune predictions to your brand" } :
    withResults.length >= 10 ? { tone: "amber" as const, text: "Some history: your data plus category data" } :
    { tone: "red" as const, text: "Little history: we start from category data" };

  return (
    <div className="max-w-5xl space-y-6">
      {isNew ? (
        <PageHeader eyebrow="Brand" title="Add a brand" subtitle="One form: what the simulated audience needs to know about the brand." />
      ) : (
        <section className="flex flex-wrap items-center gap-4">
          <span aria-hidden="true" className="grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-indigo-100 to-indigo-200 text-xl font-semibold text-indigo-900">
            {b!.name[0]?.toUpperCase()}
          </span>
          <div className="min-w-0">
            <h1 className="text-3xl font-semibold tracking-[-0.03em]">{b!.name}</h1>
            <p className="mt-1 text-sm text-muted">{[b!.category, b!.brand_stage === "known" ? "Known brand" : b!.brand_stage === "new" ? "New brand" : null, b!.cod_share_pct ? `${b!.cod_share_pct}% COD` : null].filter(Boolean).join(" · ") || "Brand profile"}</p>
          </div>
          <span className="ml-auto"><Badge tone={healthVerdict.tone}>{healthVerdict.text}</Badge></span>
        </section>
      )}
      {sp.saved ? <p role="status" className="rounded-2xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">Saved.{sp.site_reading ? " Reading your website for products and prices in the background: refresh this page in about 30 seconds." : ""}</p> : null}
      {sp.site_ok ? <p role="status" className="rounded-2xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">Read the website: found {sp.site_total} products, added {sp.site_ok} new ones below. Check the list and prices, then save.</p> : null}
      {sp.site_error ? <p role="alert" className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900"><strong>Couldn&apos;t read the website.</strong> {sp.site_error}</p> : null}
      {sp.imported ? (
        <p role="status" className="rounded-2xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {sp.synced ? "Pulled from Meta: " : "Imported "}
          {Number(sp.imported).toLocaleString("en-IN")} rows
          {sp.levels ? ` (${sp.levels.split(",").map((x) => { const [k, v] = x.split(":"); return `${v} ${k === "adset" ? "ad set" : k}`; }).join(", ")})` : ""}.
          {sp.skipped ? <span className="block text-amber-800">Skipped: {sp.skipped}</span> : null}
        </p>
      ) : null}
      {!isNew ? (
        <Tabs
          active={tab}
          tabs={[
            { key: "profile", label: "Profile, products, goals", href: "/brand" },
            { key: "customer", label: "Ideal customer", href: "/brand?tab=customer" },
            { key: "competitors", label: "Competitors", href: "/brand?tab=competitors" },
            { key: "data", label: "Data & connections", href: "/brand?tab=data" },
            { key: "consent", label: "Consent & data rights", href: "/brand?tab=consent" },
          ]}
        />
      ) : null}

      {tab === "competitors" && b ? (
        <div className="space-y-6">
          <Card title="Competitors to benchmark against">
            <p className="mb-4 text-sm text-muted">
              Save the brands you compete with. Open their live ads in Meta&apos;s Ad Library, download or screenshot the ones you want, upload them in
              Ad Creative as that competitor&apos;s ad, then run a test with your ads and theirs on the same simulated people.
            </p>
            {competitors.length ? (
              <div className="divide-y divide-line rounded-xl border border-line">
                {competitors.map((c) => (
                  <div key={c.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <div className="font-medium">{c.name}</div>
                      <div className="text-xs text-faint">
                        {c.ads} ad{c.ads === 1 ? "" : "s"} uploaded{c.instagram ? ` · ${c.instagram}` : ""}{c.website ? ` · ${c.website}` : ""}
                      </div>
                    </div>
                    {canEdit ? (
                      <form action={updateCompetitor} className="flex items-center gap-2">
                        <input type="hidden" name="id" value={c.id} />
                        <select name="familiarity" defaultValue={c.familiarity} className="input h-9 w-44 text-sm" aria-label={`How well-known is ${c.name}`}>
                          {Object.entries(FAMILIARITY).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                        </select>
                        <Button variant="ghost">Save</Button>
                      </form>
                    ) : <Badge>{FAMILIARITY[c.familiarity]?.label}</Badge>}
                    <a href={adLibraryUrl(c.name)} target="_blank" rel="noopener noreferrer" className="h-9 rounded-xl border border-line px-3 text-[13px] font-medium leading-9 hover:border-line-strong">
                      Find their ads ↗
                    </a>
                    {canCreatives ? (
                      <UploadCreative
                        brandId={b.id}
                        competitors={[{ id: c.id, name: c.name }]}
                        competitorId={c.id}
                        lockCompetitor
                        triggerLabel="Upload their ads"
                        triggerClassName="h-9 rounded-xl border border-line px-3 text-[13px] font-medium leading-9 hover:border-line-strong"
                      />
                    ) : null}
                    {canEdit ? (
                      <form action={removeCompetitor}>
                        <input type="hidden" name="id" value={c.id} />
                        <Button variant="ghost">Remove</Button>
                      </form>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : <p className="text-sm text-faint">No competitors yet.</p>}
            {canEdit ? (
              <form action={addCompetitor} className="mt-5 grid gap-3 sm:grid-cols-4">
                <Field label="Competitor name *"><input name="name" required maxLength={80} className="input" placeholder="e.g. Mamaearth" /></Field>
                <Field label="How well-known to your customers">
                  <select name="familiarity" defaultValue="somewhat" className="input">
                    {Object.entries(FAMILIARITY).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                  </select>
                </Field>
                <Field label="Instagram (optional)"><input name="instagram" className="input" placeholder="@handle" /></Field>
                <Field label="Website (optional)"><input name="website" className="input" placeholder="brand.com" /></Field>
                <div className="sm:col-span-4"><Button>Add competitor</Button></div>
              </form>
            ) : null}
          </Card>
          <Card title="How the benchmark stays fair">
            <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
              <li>Everyone in a benchmark test is new to both brands, so your ads don&apos;t get a head start from people who already know you.</li>
              <li>Each competitor is shown as its own brand, as well-known as you set it here.</li>
              <li>We never see a competitor&apos;s real results, so this compares how appealing the ads are, not how they performed.</li>
              <li>Competitor ads stay private to your workspace. Use them only for testing, never republish them.</li>
            </ul>
          </Card>
        </div>
      ) : null}

      {tab === "profile" ? (
      <Card title="Brand profile">
        {!canEdit ? <p className="mb-3 text-sm text-stone-500">View only: your role cannot edit the brand profile.</p> : null}
        <form action={saveBrand} className="grid grid-cols-2 gap-4">
          <fieldset disabled={!canEdit} className="contents">
          {b ? <input type="hidden" name="id" value={b.id} /> : null}
          <Field label="Brand name *"><input name="name" required defaultValue={b?.name ?? ""} className="input" /></Field>
          <input type="hidden" name="prev_website" value={b?.website ?? ""} />
          <Field label="Website" hint="We read it to learn your products and prices"><input name="website" defaultValue={b?.website ?? ""} className="input" placeholder="https://" /></Field>
          <Field label="Category"><input name="category" defaultValue={b?.category ?? ""} className="input" placeholder="e.g. Skincare, Snacks, Apparel" /></Field>
          <Field label="Brand stage">
            <select name="brand_stage" defaultValue={b?.brand_stage ?? ""} className="input">
              <option value="">–</option>
              <option value="new">New / little-known</option>
              <option value="known">Known brand</option>
            </select>
          </Field>
          <div className="col-span-2">
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
              <span className="label !mb-0">Products and prices <span className="font-normal text-faint">· one per line: Product name - price</span></span>
              {canEdit ? <FetchSiteButton hasProducts={Boolean(b?.products?.length)} /> : null}
            </div>
            <textarea name="products" rows={Math.min(10, Math.max(3, b?.products?.length ?? 0))} className="input" defaultValue={(b?.products ?? []).map((p) => `${p.name}${p.price ? ` - ${p.price}` : ""}`).join("\n")} />
            {b?.about || b?.site_meta?.fetched_at ? (
              <div className="mt-2 rounded-xl border border-line bg-stone-50 px-3 py-2 text-[13px] leading-relaxed text-muted">
                {b?.about ? <p><span className="font-semibold text-fg">From your website:</span> {b.about}</p> : null}
                {b?.site_meta?.fetched_at && !b.site_meta.error ? (
                  <p className="text-faint">
                    {b.site_meta.count} products read{b.site_meta.price_range ? ` · prices ₹${b.site_meta.price_range.min.toLocaleString("en-IN")}–₹${b.site_meta.price_range.max.toLocaleString("en-IN")}, most around ₹${b.site_meta.price_range.median.toLocaleString("en-IN")}` : ""} · {date(b.site_meta.fetched_at)}. The simulated audience sees these products and prices.
                  </p>
                ) : null}
                {b?.site_meta?.error ? <p className="text-amber-800">Last website read failed: {b.site_meta.error}</p> : null}
              </div>
            ) : null}
          </div>
          <Field label="Average order value (₹)"><input name="aov_inr" defaultValue={b?.aov_inr ?? ""} className="input" /></Field>
          <Field label="COD share of orders (%)"><input name="cod_share_pct" defaultValue={b?.cod_share_pct ?? ""} className="input" /></Field>
          <Field label="Target cities"><input name="target_cities" defaultValue={b?.target_cities ?? ""} className="input" placeholder="e.g. Pan-India, Lucknow, Jaipur" /></Field>
          <div>
            <span className="label">City tiers</span>
            <div className="flex gap-4 pt-2 text-sm">
              {TIERS.map((t) => (
                <label key={t} className="flex items-center gap-1.5">
                  <input type="checkbox" name="target_tiers" value={t} defaultChecked={b?.target_tiers?.includes(t)} /> {t}
                </label>
              ))}
            </div>
          </div>
          <Field label="Ad languages" hint="Comma separated"><input name="languages" defaultValue={(b?.languages ?? []).join(", ")} className="input" placeholder="Hindi, English, Hinglish" /></Field>
          <Field label="Age range"><input name="age_range" defaultValue={b?.age_range ?? ""} className="input" placeholder="22-40" /></Field>
          <Field label="Gender focus"><input name="genders" defaultValue={b?.genders ?? ""} className="input" placeholder="All / Women / Men" /></Field>
          <Field label="Primary KPI">
            <select name="kpi" defaultValue={b?.kpi ?? ""} className="input">
              <option value="">–</option>
              <option>ROAS</option>
              <option>CPA</option>
              <option>CTR</option>
            </select>
          </Field>
          <Field label="KPI target"><input name="kpi_target" defaultValue={b?.kpi_target ?? ""} className="input" /></Field>
          <Field label="Monthly Meta budget (₹)"><input name="monthly_budget_inr" defaultValue={b?.monthly_budget_inr ?? ""} className="input" /></Field>

          {ctx.hasConsent && b ? null : (
          <div className="col-span-2 rounded-2xl border border-line bg-stone-50 p-4 text-sm">
            <div className="mb-2 font-medium">Data consent (DPDP)</div>
            <p className="leading-relaxed text-stone-600">{CONSENT_TEXT}</p>
            {canConsent ? (
              <label className="mt-3 flex items-center gap-2">
                <input type="checkbox" name="consent" /> We agree to the above on behalf of the brand
              </label>
            ) : (
              <p className="mt-2 text-xs text-amber-700">Consent must be given by the workspace Founder / CMO.</p>
            )}
          </div>
          )}
          {canEdit ? <div className="col-span-2"><Button>{isNew ? "Create brand" : "Save"}</Button></div> : null}
          </fieldset>
        </form>
      </Card>
      ) : null}

      {b && tab === "customer" ? (
        <CustomerTab brand={b as unknown as Record<string, unknown>} canEdit={canEdit} metaConnected={Boolean(customerMeta?.ad_account_id)} msg={sp.customer_msg} />
      ) : null}

      {b && tab === "data" ? (
        <>
          <section className="grid gap-4 md:grid-cols-3">
            <div className="glass flex flex-col gap-2 rounded-2xl p-5">
              <span className="text-[15px] font-semibold">Ads Manager CSV</span>
              <span className="self-start"><Badge tone={imports.length ? "green" : "gray"}>{imports.length ? `Imported · ${date(imports[0].created_at)}` : "Not imported yet"}</Badge></span>
              <p className="text-[13px] leading-relaxed text-muted">Past ads with spend, CTR, CPA and ROAS, matched to your creatives by ad name.</p>
            </div>
            <div className="glass flex flex-col gap-2 rounded-2xl p-5">
              <span className="text-[15px] font-semibold">Meta</span>
              <span className="self-start">
                {meta ? <Badge tone="green">Connected · {meta.meta_user_name}</Badge> : metaReady ? <Badge>Not connected</Badge> : <Badge tone="amber">Coming soon</Badge>}
              </span>
              <p className="text-[13px] leading-relaxed text-muted">
                {meta ? `PerfX can build paused test campaigns in ${meta.ad_account_name ?? "your ad account"}. Nothing spends until you press Go live.` : "Log in with Meta so PerfX can build your micro-tests in your ad account, paused until you approve."}
              </p>
              {metaReady && !meta && can(ctx, "deploy") ? (
                <a href="/api/meta/connect" className="btn-primary mt-1 inline-flex h-10 items-center justify-center rounded-xl px-4 text-sm font-semibold">
                  Log in with Meta
                </a>
              ) : null}
            </div>
            <div className="glass flex flex-col gap-2 rounded-2xl p-5">
              <span className="text-[15px] font-semibold">Shopify</span>
              <span className="self-start"><Badge>Coming soon</Badge></span>
              <p className="text-[13px] leading-relaxed text-muted">Orders, products and prices, summed by city, never per person.</p>
            </div>
          </section>
          {sp.import_error ? <p role="alert" className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm leading-relaxed text-amber-900"><strong>Import didn&apos;t work.</strong> {sp.import_error}</p> : null}
          {metaMsg ? <p role="status" className={`rounded-2xl border px-4 py-3 text-sm ${metaMsg.tone === "green" ? "border-emerald-300 bg-emerald-50 text-emerald-800" : metaMsg.tone === "red" ? "border-red-200 bg-red-50 text-red-700" : "border-amber-300 bg-amber-50 text-amber-900"}`}>{metaMsg.text}</p> : null}
          {meta && metaLists ? (
            <Card title="Meta account for tests" actions={can(ctx, "deploy") ? <form action={disconnectMeta}><Button variant="ghost">Disconnect</Button></form> : null}>
              <form action={saveMetaAccount} className="grid gap-4 md:grid-cols-[1fr_1fr_auto] md:items-end">
                <fieldset disabled={!can(ctx, "deploy")} className="contents">
                  <Field label="Ad account">
                    <select name="ad_account_id" defaultValue={meta.ad_account_id ?? ""} className="input">
                      <option value="">Choose…</option>
                      {metaLists.accounts.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.currency ?? "–"})</option>)}
                    </select>
                  </Field>
                  <Field label="Facebook Page (the ads run as this Page)">
                    <select name="page_id" defaultValue={meta.page_id ?? ""} className="input">
                      <option value="">Choose…</option>
                      {metaLists.pages.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </select>
                  </Field>
                  <Button>Save</Button>
                </fieldset>
              </form>
              <p className="mt-3 text-xs text-faint">
                Login valid until {meta.token_expires_at ? date(meta.token_expires_at) : "Meta ends it"}. Your Meta login is stored encrypted and is never shown in PerfX.
              </p>
            </Card>
          ) : null}
          <Card title="Past ads and results">
            {!ctx.hasConsent ? (
              <p className="text-sm text-muted">Give data consent on the Profile tab before adding past ads.</p>
            ) : !canUpload ? (
              <p className="text-sm text-muted">Your role can view but not add past-ad data.</p>
            ) : (
              <div className="grid gap-4 lg:grid-cols-2">
                <div className="flex flex-col gap-3 rounded-2xl border border-indigo-200 bg-indigo-50 p-5">
                  <div className="flex items-center gap-2">
                    <span className="text-[15px] font-semibold">Pull from Meta automatically</span>
                    <Badge tone="green">Easiest</Badge>
                  </div>
                  <p className="text-[13px] leading-relaxed text-muted">Every ad with spend, its results, and the images of your top 40 ads. Nothing to export.</p>
                  {meta?.ad_account_id ? (
                    <form action={syncFromMeta} className="flex flex-wrap items-end gap-3">
                      <Field label="How far back">
                        <select name="window_months" defaultValue="12" className="input w-40">
                          <option value="6">6 months</option>
                          <option value="12">12 months</option>
                          <option value="24">24 months</option>
                          <option value="37">Everything (37 months)</option>
                        </select>
                      </Field>
                      <SubmitButton pending="Pulling from Meta…">Pull my ads</SubmitButton>
                    </form>
                  ) : (
                    <p className="text-[13px] text-muted">{metaReady ? "Log in with Meta above and choose your ad account to switch this on." : "Available once Meta login is switched on for PerfX."}</p>
                  )}
                </div>

                <form action={importPastAds} className="flex flex-col gap-3 rounded-2xl border border-dashed border-line-strong p-5">
                  <span className="text-[15px] font-semibold">Or drop any export</span>
                  <p className="text-[13px] leading-relaxed text-muted">Any Ads Manager export works: ad, ad set or campaign level, any columns, CSV or Excel. Add several files at once. We keep everything and use what we can.</p>
                  <input type="file" name="file" accept=".csv,.xlsx" multiple required className="block w-full rounded-xl border border-line bg-white p-3 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-indigo-50 file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-indigo-700" />
                  <div className="flex flex-wrap items-end gap-3">
                    <Field label="Keep rows from">
                      <select name="window_months" defaultValue="24" className="input w-40">
                        <option value="12">Last 12 months</option>
                        <option value="24">Last 24 months</option>
                        <option value="120">All of it</option>
                      </select>
                    </Field>
                    <SubmitButton variant="secondary" pending="Importing…">Import</SubmitButton>
                  </div>
                </form>
              </div>
            )}
            <p className="mt-4 text-xs leading-relaxed text-faint">
              Ad-level rows are matched to your uploaded ads by name and power back-tests. Ad-set and campaign rows are kept as context. Data is used only for this brand, with your consent.
            </p>
            {imports.length ? (
              <div className="mt-4 overflow-x-auto">
                <table className="table">
                  <thead><tr><th>Source</th><th>Rows</th><th>Matched to ads</th><th>Added</th></tr></thead>
                  <tbody>
                    {imports.map((i) => (
                      <tr key={i.id}><td>{i.file_name}</td><td className="font-mono">{i.row_count}</td><td className="font-mono">{i.matched_count}</td><td className="text-faint">{date(i.created_at)}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
          </Card>

          <Card title="Data health" actions={ads.length && canUpload ? <form action={rematchPastAds}><Button variant="secondary">Re-match creatives</Button></form> : null}>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <Stat label="Rows imported" value={ads.length} hint={levelCounts.map(([l, n]) => `${n} ${l === "adset" ? "ad set" : l}`).join(" · ") || undefined} />
              <Stat label="With results" value={rowsWithResults.length} hint="rows with CTR, results or ROAS" />
              <Stat label="Ads ready to back-test" value={matched.length} hint={adRows.length ? `${adRows.length} ad-level rows · matched to your ad files` : "needs ad-level rows (Meta pull or Ads-tab export)"} />
              <Stat label="Spend covered" value={inr(spend)} />
            </div>
            <p className="mt-3 text-sm"><Badge tone={healthVerdict.tone}>{healthVerdict.text}</Badge></p>
          </Card>

        </>
      ) : null}

      {b && tab === "consent" ? (
        <>
          <Card title="Data consent (DPDP)">
            <p className="text-sm leading-relaxed text-stone-600">{CONSENT_TEXT}</p>
            <p className="mt-4">{ctx.hasConsent ? <Badge tone="green">Consent given</Badge> : <Badge tone="amber">No consent yet</Badge>}</p>
            {!ctx.hasConsent ? <p className="mt-2 text-xs text-muted">Give consent on the Profile tab (Founder / CMO only).</p> : null}
          </Card>
          {canConsent || canDelete ? (
          <Card title="Data rights">
            <div className="flex flex-wrap gap-3">
              {ctx.hasConsent && canConsent ? <form action={withdrawConsent}><Button variant="danger">Withdraw consent</Button></form> : null}
              {ads.length && canDelete ? <form action={deletePastAds}><Button variant="danger">Delete all past-ad data</Button></form> : null}
            </div>
          </Card>
          ) : null}
          {canDelete ? (
            <Card title="Delete this brand">
              <p className="text-sm leading-relaxed text-muted">
                Permanently deletes <strong className="text-fg">{b.name}</strong> and everything under it: profile, consent, past ads, creatives and their files, simulations, results and ledger. This can&apos;t be undone.
              </p>
              {sp.delete_error ? <p role="alert" className="mt-3 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">{sp.delete_error}</p> : null}
              <form action={deleteBrand} className="mt-4 flex flex-wrap items-end gap-3">
                <input type="hidden" name="brand_id" value={b.id} />
                <Field label={`Type "${b.name}" to confirm`}>
                  <input name="confirm_name" autoComplete="off" className="input w-72" />
                </Field>
                <Button variant="danger">Delete brand permanently</Button>
              </form>
            </Card>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
