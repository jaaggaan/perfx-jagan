import { redirect } from "next/navigation";
import { getContext } from "@/lib/context";
import { createWorkspace } from "@/app/actions/workspace";
import { ROLES } from "@/lib/config";

export default async function WelcomePage() {
  const ctx = await getContext();
  if (ctx.workspace) redirect("/home");

  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <form action={createWorkspace} className="w-full max-w-md space-y-4 rounded-xl border border-stone-200 bg-white p-8">
        <div>
          <h1 className="text-xl font-semibold">Set up your workspace</h1>
          <p className="mt-1 text-sm text-stone-500">A workspace holds your brands and team. Agencies can add many brands to one workspace.</p>
        </div>
        <label className="block">
          <span className="label">Workspace name</span>
          <input name="name" required placeholder="e.g. Acme Foods" className="input" />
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
        <button className="w-full rounded-md bg-indigo-600 px-3 py-2.5 text-sm font-medium text-white hover:bg-indigo-700">Create workspace</button>
        <p className="text-xs text-stone-400">Invited by a colleague? Ask them to add your email in Settings → Team; you will join automatically.</p>
      </form>
    </main>
  );
}
