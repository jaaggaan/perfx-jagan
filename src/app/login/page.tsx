"use client";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const redirectTo = () => {
    const next = new URLSearchParams(window.location.search).get("next") ?? "/home";
    return `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`;
  };

  async function google() {
    setError(null);
    const { error } = await createClient().auth.signInWithOAuth({ provider: "google", options: { redirectTo: redirectTo() } });
    if (error) setError(error.message);
  }

  async function magicLink(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = await createClient().auth.signInWithOtp({ email, options: { emailRedirectTo: redirectTo() } });
    setBusy(false);
    if (error) setError(error.message);
    else setSent(true);
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm rounded-xl border border-stone-200 bg-white p-8 shadow-sm">
        <div className="mb-6">
          <div className="text-2xl font-semibold tracking-tight">PerfX</div>
          <p className="mt-1 text-sm text-stone-500">Know which ads will win before you spend.</p>
        </div>

        <button
          onClick={google}
          className="flex w-full items-center justify-center gap-2 rounded-md border border-stone-300 bg-white px-3 py-2.5 text-sm font-medium hover:bg-stone-50"
        >
          Continue with Google
        </button>

        <div className="my-5 flex items-center gap-3 text-xs text-stone-400">
          <div className="h-px flex-1 bg-stone-200" /> or <div className="h-px flex-1 bg-stone-200" />
        </div>

        {sent ? (
          <p className="rounded-md bg-emerald-50 px-3 py-3 text-sm text-emerald-800">Check {email} for a sign-in link.</p>
        ) : (
          <form onSubmit={magicLink} className="space-y-3">
            <input type="email" required placeholder="you@brand.com" value={email} onChange={(e) => setEmail(e.target.value)} className="input" />
            <button disabled={busy} className="w-full rounded-md bg-indigo-600 px-3 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50">
              {busy ? "Sending…" : "Email me a sign-in link"}
            </button>
          </form>
        )}
        {error ? <p className="mt-3 text-sm text-red-600">{error}</p> : null}
      </div>
    </main>
  );
}
