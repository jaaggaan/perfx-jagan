import { saveCustomer, describeCustomer, suggestFromWebsite, suggestFromMeta, applySuggestion } from "@/app/actions/customer";
import { TargetFields } from "@/components/audience-fields";
import { Badge, Button, Card } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { brandTarget } from "@/lib/icp";
import { describeTarget, type Target } from "@/lib/engine/audience";

type Suggestion = { source: string; label: string; why: string; target: Target };
const SOURCE: Record<string, string> = { set: "Set by you", typed: "From your description", website: "From your website", meta: "From your Meta results" };

export function CustomerTab({ brand, canEdit, metaConnected, msg }: { brand: Record<string, unknown>; canEdit: boolean; metaConnected: boolean; msg?: string }) {
  const t = brandTarget(brand);
  const suggestions = (brand.icp_suggestions as Suggestion[] | null) ?? [];
  const source = brand.icp_source as string | null;
  return (
    <div className="space-y-5">
      {msg ? <p role="status" className="rounded-2xl border border-line px-4 py-3 text-sm">{msg}</p> : null}

      <section className="glass rounded-2xl p-6">
        <div className="flex flex-wrap items-center gap-3">
          <div className="eyebrow">Your ideal customer</div>
          {source ? <Badge tone="indigo">{SOURCE[source] ?? source}</Badge> : <Badge tone="amber">Not set yet</Badge>}
        </div>
        <p className="mt-2 text-lg font-semibold leading-snug">{describeTarget(t)}</p>
        {t.description ? <p className="mt-1 text-sm text-muted">“{t.description}”</p> : null}
        {t.customer_type !== "b2b" && !t.income_min ? (
          <p className="mt-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">Add a minimum household income (price level) below. Without it your audience includes every income level in India, and most people can&apos;t afford a premium product.</p>
        ) : null}
        <p className="mt-2 text-xs text-faint">Every new simulation starts with this customer; you can change it for a single run. PerfX builds people like them from Indian population data.</p>
      </section>

      {canEdit ? (
        <div className="grid gap-4 lg:grid-cols-3">
          <Card title="Describe them">
            <form action={describeCustomer} className="space-y-3">
              <textarea name="text" rows={4} className="input" defaultValue={typeof t.description === "string" ? t.description : ""} placeholder="e.g. Working women 25–35 in Tier 2 cities who buy ethnic wear for festivals and weddings; price-conscious, shop on Instagram and Myntra." />
              <SubmitButton pending="Reading…">Turn into a profile</SubmitButton>
            </form>
          </Card>
          <Card title="Infer from your website">
            <div className="space-y-3 text-sm text-muted">
              <p>We read your site and suggest the customer groups most likely to buy.</p>
              <form action={suggestFromWebsite}><SubmitButton pending="Reading your site…" variant="secondary">Suggest from website</SubmitButton></form>
            </div>
          </Card>
          <Card title="Pull from Meta">
            <div className="space-y-3 text-sm text-muted">
              <p>Who actually responded to your ads over the last 12 months, by age and gender.</p>
              {metaConnected ? (
                <form action={suggestFromMeta}><SubmitButton pending="Pulling…" variant="secondary">Pull from Meta</SubmitButton></form>
              ) : (
                <p className="text-xs">Connect Meta on the Data &amp; connections tab first.</p>
              )}
            </div>
          </Card>
        </div>
      ) : null}

      {suggestions.length ? (
        <div className="grid gap-3 md:grid-cols-2">
          {suggestions.map((s, i) => (
            <div key={i} className="glass rounded-2xl p-5">
              <div className="flex items-start justify-between gap-3">
                <h3 className="text-[15px] font-semibold">{s.label}</h3>
                <Badge tone="gray">{SOURCE[s.source] ?? s.source}</Badge>
              </div>
              <p className="mt-1 text-[13px]">{describeTarget(s.target)}</p>
              <p className="mt-1 text-xs text-muted">{s.why}</p>
              {canEdit ? (
                <form action={applySuggestion} className="mt-3"><input type="hidden" name="i" value={i} /><Button variant="secondary">Use this</Button></form>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}

      <Card title="Set it yourself">
        <form action={saveCustomer} className="space-y-4">
          <fieldset disabled={!canEdit} className="space-y-4">
            <TargetFields defaults={t} />
            {t.description ? <input type="hidden" name="icp_description" value={t.description} /> : null}
            {canEdit ? <Button>Save customer</Button> : null}
          </fieldset>
        </form>
      </Card>
    </div>
  );
}
