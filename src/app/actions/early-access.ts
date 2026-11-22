"use server";
import { headers } from "next/headers";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendMail, teamAlert } from "@/lib/mail";
import { CONSENTS, CONSENT_VERSION, DATA_ACCESS, INTERESTS, METRICS, WEEKS, isInterest, kindOf, loiText, needsData, todayIST, type Interest } from "@/lib/early-access";

const opt = (max: number) => z.string().trim().max(max).optional();

const Base = z.object({
  interest: z.string().refine(isInterest, "Choose what you'd like to start with"),
  name: z.string().trim().min(1, "Add your name").max(120),
  email: z.string().trim().toLowerCase().email("Enter a valid work email").max(200),
  company: z.string().trim().min(1, "Add your brand or company").max(160),
  phone: opt(30),
  title: opt(80),
  legal_name: opt(200),
  website: opt(200),
  category: opt(60),
  ad_spend: opt(40),
  pilot_weeks: z.coerce.number().int().optional(),
  primary_metric: opt(40),
  data_access: opt(40),
  start_month: opt(20),
  message: opt(4000),
  signature_name: opt(120),
});

export type EarlyAccessState = { ok: boolean; interest?: Interest; signed?: boolean; error?: string; emailed?: boolean } | null;

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
const FIELDS = ["interest", "name", "email", "company", "phone", "title", "legal_name", "website", "category", "ad_spend", "pilot_weeks", "primary_metric", "data_access", "start_month", "message", "signature_name"];

export async function submitEarlyAccess(_prev: EarlyAccessState, form: FormData): Promise<EarlyAccessState> {
  // Honeypot: real people never fill this hidden field.
  if (String(form.get("url_confirm") ?? "")) return { ok: true, interest: "early_access" };

  const parsed = Base.safeParse(Object.fromEntries(FIELDS.map((k) => [k, form.get(k) || undefined])));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the form and try again." };
  const d = parsed.data;
  const interest = d.interest as Interest;
  const loi = form.get("sign_loi") === "on";
  const data = needsData(interest);

  // Consents: store every checkbox shown as true/false; refuse if a required one is missing.
  const consents: Record<string, boolean> = {};
  for (const c of CONSENTS.filter((c) => c.when({ interest, loi }))) {
    consents[c.key] = form.get(`consent_${c.key}`) === "on";
    if (c.required && !consents[c.key]) return { ok: false, error: "Please tick the required boxes to continue." };
  }

  if ((data || loi) && !d.title) return { ok: false, error: "Add your role or title." };
  if (data) {
    if (!d.data_access || !DATA_ACCESS.some(([k]) => k === d.data_access)) return { ok: false, error: "Choose how you'd share ad data." };
    if (d.primary_metric && !METRICS.includes(d.primary_metric)) return { ok: false, error: "Choose the main metric." };
  }
  const weeks = interest === "pilot" && d.pilot_weeks && WEEKS.includes(d.pilot_weeks) ? d.pilot_weeks : null;

  let signedText: string | null = null;
  if (loi) {
    if (!d.legal_name) return { ok: false, error: "Add the brand's registered (legal) name." };
    if (!d.signature_name || norm(d.signature_name) !== norm(d.name)) return { ok: false, error: "Type your full name exactly as above to sign." };
    signedText = loiText(
      { interest, legal_name: d.legal_name, company: d.company, name: d.name, title: d.title ?? "", email: d.email, pilot_weeks: weeks ?? undefined, primary_metric: data ? d.primary_metric : undefined, data_access: data ? d.data_access : undefined, start_month: data ? d.start_month : undefined },
      todayIST(),
    );
  }
  const kind = kindOf(interest, loi);

  const db = createAdminClient();
  // Same email + same kind within 10 minutes counts as one (double clicks, resubmits).
  const since = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  const { count } = await db.from("brand_signups").select("id", { count: "exact", head: true }).eq("email", d.email).eq("kind", kind).gte("created_at", since);
  if (count) return { ok: true, interest, signed: loi };

  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? h.get("x-real-ip") ?? "").split(",")[0]?.trim().slice(0, 64) || null;

  const { error } = await db.from("brand_signups").insert({
    kind,
    interest,
    name: d.name,
    email: d.email,
    company: d.company,
    phone: d.phone ?? null,
    title: d.title ?? null,
    legal_name: loi ? (d.legal_name ?? null) : null,
    website: d.website ?? null,
    category: d.category ?? null,
    ad_spend: d.ad_spend ?? null,
    pilot_weeks: weeks,
    primary_metric: data ? (d.primary_metric ?? null) : null,
    data_access: data ? (d.data_access ?? null) : null,
    start_month: data ? (d.start_month ?? null) : null,
    message: d.message ?? null,
    consents,
    consent_version: CONSENT_VERSION,
    signature_name: loi ? d.signature_name : null,
    signed_text: signedText,
    signed_at: loi ? new Date().toISOString() : null,
    ip,
    user_agent: (h.get("user-agent") ?? "").slice(0, 400) || null,
  });
  if (error) return { ok: false, error: "We couldn't save that. Please try again in a minute." };

  const want = INTERESTS.find(([k]) => k === interest)?.[1] ?? interest;
  await teamAlert(
    `${loi ? "LOI signed" : "Early access"} · ${want}: ${d.company} (${d.name})`,
    [`${d.name}${d.title ? `, ${d.title}` : ""} · ${d.email}${d.phone ? ` · ${d.phone}` : ""}`, `${d.company}${d.legal_name ? ` (${d.legal_name})` : ""}${d.website ? ` · ${d.website}` : ""}`, `Wants: ${want}`, d.ad_spend ? `Meta spend: ${d.ad_spend}` : "", d.message ?? ""].filter(Boolean),
    { label: "Open early-access sign-ups", path: "/admin?tab=signups" },
  );

  // Copy to the brand. If they signed, this is their copy of the letter.
  const mail = await confirmEmail(interest, d.email, d.name, signedText);
  return { ok: true, interest, signed: loi, emailed: mail.sent };
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function confirmEmail(interest: Interest, email: string, name: string, signedText: string | null) {
  const subject = signedText ? "Your signed PerfX letter of intent" : "You're on the PerfX early-access list";
  const next =
    interest === "early_access" ? "We'll email you when we open more seats." : `A person from our team will reply soon to plan your ${interest === "backtest" ? "back-test" : "pilot"}.`;
  const lead = signedText ? `Thanks for signing. Here's a copy of your letter of intent for your records. ${next}` : `Thanks for joining. ${next}`;
  const withdraw = needsData(interest) || signedText ? "To withdraw your data consent at any time, reply to this email or write to contact@digimuse.in." : "";
  const html = `<div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;padding:32px 24px;color:#111">
    <div style="font-size:20px;font-weight:700;margin-bottom:24px">PerfX</div>
    <p>Hi ${esc(name)},</p><p>${esc(lead)}</p>
    ${signedText ? `<pre style="white-space:pre-wrap;font-family:inherit;font-size:13px;background:#f6f6f8;border-radius:10px;padding:16px;color:#333">${esc(signedText)}</pre>` : ""}
    ${withdraw ? `<p style="font-size:13px;color:#555">${withdraw}</p>` : ""}
    <p style="margin-top:32px;font-size:12px;color:#888">PerfX by Digimuse · Predict ad performance before you spend.</p></div>`;
  const text = `Hi ${name},\n\n${lead}\n\n${signedText ?? ""}\n\n${withdraw}\n`;
  return sendMail(email, subject, html, text);
}
