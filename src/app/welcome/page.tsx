import { PendingButton } from "@/components/button";
import { redirect } from "next/navigation";
import { getContext } from "@/lib/context";
import { createWorkspace } from "@/app/actions/workspace";
import { ROLES } from "@/lib/config";
import { createClient } from "@/lib/supabase/server";

export default async function WelcomePage() {
  const ctx = await getContext();
  if (ctx.workspace) redirect("/home");
  // Prefill from the sign-up form (name + company are stored on the account)
  const {
    data: { user },
  } = await (await createClient()).auth.getUser();
  const meta = (user?.user_metadata ?? {}) as { full_name?: string; company?: string };
  const first = meta.full_name?.trim().split(/\s+/)[0];

  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <form action={createWorkspace} className="w-full max-w-md space-y-4 glass rounded-2xl p-8">
        <div>
          <h1 className="text-xl font-semibold">{first ? `Welcome, ${first}. ` : ""}Set up your workspace</h1>
          <p className="mt-1 text-sm text-stone-500">A workspace holds your brands and team. Agencies can add many brands to one workspace.</p>
        </div>
        <label className="block">
          <span className="label">Workspace name</span>
          <input name="name" required defaultValue={meta.company ?? ""} placeholder="e.g. Acme Foods" className="input" />
        </label>
        <label className="block">
          <span className="label">Your role (pick Founder / CMO to manage the team, consent and API keys)</span>
          <select name="role" className="input" defaultValue="founder_cmo">
            {Object.entries(ROLES).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <PendingButton className="btn-primary h-11 w-full rounded-xl text-sm font-semibold disabled:opacity-60">Create workspace</PendingButton>
        <p className="text-xs text-stone-400">Invited by a colleague? Ask them to add your email in Settings → Team; you will join automatically.</p>
      </form>
    </main>
  );
}
