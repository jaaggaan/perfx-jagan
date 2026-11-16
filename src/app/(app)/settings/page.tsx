import { cookies } from "next/headers";
import { getContext } from "@/lib/context";
import { createClient } from "@/lib/supabase/server";
import { cancelInvite, inviteMember, removeMember, updateMemberRole } from "@/app/actions/workspace";
import { createApiKey, revokeApiKey } from "@/app/actions/misc";
import { Badge, Button, Card, Field, PageHeader, Stat, Tabs, date, inr } from "@/components/ui";
import { ThemeToggle } from "@/components/theme-toggle";
import { getTheme } from "@/lib/theme";
import { ROLES } from "@/lib/config";
import { can } from "@/lib/permissions";

export default async function SettingsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const tab = (await searchParams).tab ?? "team";
  const theme = await getTheme();
  const ctx = await getContext();
  const supabase = await createClient();
  const wsId = ctx.workspace!.id;
  const brandIds = ctx.brands.map((b) => b.id);

  const [{ data: members }, { data: invites }, { data: keys }, { data: sims }, { data: consents }] = await Promise.all([
    supabase.from("workspace_members").select("user_id, role, profiles(email, full_name)").eq("workspace_id", wsId),
    supabase.from("workspace_invites").select("*").eq("workspace_id", wsId),
    supabase.from("score_api_keys").select("*").eq("workspace_id", wsId).order("created_at", { ascending: false }),
    brandIds.length ? supabase.from("simulations").select("cost_inr, created_at").in("brand_id", brandIds) : Promise.resolve({ data: [] as { cost_inr: number; created_at: string }[] }),
    brandIds.length ? supabase.from("brand_consents").select("*, brands(name)").in("brand_id", brandIds).order("accepted_at", { ascending: false }) : Promise.resolve({ data: [] }),
  ]);
  const newKey = (await cookies()).get("perfx_new_key")?.value;
  const canTeam = can(ctx, "manage_team");
  const canKeys = false; // Score API is internal for now (founder, 16 Nov 2026: no API or cost details in brand screens)
  const monthStart = new Date();
  monthStart.setDate(1);
  const monthSims = (sims ?? []).filter((s) => new Date(s.created_at) >= monthStart);

  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader eyebrow={ctx.workspace!.name} title="Settings" subtitle="Team, usage, appearance and integrations." />
      <Tabs
        active={tab}
        tabs={[
          { key: "team", label: "Team", href: "/settings" },
          { key: "usage", label: "Usage", href: "/settings?tab=usage" },
          { key: "appearance", label: "Appearance", href: "/settings?tab=appearance" },
          ...(canKeys ? [{ key: "api", label: "Score API", href: "/settings?tab=api" }] : []),
          { key: "consent", label: "Consent log", href: "/settings?tab=consent" },
        ]}
      />

      {tab === "team" ? (
      <Card title="Team">
        <table className="table">
          <thead><tr><th>Person</th><th>Role</th><th></th></tr></thead>
          <tbody>
            {(members ?? []).map((m) => {
              const p = m.profiles as unknown as { email: string | null; full_name: string | null } | null;
              return (
                <tr key={m.user_id}>
                  <td>{p?.full_name ?? p?.email ?? m.user_id}{m.user_id === ctx.userId ? " (you)" : ""}<div className="text-xs text-stone-400">{p?.email}</div></td>
                  <td>
                    {!canTeam ? ROLES[m.role as keyof typeof ROLES] : (
                    <form action={updateMemberRole} className="flex gap-2">
                      <input type="hidden" name="user_id" value={m.user_id} />
                      <select name="role" defaultValue={m.role} className="input w-56">{Object.entries(ROLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                      <Button variant="secondary">Save</Button>
                    </form>
                    )}
                  </td>
                  <td>{canTeam && m.user_id !== ctx.userId ? <form action={removeMember}><input type="hidden" name="user_id" value={m.user_id} /><Button variant="ghost">Remove</Button></form> : null}</td>
                </tr>
              );
            })}
            {(invites ?? []).map((i) => (
              <tr key={i.id}>
                <td>{i.email} <Badge tone="amber">invited</Badge></td>
                <td>{ROLES[i.role as keyof typeof ROLES]}</td>
                <td>{canTeam ? <form action={cancelInvite}><input type="hidden" name="id" value={i.id} /><Button variant="ghost">Cancel</Button></form> : null}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {canTeam ? (
        <form action={inviteMember} className="mt-4 flex items-end gap-2">
          <Field label="Invite by email"><input name="email" type="email" required className="input w-72" /></Field>
          <Field label="Role"><select name="role" className="input">{Object.entries(ROLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
          <Button>Invite</Button>
        </form>
        ) : <p className="mt-3 text-xs text-stone-500">Only the Founder / CMO can invite people or change roles.</p>}
      </Card>
      ) : null}

      {tab === "appearance" ? (
        <Card title="Appearance">
          <div className="flex flex-wrap items-center gap-4">
            <p className="text-sm text-muted">Light is the default. Your choice is saved in this browser.</p>
            <span className="ml-auto"><ThemeToggle initial={theme} /></span>
          </div>
        </Card>
      ) : null}

      {tab === "usage" ? (
      <Card title="Usage">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Stat label="Simulations this month" value={monthSims.length} />
          <Stat label="Simulations all time" value={(sims ?? []).length} />
          {false ? <Stat label="Team only · AI cost this month" value={inr(monthSims.reduce((s, x) => s + Number(x.cost_inr), 0), 2)} /> : null}
        </div>
      </Card>
      ) : null}

      {tab === "consent" ? (
      <Card title="Data consent log">
        <table className="table">
          <thead><tr><th>Brand</th><th>Version</th><th>Given</th><th>Withdrawn</th></tr></thead>
          <tbody>
            {(consents ?? []).map((c: { id: string; brands: { name: string } | null; consent_version: string; accepted_at: string; withdrawn_at: string | null }) => (
              <tr key={c.id}><td>{c.brands?.name}</td><td>{c.consent_version}</td><td>{date(c.accepted_at)}</td><td>{c.withdrawn_at ? date(c.withdrawn_at) : "–"}</td></tr>
            ))}
          </tbody>
        </table>
      </Card>
      ) : null}

      {canKeys && tab === "api" ? (
      <Card title="Score API keys">
        <p className="mb-3 text-sm text-stone-600">
          Lets an outside tool or a future agent submit ads for scoring: <code className="rounded bg-stone-100 px-1">POST /api/v1/score</code>, then poll <code className="rounded bg-stone-100 px-1">GET /api/v1/score/&#123;id&#125;</code> with <code className="rounded bg-stone-100 px-1">Authorization: Bearer pfx_…</code>.
        </p>
        {newKey ? <p className="mb-3 rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-sm">New key (copy it now, it is shown only for a minute): <code className="break-all font-mono">{newKey}</code></p> : null}
        <form action={createApiKey} className="mb-3 flex items-end gap-2">
          <Field label="Label"><input name="label" className="input w-64" placeholder="e.g. Agent prototype" /></Field>
          <Button variant="secondary">Create key</Button>
        </form>
        <table className="table">
          <thead><tr><th>Label</th><th>Key</th><th>Created</th><th></th></tr></thead>
          <tbody>
            {(keys ?? []).map((k) => (
              <tr key={k.id}>
                <td>{k.label}</td><td className="font-mono">{k.key_prefix}…</td><td>{date(k.created_at)}</td>
                <td>{k.revoked_at ? <Badge>revoked</Badge> : <form action={revokeApiKey}><input type="hidden" name="id" value={k.id} /><Button variant="ghost">Revoke</Button></form>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      ) : null}
    </div>
  );
}
