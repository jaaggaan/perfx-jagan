"use server";
import { createHash, randomInt, timingSafeEqual } from "crypto";
import { headers } from "next/headers";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendMail, teamAlert } from "@/lib/mail";
import { managesMany, AGENCY_ACCOUNTS, CATEGORIES, CONSENTS, CONSENT_VERSION, DATA_ACCESS, PER_ACCOUNT_SPEND, SPEND, loiText, todayIST } from "@/lib/early-access";

// Email is confirmed inside the form with a 6-digit code, at the same time as submitting (founder, 22 Nov 2026).
const CODE_MINUTES = 10;
const MAX_TRIES = 5;
const MAX_CODES_PER_10_MIN = 3;

const emailSchema = z.string().trim().toLowerCase().email("Enter a valid work email").max(200);

// All fields compulsory except the optional note (founder, 22 Nov 2026).
const Schema = z.object({
  name: z.string().trim().min(1, "Add your name").max(120),
  email: emailSchema,
  code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit code we emailed you"),
  phone: z
    .string()
    .trim()
    .max(30)
    .refine((v) => /^\+?[\d\s\-()]{8,20}$/.test(v) && v.replace(/\D/g, "").length >= 10, "Enter a valid phone number"),
  company: z.string().trim().min(1, "Add your brand or company").max(160),
  title: z.string().trim().min(1, "Add your role").max(80),
  legal_name: z.string().trim().max(200).optional(),
  website: z.string().trim().min(3, "Add your website or Instagram").max(200),
  category: z.string().refine((v) => CATEGORIES.includes(v), "Choose a category"),
  signup_as: z.enum(["brand", "agency", "freelancer"], { message: "Choose brand, agency or consultant" }),
  ad_spend: z.string().optional(),
  agency_accounts: z.string().optional(),
  agency_avg_spend: z.string().optional(),
  data_access: z.string().trim().max(40).optional(),
  message: z.string().trim().max(4000).optional(),
  signature_name: z.string().trim().min(1, "Type your full name to sign").max(120),
});

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
const codeHash = (email: string, code: string) => createHash("sha256").update(`${email}:${code}`).digest("hex");
const FIELDS = ["name", "email", "code", "phone", "company", "title", "legal_name", "website", "category", "signup_as", "ad_spend", "agency_accounts", "agency_avg_spend", "data_access", "message", "signature_name"];

async function client() {
  const h = await headers();
  return { ip: (h.get("x-forwarded-for") ?? h.get("x-real-ip") ?? "").split(",")[0]?.trim().slice(0, 64) || null, ua: (h.get("user-agent") ?? "").slice(0, 400) || null };
}

export type SendCodeResult = { ok: boolean; error?: string };

/** "Send code" button next to the email field. */
export async function sendEarlyAccessCode(rawEmail: string): Promise<SendCodeResult> {
  const parsed = emailSchema.safeParse(rawEmail);
  if (!parsed.success) return { ok: false, error: "Enter a valid work email first." };
  const email = parsed.data;
  const db = createAdminClient();
  const since = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  const { count } = await db.from("early_access_codes").select("id", { count: "exact", head: true }).eq("email", email).gte("created_at", since);
  if ((count ?? 0) >= MAX_CODES_PER_10_MIN) return { ok: false, error: "Too many codes sent. Please wait 10 minutes and try again." };

  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const { error } = await db.from("early_access_codes").insert({ email, code_hash: codeHash(email, code), expires_at: new Date(Date.now() + CODE_MINUTES * 60_000).toISOString() });
  if (error) return { ok: false, error: "Couldn't send a code. Please try again in a minute." };

  const html = `<div style="font-family:Inter,Arial,sans-serif;max-width:520px;margin:0 auto;padding:32px 24px;color:#111">
    <div style="font-size:20px;font-weight:700;margin-bottom:24px">PerfX</div>
    <p>Your code to confirm your PerfX early-access sign-up:</p>
    <p style="font-size:32px;font-weight:700;letter-spacing:6px;margin:16px 0">${code}</p>
    <p style="font-size:13px;color:#555">It works for ${CODE_MINUTES} minutes. If you didn't ask for this, ignore this email.</p></div>`;
  const mail = await sendMail(email, `${code} is your PerfX confirmation code`, html, `Your PerfX confirmation code: ${code}\nIt works for ${CODE_MINUTES} minutes. If you didn't ask for this, ignore this email.\n`);
  if (!mail.sent) return { ok: false, error: "We couldn't email a code right now. Please try again shortly." };
  return { ok: true };
}

/** Checks the newest unexpired code for this email; counts a try either way. */
async function checkCode(email: string, code: string): Promise<string | null> {
  const db = createAdminClient();
  const { data: row } = await db.from("early_access_codes").select("id, code_hash, attempts, expires_at").eq("email", email).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (!row || new Date(row.expires_at) < new Date()) return "That code has expired. Press Send code to get a new one.";
  if (row.attempts >= MAX_TRIES) return "Too many wrong tries. Press Send code to get a new one.";
  await db.from("early_access_codes").update({ attempts: row.attempts + 1 }).eq("id", row.id);
  const a = Buffer.from(codeHash(email, code));
  const b = Buffer.from(row.code_hash);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return "That code isn't right. Check the email and try again.";
  await db.from("early_access_codes").delete().eq("email", email); // used up
  return null;
}

export type EarlyAccessState = { ok: boolean; error?: string; emailed?: boolean } | null;

