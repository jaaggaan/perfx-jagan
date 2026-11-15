"use client";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { PersonaSwarm } from "@/components/persona-swarm";
import { Logo } from "@/components/nav";
import { ThemeToggle, type Theme } from "@/components/theme-toggle";

// Google sign-in shows only once the provider is switched on in Supabase (Auth → Providers → Google)
const GOOGLE_ON = process.env.NEXT_PUBLIC_GOOGLE_AUTH === "on";

export function LoginForm({ theme }: { theme: Theme }) {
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
    if (error) setError("Google sign-in isn't available right now. Use the email link instead.");
  }

  async function magicLink(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = await createClient().auth.signInWithOtp({ email, options: { emailRedirectTo: redirectTo() } });
    setBusy(false);
    if (error) setError("We couldn't send the link. Check the email address and try again.");
    else setSent(true);
  }

  return (
    <main className="relative flex min-h-screen flex-wrap overflow-hidden bg-ground">
      <section className="relative min-h-[420px] flex-[1_1_560px] overflow-hidden bg-[radial-gradient(800px_600px_at_50%_45%,rgba(139,123,255,0.18),transparent_65%),radial-gradient(500px_400px_at_20%_90%,rgba(61,220,255,0.14),transparent_60%)]">
        <PersonaSwarm ambient size={360} className="absolute inset-x-[6%] bottom-[22%] top-[4%]" />
        <div className="absolute inset-x-12 bottom-12 flex flex-col gap-3">
          <span className="text-[13px] uppercase tracking-[0.1em] text-cyan-ink">Know before you spend</span>
          <h1 className="max-w-[560px] text-4xl font-semibold leading-[1.05] tracking-[-0.035em] md:text-[44px]">
            Test your ads on a simulated Indian audience before a rupee goes live.
          </h1>
        </div>
      </section>

      <section className="flex flex-[1_1_480px] items-center justify-center border-l border-line bg-sidebar px-6 py-12 backdrop-blur-2xl">
        <div className="flex w-full max-w-[380px] flex-col gap-7">
          <div className="flex items-center gap-2.5">
            <Logo size={34} />
            <span className="text-[22px] font-semibold tracking-[-0.02em]">PerfX</span>
            <span className="ml-auto"><ThemeToggle initial={theme} compact /></span>
          </div>
          <div>
            <h2 className="text-[28px] font-semibold tracking-[-0.02em]">Sign in</h2>
            <p className="mt-2 text-[15px] text-stone-500">We&apos;ll email you a one-time link. No password.</p>
          </div>

          {sent ? (
            <p role="status" className="rounded-2xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
              Check {email} for your sign-in link.
            </p>
          ) : (
            <form onSubmit={magicLink} className="flex flex-col gap-3">
              <label htmlFor="email" className="text-[13px] text-stone-600">
                Work email
              </label>
              <input id="email" type="email" required autoComplete="email" placeholder="you@brand.com" value={email} onChange={(e) => setEmail(e.target.value)} className="input h-12 text-[15px]" />
              <button disabled={busy} className="btn-primary h-12 rounded-xl text-[15px] font-semibold disabled:opacity-50">
                {busy ? "Sending…" : "Email me a sign-in link"}
              </button>
            </form>
          )}

          {GOOGLE_ON ? (
            <>
              <div className="flex items-center gap-3 text-xs text-stone-400">
                <span className="h-px flex-1 bg-stone-200" /> or <span className="h-px flex-1 bg-stone-200" />
              </div>
              <button onClick={google} className="h-12 rounded-xl border border-line-strong bg-stone-50 text-[15px] font-medium hover:bg-stone-100">
                Continue with Google
              </button>
            </>
          ) : null}
          {error ? <p className="text-sm text-red-600">{error}</p> : null}
          <p className="text-xs leading-relaxed text-stone-400">
            By signing in you agree to our terms and data use under India&apos;s DPDP Act. Your brand data is encrypted and used only with your consent.
          </p>
        </div>
      </section>
    </main>
  );
}
