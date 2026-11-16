import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import { VERSIONS } from "@/lib/config";
import { Badge, Card, date, inr } from "@/components/ui";

/** PerfX team overview: users, brands, tests, ads, audience pool, AI spend and results, across every workspace. */
export async function AdminOverview() {
  const db = createAdminClient();
  const now = Date.now();
  const DAY = 86_400_000;
  const since = (days: number) => (iso: string | null | undefined) => Boolean(iso) && now - new Date(iso!).getTime() <= days * DAY;
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime();

  const [usersRes, { data: workspaces }, { data: brands }, { data: sims }, opts, creatives, pastAds, reactions, { data: personas }, { data: winners }, { data: ledger }, { data: leads }, { data: members }] = await Promise.all([
    db.auth.admin.listUsers({ perPage: 1000 }),
    db.from("workspaces").select("id, name, kind, created_at"),
    db.from("brands").select("id, name, workspace_id, created_at"),
    db.from("simulations").select("id, name, brand_id, status, goal, source, cost_inr, created_at, agents_per_run, blind_pick_option_id").order("created_at", { ascending: false }).limit(5000),
    db.from("simulation_options").select("id", { count: "exact", head: true }),
    db.from("creatives").select("id", { count: "exact", head: true }),
    db.from("past_ads").select("id", { count: "exact", head: true }),
    db.from("sim_reactions").select("id", { count: "exact", head: true }),
    db.from("personas").select("persona_type, pool_status").eq("set_version", VERSIONS.personaSet).limit(20000),
    db.from("sim_results").select("simulation_id, option_id, win_chance").eq("rank", 1),
    db.from("ledger_entries").select("status, is_demo"),
    db.from("contact_requests").select("id, name, email, company, topic, status, created_at").order("created_at", { ascending: false }).limit(50),
    db.from("workspace_members").select("workspace_id, user_id"),
  ]);
  const users = usersRes.data?.users ?? [];
  const S = sims ?? [];
  const real = S.filter((s) => s.goal !== "backtest" && s.source === "app");
  const finished = real.filter((s) => ["done", "capped"].includes(s.status));
  const spend = S.reduce((a, s) => a + Number(s.cost_inr), 0);
  const spendMonth = S.filter((s) => new Date(s.created_at).getTime() >= monthStart).reduce((a, s) => a + Number(s.cost_inr), 0);
  const winBySim = new Map((winners ?? []).map((w) => [w.simulation_id, w]));
  const clear = finished.filter((s) => Number(winBySim.get(s.id)?.win_chance ?? 0) >= 0.8).length;
  const picked = finished.filter((s) => s.blind_pick_option_id);
  const agreed = picked.filter((s) => winBySim.get(s.id)?.option_id === s.blind_pick_option_id).length;
  const pool = personas ?? [];
  const live = pool.filter((p) => p.pool_status !== "rejected");
  const L = (ledger ?? []).filter((l) => !l.is_demo);
  const checked = L.filter((l) => l.status === "hit" || l.status === "miss");
  const newLeads = (leads ?? []).filter((l) => l.status === "new");

  // Last 14 days of runs
  const days = Array.from({ length: 14 }, (_, i) => {
    const d = new Date(now - (13 - i) * DAY);
    const key = d.toISOString().slice(0, 10);
    const day = S.filter((s) => s.created_at.slice(0, 10) === key);
    return { key, label: d.toLocaleDateString("en-IN", { day: "numeric", month: "short" }), runs: day.length, cost: day.reduce((a, s) => a + Number(s.cost_inr), 0) };
  });
  const maxRuns = Math.max(1, ...days.map((d) => d.runs));

  // Per brand
  const wsById = new Map((workspaces ?? []).map((w) => [w.id, w]));
  const brandRows = (brands ?? []).map((b) => {
    const bs = S.filter((s) => s.brand_id === b.id);
    const ws = wsById.get(b.workspace_id);
    return {
      b,
      ws,
      people: (members ?? []).filter((m) => m.workspace_id === b.workspace_id).length,
      tests: bs.filter((s) => s.goal !== "backtest").length,
      done: bs.filter((s) => ["done", "capped"].includes(s.status)).length,
      spend: bs.reduce((a, s) => a + Number(s.cost_inr), 0),
      last: bs[0]?.created_at ?? null,
    };
  }).sort((a, z) => (z.last ?? "").localeCompare(a.last ?? ""));

  return (
    <div className="space-y-6">
      <Section title="People">
        <K label="Users with access" value={users.filter((u) => !isBanned(u)).length} hint={`${users.filter(isBanned).length} removed`} />
        <K label="Active last 7 days" value={users.filter((u) => since(7)(u.last_sign_in_at)).length} hint="signed in" />
        <K label="Active last 30 days" value={users.filter((u) => since(30)(u.last_sign_in_at)).length} hint="signed in" />
        <K label="Access requests waiting" value={newLeads.length} hint={newLeads.length ? "see Website requests" : "none"} href={newLeads.length ? "/admin?tab=leads" : undefined} tone={newLeads.length ? "amber" : undefined} />
      </Section>

      <Section title="Brands and usage">
        <K label="Workspaces" value={(workspaces ?? []).length} hint={kinds(workspaces ?? [])} />
        <K label="Brands" value={(brands ?? []).length} hint={`${brandRows.filter((r) => since(30)(r.last)).length} tested in last 30 days`} />
        <K label="Tests run" value={real.length} hint={`${real.filter((s) => since(7)(s.created_at)).length} this week · ${finished.length} finished`} />
        <K label="Ads tested" value={opts.count ?? 0} hint={`${creatives.count ?? 0} uploaded · ${pastAds.count ?? 0} past ads`} />
      </Section>

      <Section title="Audience and results">
        <K label="Audience pool" value={live.length} hint={`${live.filter((p) => p.persona_type === "b2c").length} consumers · ${live.filter((p) => p.persona_type === "b2b").length} business buyers`} />
        <K label="Reactions collected" value={reactions.count ?? 0} hint="one per person per ad" />
        <K label="Clear winners" value={finished.length ? `${Math.round((clear / finished.length) * 100)}%` : "–"} hint={`${clear} of ${finished.length} tests`} />
        <K label="Brand's pick = winner" value={picked.length ? `${Math.round((agreed / picked.length) * 100)}%` : "–"} hint={`${agreed} of ${picked.length} blind picks`} />
      </Section>

      <Section title="Spend and accuracy">
        <K label="AI spend, all time" value={inr(spend, 0)} hint={`${inr(S.length ? spend / S.length : 0, 2)} per run`} />
        <K label="AI spend, this month" value={inr(spendMonth, 0)} />
        <K label="Predictions checked live" value={checked.length} hint={`${L.length} locked in the ledger`} />
        <K label="Live hit rate" value={checked.length >= 10 ? `${Math.round((checked.filter((l) => l.status === "hit").length / checked.length) * 100)}%` : "Collecting"} hint="shown after 10 checks" />
      </Section>

      <Card title="Runs, last 14 days">
        <div className="flex h-40 items-end gap-1.5">
          {days.map((d) => (
            <div key={d.key} className="group flex flex-1 flex-col items-center justify-end gap-1" title={`${d.label}: ${d.runs} runs · ${inr(d.cost, 2)}`}>
              <span className="text-[11px] tabular-nums text-faint">{d.runs || ""}</span>
              <div className="w-full rounded-t-md bg-gradient-to-t from-indigo-500 to-sky-400" style={{ height: `${(d.runs / maxRuns) * 100}%`, minHeight: d.runs ? 4 : 1, opacity: d.runs ? 1 : 0.2 }} />
              <span className="whitespace-nowrap text-[10px] text-faint">{d.label}</span>
            </div>
          ))}
        </div>
      </Card>

      <Card title="Every brand">
        <div className="overflow-x-auto">
          <table className="table min-w-[820px]">
            <thead><tr><th>Brand</th><th>Workspace</th><th className="text-right">People</th><th className="text-right">Tests</th><th className="text-right">Finished</th><th className="text-right">AI spend</th><th>Last test</th><th>Added</th></tr></thead>
            <tbody>
              {brandRows.map((r) => (
                <tr key={r.b.id}>
                  <td className="font-medium">{r.b.name}</td>
                  <td className="text-muted">{r.ws?.name ?? "–"} <Badge>{r.ws?.kind ?? "?"}</Badge></td>
                  <td className="text-right tabular-nums">{r.people}</td>
                  <td className="text-right tabular-nums">{r.tests}</td>
                  <td className="text-right tabular-nums">{r.done}</td>
                  <td className="whitespace-nowrap text-right tabular-nums">{inr(r.spend, 2)}</td>
                  <td className="whitespace-nowrap text-muted">{r.last ? date(r.last) : "never"}</td>
                  <td className="whitespace-nowrap text-muted">{date(r.b.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card title="Users" actions={<Link href="/admin?tab=access" className="text-sm text-indigo-700">Manage access →</Link>}>
        <div className="overflow-x-auto">
          <table className="table min-w-[640px]">
            <thead><tr><th>Email</th><th>Workspaces</th><th>Last sign-in</th><th>Status</th></tr></thead>
            <tbody>
              {[...users].sort((a, z) => (z.last_sign_in_at ?? "").localeCompare(a.last_sign_in_at ?? "")).slice(0, 25).map((u) => (
                <tr key={u.id}>
                  <td>{u.email}</td>
                  <td className="text-muted">{(members ?? []).filter((m) => m.user_id === u.id).map((m) => wsById.get(m.workspace_id)?.name).filter(Boolean).join(", ") || "–"}</td>
                  <td className="whitespace-nowrap text-muted">{u.last_sign_in_at ? date(u.last_sign_in_at) : "never"}</td>
                  <td>{isBanned(u) ? <Badge tone="red">removed</Badge> : since(7)(u.last_sign_in_at) ? <Badge tone="green">active</Badge> : <Badge>quiet</Badge>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card title="Latest tests" actions={<Link href="/admin?tab=runs" className="text-sm text-indigo-700">Run monitor →</Link>}>
        <div className="overflow-x-auto">
          <table className="table min-w-[720px]">
            <thead><tr><th>Test</th><th>Brand</th><th>Status</th><th className="text-right">People</th><th className="text-right">Win chance</th><th className="text-right">AI cost</th><th>Date</th></tr></thead>
            <tbody>
              {S.slice(0, 15).map((s) => (
                <tr key={s.id}>
                  <td className="max-w-[18rem] truncate">{s.name}</td>
                  <td className="text-muted">{(brands ?? []).find((b) => b.id === s.brand_id)?.name ?? "–"}</td>
                  <td><Badge tone={s.status === "done" ? "green" : s.status === "failed" ? "red" : s.status === "capped" ? "amber" : "indigo"}>{s.status}</Badge></td>
                  <td className="text-right tabular-nums">{s.agents_per_run}</td>
                  <td className="text-right tabular-nums">{winBySim.get(s.id)?.win_chance !== undefined && winBySim.get(s.id)?.win_chance !== null ? `${Math.round(Number(winBySim.get(s.id)!.win_chance) * 100)}%` : "–"}</td>
                  <td className="whitespace-nowrap text-right tabular-nums">{inr(s.cost_inr, 2)}</td>
                  <td className="whitespace-nowrap text-muted">{date(s.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

function isBanned(u: { banned_until?: string | null }) {
  return Boolean(u.banned_until && new Date(u.banned_until).getTime() > Date.now());
}
function kinds(ws: { kind: string }[]) {
  const c = (k: string) => ws.filter((w) => w.kind === k).length;
  return `${c("brand")} brand · ${c("agency")} agency · ${c("master")} master`;
}
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="eyebrow mb-2">{title}</div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{children}</div>
    </div>
  );
}
function K({ label, value, hint, href, tone }: { label: string; value: number | string; hint?: string; href?: string; tone?: "amber" }) {
  const body = (
    <div className={`glass h-full rounded-2xl p-5 ${tone === "amber" ? "ring-1 ring-amber-400/50" : ""}`}>
      <div className="text-xs text-muted">{label}</div>
      <div className="mt-1.5 text-3xl font-semibold tabular-nums">{typeof value === "number" ? value.toLocaleString("en-IN") : value}</div>
      {hint ? <div className="mt-1 text-xs text-faint">{hint}</div> : null}
    </div>
  );
  return href ? <Link href={href} className="block">{body}</Link> : body;
}
