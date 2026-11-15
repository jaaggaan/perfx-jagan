import Link from "next/link";
import { notFound } from "next/navigation";
import { requireBrand } from "@/lib/context";
import { createClient } from "@/lib/supabase/server";
import { signedUrls } from "@/lib/thumbs";
import { Thumb } from "@/components/thumb";
import { recordResult, setPlanStatus } from "@/app/actions/deploy";
import { Badge, Button, Card, Field, PageHeader, date, inr } from "@/components/ui";
import { can } from "@/lib/permissions";
import { brandConnection, metaConfigured } from "@/lib/meta/graph";
import { listLaunchAssets } from "@/lib/meta/lists";
import { buildMetaCampaign, goLive, pauseLaunch } from "@/app/actions/meta";
import { SubmitButton } from "@/components/submit-button";

export const maxDuration = 60; // building a Meta campaign makes several API calls

export default async function PlanPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireBrand();
  const supabase = await createClient();
  const { data: plan } = await supabase.from("test_plans").select("*").eq("id", id).eq("brand_id", ctx.brand.id).maybeSingle();
  if (!plan) notFound();

  const [{ data: options }, { data: results }, { data: simResults }] = await Promise.all([
    supabase.from("simulation_options").select("id, label, creatives(file_path, kind, name)").in("id", plan.option_ids),
    supabase.from("test_results").select("*").eq("test_plan_id", id).order("recorded_at", { ascending: false }),
    supabase.from("sim_results").select("option_id, rank, click_rate, click_low, click_high").in("option_id", plan.option_ids),
  ]);
  const canDeploy = can(ctx, "deploy");
  const metaReady = metaConfigured();
  const meta = metaReady ? await brandConnection(ctx.brand.id).catch(() => null) : null;
  const assets = meta?.ad_account_id ? await listLaunchAssets(meta.token, meta.page_id, meta.ad_account_id) : null;
  const { data: launches } = await supabase.from("meta_launches").select("*").eq("test_plan_id", id).order("created_at", { ascending: false });
  const LAUNCH_TONE: Record<string, "green" | "indigo" | "amber" | "red" | "gray"> = { live: "green", paused: "indigo", building: "amber", failed: "red", stopped: "gray" };
  const actNum = (meta?.ad_account_id ?? "").replace("act_", "");
  const urls = await signedUrls((options ?? []).map((o) => (o.creatives as unknown as { file_path: string | null } | null)?.file_path));

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={<Link href="/deploy" className="hover:text-fg">← Deploy</Link>}
        title={plan.name}
        subtitle={`${plan.option_ids.length} ads · ${inr(plan.budget_per_ad_inr)} per ad · ${plan.days} days${plan.cities ? ` · ${plan.cities}` : ""}`}
        actions={
          !canDeploy ? <Badge>{plan.status}</Badge> : <form action={setPlanStatus} className="flex items-center gap-2">
            <input type="hidden" name="id" value={plan.id} />
            <Badge tone={plan.status === "done" ? "green" : plan.status === "live" ? "indigo" : "gray"}>{plan.status}</Badge>
            <select name="status" defaultValue={plan.status} className="input h-10 w-auto py-0">
              <option value="planned">planned</option>
              <option value="live">live</option>
              <option value="done">done</option>
            </select>
            <Button variant="secondary">Update</Button>
          </form>
        }
      />
      <section className="grid gap-4 sm:grid-cols-3">
        <div className="glass rounded-2xl p-5"><div className="eyebrow">Total budget</div><div className="mt-2 font-mono text-2xl">{inr(Number(plan.budget_per_ad_inr) * plan.option_ids.length)}</div></div>
        <div className="glass rounded-2xl p-5"><div className="eyebrow">Spent so far</div><div className="mt-2 font-mono text-2xl">{inr((options ?? []).reduce((s, o) => s + (Number(results?.find((r) => r.option_id === o.id)?.spend_inr) || 0), 0))}</div></div>
        <div className="glass rounded-2xl p-5"><div className="eyebrow">Ads with results</div><div className="mt-2 font-mono text-2xl">{(options ?? []).filter((o) => results?.some((r) => r.option_id === o.id)).length} / {plan.option_ids.length}</div></div>
      </section>
      <Card title="Launch on Meta" actions={<span className="text-xs text-faint">Built paused · you press Go live</span>}>
        {!metaReady ? (
          <p className="text-sm text-muted">Direct launch to Meta is being switched on. Until then our media buyer launches this test in Ads Manager.</p>
        ) : !meta ? (
          <p className="text-sm text-muted">Connect Meta first: <Link href="/brand?tab=data" className="text-indigo-700">Brand → Data &amp; connections</Link>.</p>
        ) : !meta.ad_account_id || !meta.page_id ? (
          <p className="text-sm text-muted">Choose the ad account and Facebook Page to use: <Link href="/brand?tab=data" className="text-indigo-700">Brand → Data &amp; connections</Link>.</p>
        ) : canDeploy ? (
          <form action={buildMetaCampaign} className="grid gap-4 md:grid-cols-2">
            <input type="hidden" name="test_plan_id" value={plan.id} />
            <Field label="What should the test optimise for?">
              <select name="objective" className="input" defaultValue="traffic">
                <option value="traffic">Link clicks (traffic)</option>
                <option value="leads">Leads (instant form)</option>
                <option value="sales">Purchases (needs a pixel)</option>
              </select>
            </Field>
            <Field label="Button">
              <select name="cta" className="input" defaultValue="SHOP_NOW">
                <option value="SHOP_NOW">Shop now</option>
                <option value="LEARN_MORE">Learn more</option>
                <option value="SIGN_UP">Sign up</option>
                <option value="ORDER_NOW">Order now</option>
                <option value="GET_OFFER">Get offer</option>
              </select>
            </Field>
            <Field label="Landing page (for clicks and purchases)"><input name="link" type="url" placeholder="https://" className="input" defaultValue={ctx.brand.website ?? ""} /></Field>
            <Field label="Lead form (for leads)">
              <select name="lead_form_id" className="input" defaultValue="">
                <option value="">{assets?.forms.length ? "Choose…" : "No lead forms on this Page"}</option>
                {(assets?.forms ?? []).map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
              </select>
            </Field>
            <Field label="Pixel (for purchases)">
              <select name="pixel_id" className="input" defaultValue="">
                <option value="">{assets?.pixels.length ? "Choose…" : "No pixel on this ad account"}</option>
                {(assets?.pixels ?? []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </Field>
            <div className="rounded-xl border border-line bg-stone-50 p-3 text-[13px] leading-relaxed text-muted">
              Builds in <strong className="text-fg">{meta.ad_account_name}</strong> as <strong className="text-fg">{meta.page_name}</strong>: one campaign, one ad set per ad with a hard cap of {inr(plan.budget_per_ad_inr)} each over {plan.days} days, targeting India with the simulation&apos;s age, gender and interests. Everything is created <strong className="text-fg">paused</strong>.
            </div>
            <div className="md:col-span-2"><SubmitButton pending="Building in Meta…">Build paused campaign in Meta</SubmitButton></div>
          </form>
        ) : (
          <p className="text-sm text-muted">Your role can view launches but not build them.</p>
        )}

        {(launches ?? []).length ? (
          <ul className="mt-5 space-y-3">
            {(launches ?? []).map((l) => (
              <li key={l.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-line p-4">
                <Badge tone={LAUNCH_TONE[l.status] ?? "gray"}>{l.status === "paused" ? "Built · paused" : l.status}</Badge>
                <span className="text-sm">{l.objective.replace("OUTCOME_", "").toLowerCase()} · {l.ad_ids.length} ads · {date(l.created_at)}</span>
                {l.campaign_id && actNum ? (
                  <a href={`https://adsmanager.facebook.com/adsmanager/manage/campaigns?act=${actNum}&selected_campaign_ids=${l.campaign_id}`} target="_blank" rel="noreferrer" className="text-sm text-indigo-700">Review in Ads Manager ↗</a>
                ) : null}
                {l.error ? <span className="w-full text-xs text-red-600">{l.error}</span> : null}
                {canDeploy && l.campaign_id ? (
                  <div className="ml-auto flex gap-2">
                    {l.status === "paused" ? (
                      <form action={goLive}>
                        <input type="hidden" name="launch_id" value={l.id} />
                        <SubmitButton pending="Going live…">Go live · spend up to {inr(Number(plan.budget_per_ad_inr) * l.ad_ids.length)}</SubmitButton>
                      </form>
                    ) : null}
                    {l.status === "live" ? (
                      <form action={pauseLaunch}>
                        <input type="hidden" name="launch_id" value={l.id} />
                        <SubmitButton variant="secondary" pending="Pausing…">Pause everything</SubmitButton>
                      </form>
                    ) : null}
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}
      </Card>

      <Card title="Results by ad">
        <p className="mb-4 text-xs text-muted">Enter numbers from Ads Manager. CTR is worked out from clicks ÷ impressions and checked against the prediction in the Ledger.</p>
        <div className="space-y-3">
          {(options ?? []).map((o) => {
            const c = o.creatives as unknown as { file_path: string | null; kind: string; name: string } | null;
            const sr = simResults?.find((r) => r.option_id === o.id);
            const latest = results?.find((r) => r.option_id === o.id);
            return (
              <div key={o.id} className="grid grid-cols-[48px_1fr] gap-4 rounded-2xl border border-line p-4">
                <Thumb url={c?.file_path ? urls.get(c.file_path) : undefined} kind={c?.kind ?? "image"} name={o.label} size="sm" />
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-medium">{o.label}</span>
                    {sr ? <Badge tone="indigo">Audience rank #{sr.rank}</Badge> : null}
                    {latest ? <Badge tone="green">actual CTR {latest.ctr !== null ? `${Number(latest.ctr).toFixed(2)}%` : "–"} · spend {inr(latest.spend_inr)}</Badge> : null}
                  </div>
                  {canDeploy ? <form action={recordResult} className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
                    <input type="hidden" name="test_plan_id" value={plan.id} />
                    <input type="hidden" name="option_id" value={o.id} />
                    <input name="spend_inr" placeholder="Spend ₹" className="input" />
                    <input name="impressions" placeholder="Impressions" className="input" />
                    <input name="clicks" placeholder="Link clicks" className="input" />
                    <input name="cpa_inr" placeholder="CPA ₹" className="input" />
                    <input name="roas" placeholder="ROAS" className="input" />
                    <Button variant="secondary">Save</Button>
                  </form> : null}
                </div>
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
