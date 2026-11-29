import Link from "next/link";
import { requireAdmin } from "@/lib/context";
import { createAdminClient } from "@/lib/supabase/admin";
import { generatePersonasAction, startBacktest } from "@/app/actions/admin";
import { SOURCES as SKELETON_SOURCES, SKELETON_VERSION } from "@/lib/personas/skeleton";
import { EnrichButton } from "@/components/enrich-button";
import { LoiDecision } from "@/components/loi-decision";
import { GrantAccessForm } from "@/components/grant-access-form";
import { revokeAccess, restoreAccess } from "@/app/actions/access";
import { buildDemoAction, deleteDemoAction, finishDemoAction, openDemoAction } from "@/app/actions/demo";
import { findDemo } from "@/lib/demo-workspace";
import { META_INTERESTS, PERSONA_GROUPS, QUESTION_SET_VERSION } from "@/lib/personas/schema";
import { Badge, Button, Card, Field, PageHeader, Tabs, date, inr } from "@/components/ui";
import { AdminOverview } from "@/components/admin-overview";
import { AdminAccuracy } from "@/components/admin-accuracy";
import { MODELS, PRESETS, VERSIONS, PERSONA_BATCH_SIZE, DEFAULT_COST_CAP_INR, COST_CAP, WORKSPACE_DAILY_CAP_INR, AGENCY_DAILY_CAP_INR } from "@/lib/config";

type SP = Promise<Record<string, string | undefined>>;

export const maxDuration = 60; // generating personas runs several AI calls

