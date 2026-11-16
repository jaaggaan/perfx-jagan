"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

// Google sign-in shows only once the provider is switched on in Supabase (Auth → Providers → Google)
const GOOGLE_ON = process.env.NEXT_PUBLIC_GOOGLE_AUTH === "on";

type Mode = "login" | "signup";

/** Same-site paths only: "/x" yes; "//evil.com" or "/\evil.com" no. */
function safeNext(raw: string | null, fallback: string) {
  return raw && /^\/(?![\/\\])/.test(raw) ? raw : fallback;
}

function friendly(message: string, mode: Mode) {
  const m = message.toLowerCase();
  if (m.includes("signups not allowed") || m.includes("user not found")) return mode === "login" ? "NO_ACCOUNT" : "We couldn't create the account. Try again.";
  if (m.includes("rate limit") || m.includes("security purposes") || m.includes("too many")) return "Too many codes asked for. Wait a minute, then try again.";
  if (m.includes("expired") || m.includes("invalid")) return "That code is wrong or has expired. Check the newest email, or send a new code.";
  return "Something went wrong. Check the email address and try again.";
}

const CODE_LOGIN = process.env.NEXT_PUBLIC_LOGIN_CODE !== "off"; // emails carry the code since 16 Nov 2026 (Resend on perfx.digimuse.in)

