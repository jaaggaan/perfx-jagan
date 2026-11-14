import Link from "next/link";
import { requireAdmin } from "@/lib/context";
import { createAdminClient } from "@/lib/supabase/admin";
import { startBacktest } from "@/app/actions/admin";
import { Badge, Button, Card, Field, PageHeader, date, inr } from "@/components/ui";
import { MODELS, PRESETS, VERSIONS, PERSONA_BATCH_SIZE, DEFAULT_COST_CAP_INR } from "@/lib/config";

type SP = Promise<Record<string, string | undefined>>;

export default async function AdminPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const tab = sp.tab ?? "runs";
  await requireAdmin();
  const db = createAdminClient();
  const tabCls = (t: string) => `rounded-md px-3 py-1.5 text-sm ${tab === t ? "bg-white shadow-sm font-medium" : "text-stone-600"}`;

  let body: React.ReactNode = null;

  if (tab === "runs") {
    const { data: sims } = await db
      .from("simulations")
      .select("id, name, goal, status, source, cost_inr, done_calls, total_calls, created_at, brands(name)")
      .order("created_at", { ascending: false })
      .limit(100);
    const { data: failed } = await db.from("sim_jobs").select("simulation_id").eq("status", "failed");
    const failedBySim = (failed ?? []).reduce<Record<string, number>>((m, j) => ((m[j.simulation_id] = (m[j.simulation_id] ?? 0) + 1), m), {});
    const total = (sims ?? []).reduce((s, x) => s + Number(x.cost_inr), 0);
    body = (
      <Card title={`Last 100 runs · total cost ${inr(total, 2)}`}>
        <table className="table">
          <thead><tr><th>Run</th><th>Brand</th><th>Source</th><th>Status</th><th>Calls</th><th>Failed calls</th><th>Cost</th><th>Created</th></tr></thead>
          <tbody>
            {(sims ?? []).map((s) => (
              <tr key={s.id}>
                <td>{s.goal === "backtest" ? <Link className="text-indigo-700" href={`/admin/backtest/${s.id}`}>{s.name}</Link> : s.name}</td>
                <td>{(s.brands as unknown as { name: string } | null)?.name}</td>
                <td>{s.source}</td>
                <td><Badge tone={s.status === "done" ? "green" : s.status === "failed" ? "red" : "indigo"}>{s.status}</Badge></td>
                <td>{s.done_calls}/{s.total_calls}</td>
                <td>{failedBySim[s.id] ? <Badge tone="red">{failedBySim[s.id]}</Badge> : 0}</td>
                <td>{inr(s.cost_inr, 2)}</td>
                <td>{date(s.created_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    );
  }

  if (tab === "backtest") {
    const { data: brands } = await db.from("brands").select("id, name").order("name");
    const brandId = sp.brand ?? brands?.[0]?.id;
    const { data: ads } = brandId
      ? await db.from("past_ads").select("id, ad_name, ctr, spend_inr, creative_id").eq("brand_id", brandId).not("creative_id", "is", null).not("ctr", "is", null).order("spend_inr", { ascending: false })
      : { data: [] };
    const { data: tests } = await db.from("simulations").select("id, name, status, created_at, brands(name)").eq("goal", "backtest").order("created_at", { ascending: false });
    body = (
      <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <Card title="New back-test">
          <form className="mb-4 flex items-end gap-2">
            <input type="hidden" name="tab" value="backtest" />
            <Field label="Brand">
              <select name="brand" defaultValue={brandId} className="input">
                {(brands ?? []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </Field>
            <Button variant="secondary">Load ads</Button>
          </form>
          {brandId ? (
            <form action={startBacktest} className="space-y-3">
              <input type="hidden" name="brand_id" value={brandId} />
              <Field label="Name"><input name="name" className="input" /></Field>
              <p className="text-xs text-stone-500">Past ads with a matched creative and a CTR. Pick 10–30. Real results stay hidden from the simulation.</p>
              <div className="max-h-72 overflow-y-auto rounded border border-stone-200 p-2 text-sm">
                {(ads ?? []).map((a) => (
                  <label key={a.id} className="flex items-center gap-2">
                    <input type="checkbox" name="past_ad_id" value={a.id} defaultChecked /> {a.ad_name} <span className="text-stone-400">· {inr(a.spend_inr)}</span>
                  </label>
                ))}
                {!ads?.length ? <p className="text-stone-400">No eligible ads for this brand.</p> : null}
              </div>
              <Field label="Preset">
                <select name="preset" className="input">
                  {Object.entries(PRESETS).map(([k, p]) => <option key={k} value={k}>{p.label}</option>)}
                </select>
              </Field>
              <Button>Run back-test</Button>
            </form>
          ) : null}
        </Card>
        <Card title="Back-tests">
          <ul className="space-y-2 text-sm">
            {(tests ?? []).map((t) => (
              <li key={t.id}><Link href={`/admin/backtest/${t.id}`} className="text-indigo-700">{t.name}</Link> · {(t.brands as unknown as { name: string } | null)?.name} · <Badge>{t.status}</Badge> · {date(t.created_at)}</li>
            ))}
          </ul>
        </Card>
      </div>
    );
  }

  if (tab === "personas") {
    const { data: personas } = await db.from("personas").select("*").eq("set_version", VERSIONS.personaSet).order("code");
    body = (
      <Card title={`Persona set ${VERSIONS.personaSet} · ${personas?.length ?? 0} personas`}>
        <p className="mb-3 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">TEST ONLY: fictional dummy personas for demoing the tool. Hidden from brands. Replaced by real twins / synthetic users in V0.</p>
        <div className="max-h-[70vh] overflow-y-auto">
          <table className="table">
            <thead><tr><th>Code</th><th>Person</th><th>Place</th><th>Languages</th><th>Price</th><th>Summary</th></tr></thead>
            <tbody>
              {(personas ?? []).map((p) => (
                <tr key={p.id}>
                  <td>{p.code}</td>
                  <td>{p.name}, {p.age}{p.gender} · {p.occupation}</td>
                  <td>{p.city} ({p.tier})</td>
                  <td>{p.languages}</td>
                  <td>{p.price_sensitivity}</td>
                  <td className="max-w-md text-xs text-stone-600">{p.summary}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    );
  }

  if (tab === "versions") {
    body = (
      <Card title="Engine settings in use">
        <table className="table">
          <tbody>
            <tr><td>Engine version</td><td>{VERSIONS.engine}</td></tr>
            <tr><td>Reaction prompt</td><td>{VERSIONS.reactionPrompt}</td></tr>
            <tr><td>Copy prompt</td><td>{VERSIONS.copyPrompt}</td></tr>
            <tr><td>Tagging prompt</td><td>{VERSIONS.taggingPrompt}</td></tr>
            <tr><td>Persona set</td><td>{VERSIONS.personaSet}</td></tr>
            <tr><td>Reaction model</td><td>{MODELS.reactions}</td></tr>
            <tr><td>Copy model</td><td>{MODELS.copy}</td></tr>
            <tr><td>Tagging model</td><td>{MODELS.tagging}</td></tr>
            <tr><td>Personas per call</td><td>{PERSONA_BATCH_SIZE}</td></tr>
            <tr><td>Presets</td><td>{Object.values(PRESETS).map((p) => `${p.label}: ${p.agents} × ${p.runs}`).join(" · ")}</td></tr>
            <tr><td>Default cost cap</td><td>{inr(DEFAULT_COST_CAP_INR)}</td></tr>
          </tbody>
        </table>
        <p className="mt-3 text-xs text-stone-500">Change these in src/lib/config.ts (or env vars for models and persona set). Bump the version when a prompt changes.</p>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Admin" subtitle="PerfX team only: runs, back-tests, test personas, versions." />
      <div className="inline-flex gap-1 rounded-lg bg-stone-200/70 p-1">
        <Link href="/admin" className={tabCls("runs")}>Run monitor</Link>
        <Link href="/admin?tab=backtest" className={tabCls("backtest")}>Back-test</Link>
        <Link href="/admin?tab=personas" className={tabCls("personas")}>Test personas</Link>
        <Link href="/admin?tab=versions" className={tabCls("versions")}>Versions</Link>
      </div>
      {body}
    </div>
  );
}
