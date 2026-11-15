import { getContext } from "@/lib/context";
import { createClient } from "@/lib/supabase/server";
import { saveBrand, importPastAds, withdrawConsent, deletePastAds, rematchPastAds } from "@/app/actions/brand";
import { Badge, Button, Card, Field, PageHeader, Stat, Tabs, date, inr } from "@/components/ui";
import { CONSENT_TEXT } from "@/lib/config";
import { brandConnection, metaConfigured } from "@/lib/meta/graph";
import { listAccountsAndPages } from "@/lib/meta/lists";
import { saveMetaAccount, disconnectMeta } from "@/app/actions/meta";
import { can } from "@/lib/permissions";

type SP = Promise<Record<string, string | undefined>>;

const TIERS = ["Tier 1", "Tier 2", "Tier 3"];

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

  let ads: { ad_name: string; spend_inr: number | null; ctr: number | null; roas: number | null; creative_id: string | null; start_date: string | null }[] = [];
  let imports: { id: string; file_name: string | null; row_count: number; matched_count: number; created_at: string }[] = [];
  if (b) {
    const [a, i] = await Promise.all([
      supabase.from("past_ads").select("ad_name, spend_inr, ctr, roas, creative_id, start_date").eq("brand_id", b.id),
      supabase.from("past_ad_imports").select("id, file_name, row_count, matched_count, created_at").eq("brand_id", b.id).order("created_at", { ascending: false }),
    ]);
    ads = a.data ?? [];
    imports = i.data ?? [];
  }

  const metaReady = metaConfigured();
  const meta = b && tab === "data" && metaReady ? await brandConnection(b.id).catch(() => null) : null;
  const metaLists = meta ? await listAccountsAndPages(meta.token) : null;
  const META_MSG: Record<string, { tone: "green" | "amber" | "red"; text: string }> = {
    connected: { tone: "green", text: "Meta connected. Now choose the ad account and Page to use." },
    cancelled: { tone: "amber", text: "Meta login was cancelled." },
    expired: { tone: "amber", text: "That login link expired. Try again." },
    no_access: { tone: "red", text: "Your role can't connect Meta for this brand." },
    failed: { tone: "red", text: "Meta didn't accept the login. Try again, or check the app is set up." },
    not_configured: { tone: "amber", text: "Meta login isn't switched on for PerfX yet." },
  };
  const metaMsg = sp.meta ? META_MSG[sp.meta] : null;

  const withResults = ads.filter((a) => a.ctr !== null || a.roas !== null);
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
      {sp.saved ? <p role="status" className="rounded-2xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">Saved.</p> : null}
      {sp.imported ? <p role="status" className="rounded-2xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">Imported {sp.imported} ads.</p> : null}
      {!isNew ? (
        <Tabs
          active={tab}
          tabs={[
            { key: "profile", label: "Profile, products, goals", href: "/brand" },
            { key: "data", label: "Data & connections", href: "/brand?tab=data" },
            { key: "consent", label: "Consent & data rights", href: "/brand?tab=consent" },
          ]}
        />
      ) : null}

      {tab === "profile" ? (
      <Card title="Brand profile">
        {!canEdit ? <p className="mb-3 text-sm text-stone-500">View only: your role cannot edit the brand profile.</p> : null}
        <form action={saveBrand} className="grid grid-cols-2 gap-4">
          <fieldset disabled={!canEdit} className="contents">
          {b ? <input type="hidden" name="id" value={b.id} /> : null}
          <Field label="Brand name *"><input name="name" required defaultValue={b?.name ?? ""} className="input" /></Field>
          <Field label="Website"><input name="website" defaultValue={b?.website ?? ""} className="input" placeholder="https://" /></Field>
          <Field label="Category"><input name="category" defaultValue={b?.category ?? ""} className="input" placeholder="e.g. Skincare, Snacks, Apparel" /></Field>
          <Field label="Brand stage">
            <select name="brand_stage" defaultValue={b?.brand_stage ?? ""} className="input">
              <option value="">–</option>
              <option value="new">New / little-known</option>
              <option value="known">Known brand</option>
            </select>
          </Field>
          <div className="col-span-2">
            <Field label="Products and prices" hint="One per line: Product name - price">
              <textarea name="products" rows={3} className="input" defaultValue={(b?.products ?? []).map((p) => `${p.name}${p.price ? ` - ${p.price}` : ""}`).join("\n")} />
            </Field>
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
          <Card title="Past ads (CSV from Meta Ads Manager)">
            {!ctx.hasConsent ? (
              <p className="text-sm text-stone-500">Give data consent above before uploading past ads.</p>
            ) : !canUpload ? (
              <p className="text-sm text-stone-500">Your role can view but not upload past-ad data.</p>
            ) : (
              <form action={importPastAds} className="flex flex-wrap items-end gap-3">
                <Field label="CSV export"><input type="file" name="file" accept=".csv" required className="text-sm" /></Field>
                <Field label="History window">
                  <select name="window_months" defaultValue="12" className="input">
                    <option value="6">Last 6 months</option>
                    <option value="12">Last 12 months</option>
                    <option value="24">Last 24 months</option>
                  </select>
                </Field>
                <Button>Import</Button>
              </form>
            )}
            <p className="mt-3 text-xs text-stone-500">
              How to export: Ads Manager → open the <strong>Ads</strong> tab (not Campaigns) → Columns: Ad name, Amount spent, Impressions, Link clicks, CTR (link), Cost per result, Purchase ROAS → Reports → Export table data → .csv.
              Rows are linked to uploaded creatives when the ad name matches the creative name.
            </p>
            {imports.length ? (
              <table className="table mt-4">
                <thead><tr><th>File</th><th>Ads</th><th>Matched to creatives</th><th>Imported</th></tr></thead>
                <tbody>
                  {imports.map((i) => (
                    <tr key={i.id}><td>{i.file_name}</td><td>{i.row_count}</td><td>{i.matched_count}</td><td>{date(i.created_at)}</td></tr>
                  ))}
                </tbody>
              </table>
            ) : null}
          </Card>

          <Card title="Data health" actions={ads.length && canUpload ? <form action={rematchPastAds}><Button variant="secondary">Re-match creatives</Button></form> : null}>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <Stat label="Past ads" value={ads.length} />
              <Stat label="With results" value={withResults.length} />
              <Stat label="Matched to creatives" value={matched.length} hint="needed to simulate past ads" />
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
        </>
      ) : null}
    </div>
  );
}