export function AuthForm({ mode }: { mode: Mode }) {
  const [step, setStep] = useState<"details" | "code">("details");
  const [email, setEmail] = useState("");
  // ?email= from the welcome email prefills the box
  useEffect(() => {
    const e = new URLSearchParams(window.location.search).get("email");
    if (e) setEmail(e);
  }, []);
  const [name, setName] = useState("");
  const [company, setCompany] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    const e = new URLSearchParams(window.location.search).get("email");
    if (e) setEmail(e);
    if (new URLSearchParams(window.location.search).get("error")) {
      // Google sign-in for an email we haven't approved: Supabase refuses with signup_disabled (in the URL hash)
      const hash = new URLSearchParams(window.location.hash.slice(1));
      setError(hash.get("error_code") === "signup_disabled" ? "GOOGLE_NO_ACCOUNT" : "Sign-in didn't finish. Please try again.");
    }
  }, []);

  useEffect(() => {
    if (!cooldown) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  async function sendCode() {
    setBusy(true);
    setError(null);
    setNotice(null);
    // The email carries a 6-digit code; it also has a link (emailRedirectTo) that signs in the same way if clicked.
    const next = mode === "signup" ? "/welcome" : safeNext(new URLSearchParams(window.location.search).get("next"), "/home");
    const emailRedirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`;
    const { error } = await createClient().auth.signInWithOtp({
      email: email.trim().toLowerCase(),
      options: mode === "signup" ? { shouldCreateUser: true, emailRedirectTo, data: { full_name: name.trim(), company: company.trim() } } : { shouldCreateUser: false, emailRedirectTo },
    });
    setBusy(false);
    if (error) {
      setError(friendly(error.message, mode));
      return false;
    }
    setCooldown(45);
    return true;
  }

  async function onDetails(e: React.FormEvent) {
    e.preventDefault();
    if (await sendCode()) setStep("code");
  }

  async function onResend() {
    if (await sendCode()) setNotice(CODE_LOGIN ? "New code sent. Use the code in the newest email." : "New link sent. Use the newest email.");
  }

  async function onVerify(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = await createClient().auth.verifyOtp({ email: email.trim().toLowerCase(), token: code.replace(/\s/g, ""), type: "email" });
    if (error) {
      setBusy(false);
      setError(friendly(error.message, mode));
      return;
    }
    const next = new URLSearchParams(window.location.search).get("next");
    // Full page load so the server sees the new session cookie.
    window.location.assign(mode === "signup" ? "/welcome" : safeNext(next, "/home"));
  }

  async function google() {
    setError(null);
    const next = safeNext(new URLSearchParams(window.location.search).get("next"), mode === "signup" ? "/welcome" : "/home");
    const { error } = await createClient().auth.signInWithOAuth({ provider: "google", options: { redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}` } });
    if (error) setError("Google sign-in isn't available right now. Use your email instead.");
  }

  const errorView =
    error === "NO_ACCOUNT" ? (
      <p className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
        This email doesn&apos;t have access to PerfX yet.{" "}
        <Link href={`/signup?email=${encodeURIComponent(email)}`} className="font-semibold underline">
          Request access
        </Link>
        .
      </p>
    ) : error === "GOOGLE_NO_ACCOUNT" ? (
      <p className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
        That Google account doesn&apos;t have access to PerfX yet. Use the Google account with the email you were approved with, or{" "}
        <Link href="/signup" className="font-semibold underline">
          request access
        </Link>
        .
      </p>
    ) : error ? (
      <p className="text-sm text-red-600">{error}</p>
    ) : null;

  if (step === "code")
    return (
      <div className="flex flex-col gap-5">
        <div>
          <h2 className="text-[28px] font-semibold tracking-[-0.02em]">Check your email</h2>
          <p className="mt-2 text-[15px] text-stone-500">
            {CODE_LOGIN ? (
              <>We sent a one-time code to <b className="text-fg">{email}</b>. Enter it below. It expires in a few minutes.</>
            ) : (
              <>We sent a sign-in link to <b className="text-fg">{email}</b>. Open the email and click the link: you&apos;ll land back here, signed in. It expires in an hour.</>
            )}
          </p>
          {CODE_LOGIN ? null : <p className="mt-2 text-[13px] text-faint">Open it in this browser, on this device.</p>}
        </div>
        {/* Code login (like Beta) once emails carry the code: set NEXT_PUBLIC_LOGIN_CODE=on. Until then the email has a link. */}
        <details open={CODE_LOGIN} className={CODE_LOGIN ? "" : "group rounded-xl border border-line px-4 py-3"}>
        <summary className={CODE_LOGIN ? "hidden" : "cursor-pointer select-none text-[13px] text-stone-500 hover:text-fg"}>Got a code instead? Enter it here</summary>
        <form onSubmit={onVerify} className={CODE_LOGIN ? "flex flex-col gap-3" : "mt-3 flex flex-col gap-3"}>
          <label htmlFor="code" className="text-[13px] text-stone-600">
            Code
          </label>
          <input
            id="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            required
            autoFocus={CODE_LOGIN}
            maxLength={10}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/[^0-9 ]/g, ""))}
            placeholder="123456"
            className="input h-14 text-center font-mono text-[24px] tracking-[0.35em]"
          />
          <button disabled={busy || code.replace(/\s/g, "").length < 6} className="btn-primary h-12 rounded-xl text-[15px] font-semibold disabled:opacity-50">
            {busy ? "Checking…" : mode === "signup" ? "Create account" : "Log in"}
          </button>
        </form>
        </details>
        {notice ? <p className="text-sm text-emerald-700">{notice}</p> : null}
        {errorView}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-stone-500">
          <span>Didn&apos;t get it? Check spam.</span>
          <button type="button" onClick={onResend} disabled={busy || cooldown > 0} className="font-medium text-violet-ink disabled:text-faint">
            {cooldown > 0 ? `Send a new ${CODE_LOGIN ? "code" : "link"} in ${cooldown}s` : `Send a new ${CODE_LOGIN ? "code" : "link"}`}
          </button>
        </div>
        <button
          type="button"
          onClick={() => {
            setStep("details");
            setCode("");
            setError(null);
            setNotice(null);
          }}
          className="self-start text-[13px] text-stone-500 hover:text-fg"
        >
          ← Use a different email
        </button>
      </div>
    );

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h2 className="text-[28px] font-semibold tracking-[-0.02em]">{mode === "signup" ? "Create your PerfX account" : "Log in to PerfX"}</h2>
        <p className="mt-2 text-[15px] text-stone-500">{mode === "signup" ? "Just your work email. We'll send a code, no password to remember." : "Use the work email you were invited with. We'll email you a one-time code, no password."}</p>
      </div>
      <form onSubmit={onDetails} className="flex flex-col gap-3">
        {mode === "signup" ? (
          <>
            <label htmlFor="name" className="text-[13px] text-stone-600">
              Your name
            </label>
            <input id="name" required maxLength={120} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className="input h-12 text-[15px]" />
            <label htmlFor="company" className="text-[13px] text-stone-600">
              Company or brand
            </label>
            <input id="company" required maxLength={160} autoComplete="organization" value={company} onChange={(e) => setCompany(e.target.value)} className="input h-12 text-[15px]" />
          </>
        ) : null}
        <label htmlFor="email" className="text-[13px] text-stone-600">
          Work email
        </label>
        <input id="email" type="email" required maxLength={200} autoComplete="email" placeholder="you@brand.com" value={email} onChange={(e) => setEmail(e.target.value)} className="input h-12 text-[15px]" />
        <button disabled={busy} className="btn-primary h-12 rounded-xl text-[15px] font-semibold disabled:opacity-50">
          {busy ? "Sending…" : "Email me a code"}
        </button>
      </form>
      {errorView}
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
      <p className="text-[14px] text-stone-500">
        {mode === "signup" ? (
          <>
            Already have an account?{" "}
            <Link href="/login" className="font-medium text-violet-ink">
              Log in
            </Link>
          </>
        ) : (
          <>
            PerfX is invite-only. No access yet?{" "}
            <Link href="/signup" className="font-medium text-violet-ink">
              Request access
            </Link>{" "}
            or{" "}
            <Link href="/contact" className="font-medium text-violet-ink">
              book a demo
            </Link>
          </>
        )}
      </p>
      <p className="text-xs leading-relaxed text-stone-400">
        By continuing you agree to how we handle data under India&apos;s DPDP Act. See{" "}
        <Link href="/privacy" className="underline">
          Privacy and data
        </Link>
        .
      </p>
    </div>
  );
}
