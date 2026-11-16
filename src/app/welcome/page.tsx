import { PendingButton } from "@/components/button";
import { redirect } from "next/navigation";
import { getContext } from "@/lib/context";
import { createWorkspace } from "@/app/actions/workspace";
import { createClient } from "@/lib/supabase/server";

const KINDS = [
  { k: "brand", t: "I'm a brand", d: "One brand, one simple view." },
  { k: "agency", t: "I'm an agency", d: "Run many client brands in one place." },
];

export default async function WelcomePage() {
  const ctx = await getContext();
  if (ctx.workspace) redirect("/home");
  const {
    data: { user },
  } = await (await createClient()).auth.getUser();
  const meta = (user?.user_metadata ?? {}) as { full_name?: string; company?: string };
  const first = meta.full_name?.trim().split(/\s+/)[0];
  const kinds = ctx.isAdmin ? [{ k: "master", t: "PerfX master", d: "Your own space: real brands and the demo brand together." }, ...KINDS] : KINDS;

  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <form action={createWorkspace} className="glass w-full max-w-md space-y-5 rounded-2xl p-8">
        <div>
          <h1 className="text-xl font-semibold">{first ? `Welcome, ${first}. ` : ""}Let&apos;s set you up</h1>
          <p className="mt-1 text-sm text-stone-500">Tell us who you are. You can add your team later.</p>
        </div>
        <fieldset className="grid gap-2">
          {kinds.map((x, i) => (
            <label key={x.k} className="flex cursor-pointer items-start gap-3 rounded-xl border border-line p-3.5 has-[:checked]:border-indigo-400 has-[:checked]:bg-indigo-50/40">
              <input type="radio" name="kind" value={x.k} defaultChecked={i === 0} className="mt-1 accent-indigo-600" />
              <span>
                <span className="block text-sm font-semibold">{x.t}</span>
                <span className="block text-xs text-stone-500">{x.d}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <label className="block">
          <span className="label">Brand or agency name</span>
          <input name="name" required defaultValue={ctx.isAdmin ? "Srishiv · master" : meta.company ?? ""} placeholder="e.g. Acme Foods" className="input" />
        </label>
        <input type="hidden" name="role" value="founder_cmo" />
        <PendingButton className="btn-primary h-11 w-full rounded-xl text-sm font-semibold disabled:opacity-60">Continue</PendingButton>
        <p className="text-xs text-stone-400">Joining a colleague? Ask them to add your email in Settings → Team, and you&apos;ll join automatically.</p>
      </form>
    </main>
  );
}
