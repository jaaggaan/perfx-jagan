"use server";
import { headers } from "next/headers";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendMail, teamAlert } from "@/lib/mail";
import { CONSENTS, CONSENT_VERSION, DATA_ACCESS, KINDS, METRICS, WEEKS, loiText, todayIST, type Kind } from "@/lib/early-access";

const opt = (max: number) => z.string().trim().max(max).optional();

const Base = z.object({
  kind: z.enum(KINDS),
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

export type EarlyAccessState = { ok: boolean; kind?: Kind; error?: string; emailed?: boolean } | null;

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();

export async function submitEarlyAccess(_prev: EarlyAccessState, form: FormData): Promise<EarlyAccessState> {
  // Honeypot: real people never fill this hidden field.
  if (String(form.get("url_confirm") ?? "")) return { ok: true, kind: "waitlist" };

  const raw = Object.fromEntries(
    ["kind", "name", "email", "company", "phone", "title", "legal_name", "website", "category", "ad_spend", "pilot_weeks", "primary_metric", "data_access", "start_month", "message", "signature_name"].map((k) => [k, form.get(k) || undefined]),
  );
  const parsed = Base.safeParse(raw);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the form and try again." };
  const d = parsed.data;
  const kind = d.kind;

  // Consents: store every checkbox shown on this form as true/false; refuse if a required one is missing.
  const consents: Record<string, boolean> = {};
  for (const c of CONSENTS.filter((c) => c.showOn.includes(kind))) {
    consents[c.key] = form.get(`consent_${c.key}`) === "on";
    if (c.required.includes(kind) && !consents[c.key]) return { ok: false, error: "Please tick the required boxes to continue." };
  }

  let signedText: string | null = null;
  if (kind === "pilot" || kind === "loi") {
    if (!d.title) return { ok: false, error: "Add your role or title." };
    if (!d.data_access || !DATA_ACCESS.some(([k]) => k === d.data_access)) return { ok: false, error: "Choose how you'd share ad data." };
  }
  if (kind === "loi") {
    if (!d.legal_name) return { ok: false, error: "Add the brand's registered (legal) name." };
    if (!d.pilot_weeks || !WEEKS.includes(d.pilot_weeks)) return { ok: false, error: "Choose a pilot length." };
    if (!d.primary_metric || !METRICS.includes(d.primary_metric)) return { ok: false, error: "Choose the main metric." };
    if (!d.signature_name || norm(d.signature_name) !== norm(d.name)) return { ok: false, error: "Type your full name exactly as above to sign." };
    signedText = loiText(
      { legal_name: d.legal_name, company: d.company, name: d.name, title: d.title ?? "", email: d.email, pilot_weeks: d.pilot_weeks, primary_metric: d.primary_metric, data_access: d.data_access ?? "later", start_month: d.start_month },
      todayIST(),
    );
  }

  const db = createAdminClient();
  // Same email + same form within 10 minutes counts as one (double clicks, resubmits).
  const since = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  const { count } = await db.from("brand_signups").select("id", { count: "exact", head: true }).eq("email", d.email).eq("kind", kind).gte("created_at", since);
  if (count) return { ok: true, kind };

  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? h.get("x-real-ip") ?? "").split(",")[0]?.trim().slice(0, 64) || null;
  const now = new Date().toISOString();

  const { error } = await db.from("brand_signups").insert({
    kind,
    name: d.name,
    email: d.email,
    company: d.company,
    phone: d.phone ?? null,
    title: d.title ?? null,
    legal_name: d.legal_name ?? null,
    website: d.website ?? null,
    category: d.category ?? null,
    ad_spend: d.ad_spend ?? null,
    pilot_weeks: kind === "waitlist" ? null : (d.pilot_weeks ?? null),
    primary_metric: kind === "waitlist" ? null : (d.primary_metric ?? null),
    data_access: kind === "waitlist" ? null : (d.data_access ?? null),
    start_month: kind === "waitlist" ? null : (d.start_month ?? null),
    message: d.message ?? null,
    consents,
    consent_version: CONSENT_VERSION,
    signature_name: kind === "loi" ? d.signature_name : null,
    signed_text: signedText,
    signed_at: kind === "loi" ? now : null,
    ip,
    user_agent: (h.get("user-agent") ?? "").slice(0, 400) || null,
  });
  if (error) return { ok: false, error: "We couldn't save that. Please try again in a minute." };

  const label = kind === "loi" ? "LOI signed" : kind === "pilot" ? "Pilot application" : "Waitlist";
  await teamAlert(
    `${label}: ${d.company} (${d.name})`,
    [`${d.name}${d.title ? `, ${d.title}` : ""} · ${d.email}${d.phone ? ` · ${d.phone}` : ""}`, `${d.company}${d.legal_name ? ` (${d.legal_name})` : ""}${d.website ? ` · ${d.website}` : ""}`, d.ad_spend ? `Meta spend: ${d.ad_spend}` : "", d.message ?? ""].filter(Boolean),
    { label: "Open early-access sign-ups", path: "/admin?tab=signups" },
  );

  // Copy to the brand. For an LOI this is their signed copy.
  const mail = await confirmEmail(kind, d.email, d.name, signedText);
  return { ok: true, kind, emailed: mail.sent };
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function confirmEmail(kind: Kind, email: string, name: string, signedText: string | null) {
  const subject = kind === "loi" ? "Your signed PerfX letter of intent" : kind === "pilot" ? "We got your PerfX pilot application" : "You're on the PerfX waitlist";
  const lead =
    kind === "loi"
      ? "Thanks for signing. Here's a copy of the letter of intent for your records. We'll be in touch to set up the pilot agreement."
      : kind === "pilot"
        ? "Thanks for applying. A person from our team will reply soon to plan the pilot."
        : "Thanks for joining. We'll email you when we open more seats.";
  const withdraw = kind === "waitlist" ? "" : "To withdraw your data consent at any time, reply to this email or write to contact@digimuse.in.";
  const html = `<div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;padding:32px 24px;color:#111">
    <div style="font-size:20px;font-weight:700;margin-bottom:24px">PerfX</div>
    <p>Hi ${esc(name)},</p><p>${lead}</p>
    ${signedText ? `<pre style="white-space:pre-wrap;font-family:inherit;font-size:13px;background:#f6f6f8;border-radius:10px;padding:16px;color:#333">${esc(signedText)}</pre>` : ""}
    ${withdraw ? `<p style="font-size:13px;color:#555">${withdraw}</p>` : ""}
    <p style="margin-top:32px;font-size:12px;color:#888">PerfX by Digimuse · Predict ad performance before you spend.</p></div>`;
  const text = `Hi ${name},\n\n${lead}\n\n${signedText ?? ""}\n\n${withdraw}\n`;
  return sendMail(email, subject, html, text);
}