export async function submitEarlyAccess(_prev: EarlyAccessState, form: FormData): Promise<EarlyAccessState> {
  // Honeypot: real people never fill this hidden field.
  if (String(form.get("url_confirm") ?? "")) return { ok: true };

  const parsed = Schema.safeParse(Object.fromEntries(FIELDS.map((k) => [k, form.get(k) ?? ""])));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the form and try again." };
  const d = parsed.data;
  const backtest = form.get("backtest") === "yes";
  const agency = managesMany(d.signup_as); // agency or freelancer
  const freelancer = d.signup_as === "freelancer";
  // Freelancers may not have a registered company: their own name is used if blank.
  const legalName = d.legal_name || (freelancer ? d.name : "");
  if (!legalName) return { ok: false, error: "Add the registered (legal) company name." };
  if (agency) {
    if (!d.agency_accounts || !AGENCY_ACCOUNTS.includes(d.agency_accounts)) return { ok: false, error: "Choose how many brands / ad accounts you manage." };
    if (!d.agency_avg_spend || !PER_ACCOUNT_SPEND.includes(d.agency_avg_spend)) return { ok: false, error: "Choose the average monthly ad spend per account." };
  } else if (!d.ad_spend || !SPEND.includes(d.ad_spend)) return { ok: false, error: "Choose your monthly Meta ad spend" };

  // Consents: store every checkbox shown as true/false; refuse if a required one is missing.
  const consents: Record<string, boolean> = {};
  for (const c of CONSENTS.filter((c) => !c.backtestOnly || backtest)) {
    consents[c.key] = form.get(`consent_${c.key}`) === "on";
    if (c.required && !consents[c.key]) return { ok: false, error: "Please tick the required boxes to continue." };
  }
  if (backtest && (!d.data_access || !DATA_ACCESS.some(([k]) => k === d.data_access))) return { ok: false, error: "Choose how you'd share past ad data." };
  if (norm(d.signature_name) !== norm(d.name)) return { ok: false, error: "Type your full name exactly as above to sign." };

  const codeError = await checkCode(d.email, d.code);
  if (codeError) return { ok: false, error: codeError };

  const signedText = loiText({ legal_name: legalName, company: d.company, name: d.name, title: d.title, email: d.email, backtest, as: d.signup_as, accounts: d.agency_accounts }, todayIST());
  const { ip, ua } = await client();
  const now = new Date().toISOString();

  const db = createAdminClient();
  const { error } = await db.from("brand_signups").insert({
    kind: "loi",
    interest: backtest ? "backtest" : "early_access",
    name: d.name,
    email: d.email,
    phone: d.phone,
    company: d.company,
    title: d.title,
    legal_name: legalName,
    website: d.website,
    category: d.category,
    signup_as: d.signup_as,
    ad_spend: agency ? null : d.ad_spend,
    agency_accounts: agency ? d.agency_accounts : null,
    agency_avg_spend: agency ? d.agency_avg_spend : null,
    data_access: backtest ? (d.data_access ?? null) : null,
    message: d.message || null,
    consents,
    consent_version: CONSENT_VERSION,
    signature_name: d.signature_name,
    signed_text: signedText,
    signed_at: now,
    confirmed_at: now, // email proven by the code, at the moment of submitting
    confirmed_ip: ip,
    ip,
    user_agent: ua,
  });
  if (error) return { ok: false, error: "We couldn't save that. Please try again in a minute." };

  await teamAlert(
    `LOI signed${agency ? ` (${d.signup_as})` : ""}${backtest ? " + back-test" : ""}: ${d.company} (${d.name})`,
    [`${d.name}, ${d.title} · ${d.email} (confirmed) · ${d.phone}`, `${d.company} (${legalName}) · ${d.website}`, `Back-test on past ads: ${backtest ? "yes" : "no"}`, agency ? `${freelancer ? "Freelancer" : "Agency"} · ${d.agency_accounts} brands / ad accounts · avg ${d.agency_avg_spend} per account` : `Brand · Meta spend: ${d.ad_spend}`, d.message ?? ""].filter(Boolean),
    { label: "Open letters of intent", path: "/admin?tab=signups" },
  );
  const mail = await signedCopyEmail(d.email, d.name, signedText, backtest);
  return { ok: true, emailed: mail.sent };
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function signedCopyEmail(email: string, name: string, signedText: string, backtest: boolean) {
  const lead = `Thanks for signing up for PerfX early access. Here's a copy of your letter of intent for your records. ${backtest ? "A person from our team will reply soon to set up the back-test on your previous ads." : "We'll be in touch."}`;
  const withdraw = "To withdraw your consent at any time, reply to this email or write to contact@digimuse.in.";
  const html = `<div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;padding:32px 24px;color:#111">
    <div style="font-size:20px;font-weight:700;margin-bottom:24px">PerfX</div>
    <p>Hi ${esc(name)},</p><p>${esc(lead)}</p>
    <pre style="white-space:pre-wrap;font-family:inherit;font-size:13px;background:#f6f6f8;border-radius:10px;padding:16px;color:#333">${esc(signedText)}</pre>
    <p style="font-size:13px;color:#555">${withdraw}</p>
    <p style="margin-top:32px;font-size:12px;color:#888">PerfX by Digimuse · Predict ad performance before you spend.</p></div>`;
  return sendMail(email, "Your PerfX letter of intent", html, `Hi ${name},\n\n${lead}\n\n${signedText}\n\n${withdraw}\n`);
}