export default async function AdminPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const tab = sp.tab ?? "overview";
  const msg = sp.msg ?? null;
  const ctx = await requireAdmin();
  const db = createAdminClient();

  let body: React.ReactNode = null;

  if (tab === "overview") body = <AdminOverview />;
  if (tab === "accuracy") body = <AdminAccuracy />;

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
              <p className="text-xs text-stone-500">Past ads with a matched creative and a CTR. Pick 2–30. Real results stay hidden from the simulation.</p>
              <div className="max-h-72 overflow-y-auto rounded-xl border border-line p-3 text-sm">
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
    const list = personas ?? [];
    const notFilled = list.filter((p) => !p.enriched_at).length;
    const generated = list.filter((p) => p.generated_for).length;
    body = (
      <div className="space-y-6">
        <Card title={`Persona set ${VERSIONS.personaSet} · ${list.length} personas (${list.length - generated} hand-written, ${generated} generated)`}>
          <p className="mb-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">TEST ONLY: fictional personas for demoing the tool. Hidden from brands. Replaced by the synthetic Indian population (public data + our question set) in V0.</p>
          <div className="flex flex-wrap items-center gap-4">
            <EnrichButton remaining={notFilled} />
            <a href="/api/admin/personas/export" className="text-sm text-indigo-700 underline">Download CSV (for the master sheet)</a>
            <span className="text-xs text-stone-500">Question set {QUESTION_SET_VERSION}: {PERSONA_GROUPS.reduce((n, g) => n + g.fields.length, 0)} questions in {PERSONA_GROUPS.length} groups</span>
          </div>
        </Card>

        <Card title={`Population builder data (${SKELETON_VERSION})`}>
          <ul className="space-y-2 text-[13px]">
            {SKELETON_SOURCES.map((x) => (
              <li key={x.key}><span className="font-medium">{x.label}:</span> <span className="text-muted">{x.source}</span></li>
            ))}
          </ul>
        </Card>

        <Card title="Generate test personas for a segment">
          <form action={generatePersonasAction} className="grid gap-3 text-sm md:grid-cols-6">
            <label className="block"><span className="text-xs text-stone-500">How many (max 20)</span><input name="count" type="number" min={1} max={20} defaultValue={10} className="input" /></label>
            <label className="block"><span className="text-xs text-stone-500">Age from</span><input name="age_min" type="number" className="input" /></label>
            <label className="block"><span className="text-xs text-stone-500">Age to</span><input name="age_max" type="number" className="input" /></label>
            <div><span className="text-xs text-stone-500">Gender</span><div className="flex gap-2 pt-2"><label><input type="checkbox" name="gender" value="F" /> F</label><label><input type="checkbox" name="gender" value="M" /> M</label></div></div>
            <div className="md:col-span-2"><span className="text-xs text-stone-500">Tier</span><div className="flex gap-2 pt-2">{["Tier 1", "Tier 2", "Tier 3"].map((t) => <label key={t}><input type="checkbox" name="tier" value={t} /> {t}</label>)}</div></div>
            <div className="md:col-span-4"><span className="text-xs text-stone-500">Interests</span><div className="grid grid-cols-3 gap-1 pt-1">{META_INTERESTS.map((i) => <label key={i} className="text-xs"><input type="checkbox" name="interest" value={i} /> {i}</label>)}</div></div>
            <label className="block md:col-span-2"><span className="text-xs text-stone-500">Languages</span><input name="languages" className="input" placeholder="e.g. Hindi" /></label>
            <div className="md:col-span-6"><Button>Generate</Button></div>
          </form>
        </Card>

        <Card title="Personas">
          <div className="max-h-[70vh] overflow-y-auto">
            <table className="table">
              <thead><tr><th>Code</th><th>Person</th><th>Place</th><th>Income / month</th><th>Feed interests</th><th>Profile</th></tr></thead>
              <tbody>
                {list.map((p) => {
                  const prof = (p.profile ?? {}) as Record<string, string | null>;
                  return (
                    <tr key={p.id}>
                      <td>{p.code}{p.generated_for ? <Badge tone="indigo">generated</Badge> : null}</td>
                      <td>{p.name}, {p.age}{p.gender} · {p.occupation}</td>
                      <td>{p.city} ({p.tier})</td>
                      <td>{p.income}</td>
                      <td className="text-xs">{(p.meta_interests ?? []).join(", ")}</td>
                      <td className="max-w-md text-xs text-stone-600">
                        {p.enriched_at ? (
                          <details>
                            <summary className="cursor-pointer text-indigo-700">{p.summary?.slice(0, 80)}…</summary>
                            <dl className="mt-2 space-y-2">
                              {PERSONA_GROUPS.map((g) => (
                                <div key={g.key}>
                                  <dt className="font-medium text-stone-800">{g.label}</dt>
                                  {g.fields.map((f) => <dd key={f.key}><span className="text-stone-400">{f.label}:</span> {prof[f.key] ?? "–"}</dd>)}
                                </div>
                              ))}
                            </dl>
                          </details>
                        ) : (
                          <span className="text-amber-700">Question set not filled yet · {p.summary}</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    );
  }

  if (tab === "leads") {
    const { data: leads } = await db.from("contact_requests").select("id, name, email, company, role, ad_spend, topic, message, status, created_at").order("created_at", { ascending: false }).limit(200);
    body = (
      <Card title={`Website contact requests · ${leads?.length ?? 0}`}>
        {leads?.length ? (
          <table className="table">
            <thead><tr><th>When</th><th>Name</th><th>Email</th><th>Company</th><th>Topic</th><th>Ad spend</th><th>Message</th><th>Access</th></tr></thead>
            <tbody>
              {leads.map((l) => (
                <tr key={l.id}>
                  <td>{date(l.created_at)}</td>
                  <td>{l.name}{l.role ? <div className="text-xs text-stone-500">{l.role}</div> : null}</td>
                  <td><a className="text-indigo-700" href={`mailto:${l.email}`}>{l.email}</a></td>
                  <td>{l.company}</td>
                  <td><Badge tone="indigo">{l.topic ?? "demo"}</Badge></td>
                  <td>{l.ad_spend}</td>
                  <td className="max-w-xs whitespace-pre-wrap text-xs">{l.message}</td>
                  <td>{l.status === "contacted" ? <Badge tone="green">done</Badge> : <GrantAccessForm compact email={l.email} name={l.name} company={l.company ?? ""} contactId={l.id} />}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="text-sm text-stone-500">No requests yet. They arrive from the Contact page on the website.</p>
        )}
      </Card>
    );
  }

  if (tab === "signups") {
    // Every letter of intent from perfx.digimuse.in/early-access, with all details, in one list.
    const { data: rows } = await db
      .from("brand_signups")
      .select("id, interest, name, email, phone, title, company, legal_name, website, category, signup_as, ad_spend, agency_accounts, agency_avg_spend, data_access, message, consents, consent_version, signature_name, signed_text, signed_at, ip, created_at, confirmed_at, status, decided_at")
      .order("created_at", { ascending: false })
      .limit(500);
    const at = (x: string | null) => (x ? new Date(x).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" }) : "–");
    const confirmed = rows?.filter((r) => r.confirmed_at) ?? [];
    body = (
      <Card title={`Letters of intent · ${confirmed.length} confirmed (${confirmed.filter((r) => !r.signup_as || r.signup_as === "brand").length} brands · ${confirmed.filter((r) => r.signup_as === "agency").length} agencies · ${confirmed.filter((r) => r.signup_as === "freelancer").length} freelancers) · ${rows?.filter((r) => r.status !== "accepted" && r.status !== "rejected").length ?? 0} waiting · ${rows?.filter((r) => r.status === "accepted").length ?? 0} accepted · ${rows?.filter((r) => r.status === "rejected").length ?? 0} rejected · ${confirmed.filter((r) => r.interest === "backtest").length} want a back-test`}>
        <div className="mb-3 flex justify-end">
          <span className="mr-auto self-center text-xs text-stone-500">Accept and Reject only record your decision. Only Give access (asks you to confirm) creates a PerfX login.</span>
          <a href="/api/admin/loi/export" className="rounded-lg border border-stone-300 px-3 py-1.5 text-xs font-medium hover:bg-stone-50">Download CSV</a>
        </div>
        {rows?.length ? (
          <div className="overflow-x-auto">
            <table className="table">
              <thead><tr><th>#</th><th>Signed + confirmed (IST)</th><th>Name / role</th><th>Email</th><th>Phone</th><th>Brand / agency</th><th>Legal name</th><th>Website</th><th>Category</th><th>Ad spend</th><th>Back-test</th><th>Note</th><th>Consents</th><th>Letter</th><th>Decision</th></tr></thead>
              <tbody>
                {rows.map((r, i) => {
                  const c = (r.consents ?? {}) as Record<string, boolean>;
                  return (
                    <tr key={r.id} className="align-top">
                      <td className="text-xs text-stone-400">{rows.length - i}</td>
                      <td className="whitespace-nowrap text-xs">{r.confirmed_at ? <Badge tone="green">Confirmed</Badge> : <Badge tone="gray">Not confirmed</Badge>}<div className="mt-1">{at(r.confirmed_at ?? r.signed_at ?? r.created_at)}</div></td>
                      <td>{r.name}<div className="text-xs text-stone-500">{r.title}</div></td>
                      <td className="text-xs"><a className="text-indigo-700" href={`mailto:${r.email}`}>{r.email}</a></td>
                      <td className="whitespace-nowrap text-xs">{r.phone ? <a className="text-indigo-700" href={`tel:${r.phone}`}>{r.phone}</a> : "–"}</td>
                      <td>{r.company}<div className="mt-1"><Badge tone={r.signup_as === "agency" ? "indigo" : r.signup_as === "freelancer" ? "amber" : "gray"}>{r.signup_as === "agency" ? "Agency" : r.signup_as === "freelancer" ? "Freelancer" : "Brand"}</Badge></div></td>
                      <td className="text-xs">{r.legal_name ?? "–"}</td>
                      <td className="text-xs">{r.website ?? "–"}</td>
                      <td className="text-xs">{r.category ?? "–"}</td>
                      <td className="text-xs">{r.signup_as === "agency" || r.signup_as === "freelancer" ? <>{r.agency_accounts} accounts<div className="text-stone-500">avg {r.agency_avg_spend} each</div></> : (r.ad_spend ?? "–")}</td>
                      <td className="text-xs">{r.interest === "backtest" ? <><Badge tone="indigo">Yes</Badge><div className="mt-1 text-stone-500">{r.data_access}</div></> : "No"}</td>
                      <td className="max-w-[220px] whitespace-pre-wrap text-xs text-stone-600">{r.message ?? "–"}</td>
                      <td className="text-xs">{Object.entries(c).map(([k, v]) => <div key={k}>{v ? "✓" : "✗"} {k}</div>)}<div className="text-[10px] text-stone-400">{r.consent_version}</div></td>
                      <td className="text-xs">
                        {r.signed_text ? (
                          <details><summary className="cursor-pointer text-indigo-700">View letter</summary>
                            <pre className="mt-1 max-w-md whitespace-pre-wrap text-[11px]">{r.signed_text}</pre>
                            <div className="text-[11px] text-stone-500">Signed “{r.signature_name}” · {at(r.signed_at)} · IP {r.ip ?? "?"}</div>
                          </details>
                        ) : "–"}
                      </td>
                      <td><LoiDecision id={r.id} status={r.status} email={r.email} />{r.decided_at ? <div className="mt-1 text-[10px] text-stone-400">{at(r.decided_at)}</div> : null}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-stone-500">No letters yet. They arrive from perfx.digimuse.in/early-access.</p>
        )}
      </Card>
    );
  }

  if (tab === "demo") {
    const demo = await findDemo(ctx.userId);
    const allDone = !!demo && demo.sims.length > 0 && demo.sims.every((x) => ["done", "capped"].includes(String(x.status)));
    body = (
      <Card title="Demo brand (for showing PerfX to people)">
        <p className="mb-4 text-sm text-stone-500">
          A fictional skincare brand, <b>Kesar &amp; Clay (sample)</b>, added to your current workspace next to your real brands, with an ideal customer, 6 creatives, 16 past ads, 3 ideas and 3 simulations. The simulations are real runs on the real audience pool (about ₹300–400 of AI in total 🔴). Ledger results and the micro-test are sample numbers, marked as such.
        </p>
        {msg ? <p className="mb-4 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-sm text-indigo-900">{msg}</p> : null}
        {!demo ? (
          <form action={buildDemoAction}>
            <button className="btn-primary rounded-xl px-4 py-2 text-sm font-semibold">Build demo brand</button>
          </form>
        ) : (
          <div className="space-y-4">
            <table className="table">
              <thead><tr><th>Simulation</th><th>Status</th><th>Progress</th><th>AI cost</th></tr></thead>
              <tbody>
                {demo.sims.map((x) => (
                  <tr key={x.id}>
                    <td><a className="text-indigo-700" href={`/simulations/${x.id}`}>{x.name}</a></td>
                    <td><Badge tone={["done", "capped"].includes(String(x.status)) ? "green" : "indigo"}>{String(x.status)}</Badge></td>
                    <td>{x.done_calls}/{x.total_calls}</td>
                    <td>₹{Number(x.cost_inr ?? 0).toFixed(0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="flex flex-wrap gap-2">
              <form action={openDemoAction}><button className="btn-primary rounded-xl px-4 py-2 text-sm font-semibold">Open demo brand</button></form>
              {!demo.finished ? (
                <form action={finishDemoAction}>
                  <button disabled={!allDone} className="rounded-xl border border-line-strong px-4 py-2 text-sm font-medium disabled:opacity-50" title={allDone ? "" : "Waits for all 3 simulations to finish"}>Finish demo (ledger, micro-test, questions, analysis)</button>
                </form>
              ) : <Badge tone="green">finished</Badge>}
              <form action={deleteDemoAction}><button className="rounded-xl px-4 py-2 text-sm font-medium text-red-600 hover:bg-red-50">Delete demo</button></form>
            </div>
            <p className="text-xs text-stone-500">Switch between the demo and your real brands from the brand picker in the sidebar.</p>
          </div>
        )}
      </Card>
    );
  }

  if (tab === "access") {
    const { data: list } = await db.auth.admin.listUsers({ page: 1, perPage: 500 });
    const { data: members } = await db.from("workspace_members").select("user_id, workspaces(name)");
    const wsByUser = (members ?? []).reduce<Record<string, string[]>>((m, r) => {
      const n = (r.workspaces as unknown as { name: string } | null)?.name;
      if (n) (m[r.user_id] ??= []).push(n);
      return m;
    }, {});
    const users = [...(list?.users ?? [])].sort((a, b) => (b.created_at ?? "").localeCompare(a.created_at ?? ""));
    body = (
      <div className="space-y-6">
        <Card title="Give someone access">
          <p className="mb-4 text-sm text-stone-500">PerfX is invite-only: public sign-up is off. Add a work email here and that person can log in at /login with a code. Workspace owners can also invite teammates from Settings → Team.</p>
          <GrantAccessForm />
        </Card>
        <Card title={`People with access · ${users.length}`}>
          <table className="table">
            <thead><tr><th>Email</th><th>Name / company</th><th>Workspaces</th><th>Added</th><th>Last log-in</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {users.map((u) => {
                const meta = (u.user_metadata ?? {}) as { full_name?: string; company?: string; access_given_by?: string };
                const banned = !!(u as { banned_until?: string | null }).banned_until && new Date((u as { banned_until?: string }).banned_until!) > new Date();
                return (
                  <tr key={u.id}>
                    <td>{u.email}</td>
                    <td>{meta.full_name ?? ""}{meta.company ? <div className="text-xs text-stone-500">{meta.company}</div> : null}</td>
                    <td className="text-xs">{(wsByUser[u.id] ?? []).join(", ") || "—"}</td>
                    <td>{date(u.created_at)}{meta.access_given_by ? <div className="text-xs text-stone-500">by {meta.access_given_by}</div> : null}</td>
                    <td>{u.last_sign_in_at ? date(u.last_sign_in_at) : "Never"}</td>
                    <td>{banned ? <Badge tone="red">access removed</Badge> : <Badge tone="green">active</Badge>}</td>
                    <td>
                      <form action={banned ? restoreAccess : revokeAccess}>
                        <input type="hidden" name="user_id" value={u.id} />
                        <button className="text-xs font-medium text-indigo-700 hover:underline">{banned ? "Restore" : "Remove access"}</button>
                      </form>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      </div>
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
            <tr><td>Enrich / generate prompts</td><td>{VERSIONS.enrichPrompt} / {VERSIONS.generatePrompt}</td></tr>
            <tr><td>Question set</td><td>{QUESTION_SET_VERSION}</td></tr>
            <tr><td>Persona set</td><td>{VERSIONS.personaSet}</td></tr>
            <tr><td>Reaction model</td><td>{MODELS.reactions}</td></tr>
            <tr><td>Copy model</td><td>{MODELS.copy}</td></tr>
            <tr><td>Tagging model</td><td>{MODELS.tagging}</td></tr>
            <tr><td>Personas per call</td><td>{PERSONA_BATCH_SIZE}</td></tr>
            <tr><td>Presets</td><td>{Object.values(PRESETS).map((p) => `${p.label}: ${p.agents} × ${p.runs}`).join(" · ")}</td></tr>
            <tr><td>Cost cap per run</td><td>{inr(COST_CAP.perAd)} per ad · min {inr(COST_CAP.floor)} · max {inr(COST_CAP.ceiling)} (old default {inr(DEFAULT_COST_CAP_INR)} for re-runs)</td></tr>
            <tr><td>Daily cap per workspace</td><td>{inr(WORKSPACE_DAILY_CAP_INR)} · agencies {inr(AGENCY_DAILY_CAP_INR)}</td></tr>
          </tbody>
        </table>
        <p className="mt-3 text-xs text-stone-500">Change these in src/lib/config.ts (or env vars for models and persona set). Bump the version when a prompt changes.</p>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="PerfX team only" title="Admin console" subtitle="Everything across every workspace: users, brands, tests, the audience pool, AI spend and accuracy. Nothing here is visible to brands." />
      <Tabs
        active={tab}
        tabs={[
          { key: "overview", label: "Overview", href: "/admin" },
          { key: "accuracy", label: "Accuracy", href: "/admin?tab=accuracy" },
          { key: "runs", label: "Run monitor", href: "/admin?tab=runs" },
          { key: "backtest", label: "Back-test", href: "/admin?tab=backtest" },
          { key: "personas", label: "Population", href: "/admin?tab=personas" },
          { key: "versions", label: "Versions", href: "/admin?tab=versions" },
          { key: "access", label: "Access", href: "/admin?tab=access" },
          { key: "demo", label: "Demo brand", href: "/admin?tab=demo" },
          { key: "leads", label: "Website requests", href: "/admin?tab=leads" },
          { key: "signups", label: "Letters of intent", href: "/admin?tab=signups" },
        ]}
      />
      {body}
    </div>
  );
}
