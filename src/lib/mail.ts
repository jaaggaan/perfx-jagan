import "server-only";

/**
 * Sends email through Resend (sender on perfx.digimuse.in). Does nothing until RESEND_API_KEY is set,
 * so the app keeps working before email is configured. Never throws: email is best effort.
 */
const FROM = process.env.MAIL_FROM ?? "PerfX <login@perfx.digimuse.in>";
const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? "https://perfx.digimuse.in";

export async function sendMail(to: string | string[], subject: string, html: string, text: string) {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.error("mail not sent: RESEND_API_KEY missing", subject);
    return { sent: false as const, reason: "not_configured" };
  }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: FROM, to, subject, html, text }),
    });
    if (res.ok) return { sent: true as const };
    const detail = (await res.text().catch(() => "")).slice(0, 200);
    console.error("mail not sent: resend", res.status, detail, subject);
    return { sent: false as const, reason: `resend_${res.status}`, detail };
  } catch (e) {
    console.error("mail not sent: network", e instanceof Error ? e.message : e, subject);
    return { sent: false as const, reason: "network" };
  }
}

/** Where every team alert goes (access requests, contact forms, production requests). Founder, 16 Nov 2026. */
export const TEAM_INBOX = (process.env.ADMIN_ALERT_EMAILS ?? "srishiv@digimuse.in").split(",").map((x) => x.trim()).filter(Boolean);

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const shell = (body: string) =>
  `<div style="font-family:Inter,Arial,sans-serif;max-width:520px;margin:0 auto;padding:32px 24px;color:#111">
  <div style="font-size:20px;font-weight:700;margin-bottom:24px">PerfX</div>${body}
  <p style="margin-top:32px;font-size:12px;color:#888">PerfX by Digimuse · Predict ad performance before you spend.</p></div>`;

/** Sent when the PerfX team gives someone access. No password: they log in with their email and a one-time code. */
export function welcomeEmail(email: string, name?: string | null) {
  const url = `${APP_URL}/login?email=${encodeURIComponent(email)}`;
  const hi = name ? `Hi ${esc(name)},` : "Hi,";
  return sendMail(
    email,
    "Your PerfX access is ready",
    shell(`<p>${hi}</p><p>You now have access to PerfX.</p>
      <p><a href="${url}" style="display:inline-block;background:#6d5cf5;color:#fff;padding:12px 20px;border-radius:10px;text-decoration:none;font-weight:600">Log in to PerfX</a></p>
      <p style="font-size:14px;color:#555">Log in with <b>${esc(email)}</b>. We'll email you a one-time code each time; there's no password to remember or share.</p>`),
    `${name ? `Hi ${name},` : "Hi,"}\n\nYou now have access to PerfX.\nLog in: ${url}\nUse ${email}. We'll email you a one-time code each time; there's no password.\n`,
  );
}

/** Tells the PerfX team someone asked for access or wrote in from the website. */
export function newRequestEmail(to: string[], r: { name: string; email: string; company?: string | null; topic?: string | null; message?: string | null }) {
  return sendMail(
    to,
    `New ${r.topic === "access" ? "access request" : r.topic === "production" ? "production request" : "website message"}: ${r.name}${r.company ? ` (${r.company})` : ""}`,
    shell(`<p><b>${esc(r.name)}</b> · ${esc(r.email)}${r.company ? ` · ${esc(r.company)}` : ""}</p>
      ${r.message ? `<p style="white-space:pre-wrap;color:#444">${esc(r.message)}</p>` : ""}
      <p><a href="${APP_URL}/admin?tab=leads" style="display:inline-block;background:#6d5cf5;color:#fff;padding:10px 18px;border-radius:10px;text-decoration:none;font-weight:600">Review and give access</a></p>`),
    `${r.name} <${r.email}>${r.company ? ` · ${r.company}` : ""}\n${r.message ?? ""}\nReview: ${APP_URL}/admin?tab=leads\n`,
  );
}

/** Short alert to the team inbox, e.g. a brand approved ads. */
export function teamAlert(subject: string, lines: string[], link?: { label: string; path: string }) {
  const body = lines.map((l) => `<p style="margin:0 0 8px">${esc(l)}</p>`).join("");
  const btn = link ? `<p><a href="${APP_URL}${link.path}" style="display:inline-block;background:#6d5cf5;color:#fff;padding:10px 18px;border-radius:10px;text-decoration:none;font-weight:600">${esc(link.label)}</a></p>` : "";
  return sendMail(TEAM_INBOX, subject, shell(body + btn), `${lines.join("\n")}${link ? `\n${APP_URL}${link.path}` : ""}`);
}
