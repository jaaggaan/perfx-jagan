import { getContext } from "@/lib/context";
import { createAdminClient } from "@/lib/supabase/admin";

/** Admin only: every letter of intent from /early-access as CSV (all details, times in IST). */
export async function GET() {
  const ctx = await getContext();
  if (!ctx.isAdmin) return new Response("Admins only", { status: 403 });
  const db = createAdminClient();
  const { data } = await db
    .from("brand_signups")
    .select("confirmed_at, signed_at, created_at, name, title, email, phone, company, legal_name, website, category, signup_as, ad_spend, agency_accounts, agency_avg_spend, interest, data_access, message, consents, consent_version, signature_name, ip, signed_text")
    .order("created_at", { ascending: false })
    .limit(5000);
  const ist = (x: string | null) => (x ? new Date(x).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }) : "");
  const header = ["Status", "Confirmed (IST)", "Signed (IST)", "Name", "Role", "Email", "Phone", "Brand or agency name", "Brand / Agency", "Legal name", "Website", "Category", "Meta spend (brand)", "Accounts managed (agency/freelancer)", "Avg spend per account (agency/freelancer)", "Back-test", "Data access", "Note", "Consents", "Consent version", "Signature", "IP", "Letter text"];
  const rows = (data ?? []).map((r) => [
    r.confirmed_at ? "Confirmed" : "Not confirmed",
    ist(r.confirmed_at),
    ist(r.signed_at ?? r.created_at),
    r.name,
    r.title,
    r.email,
    r.phone,
    r.company,
    r.signup_as === "agency" ? "Agency" : r.signup_as === "freelancer" ? "Freelancer" : "Brand",
    r.legal_name,
    r.website,
    r.category,
    r.ad_spend,
    r.agency_accounts,
    r.agency_avg_spend,
    r.interest === "backtest" ? "Yes" : "No",
    r.data_access,
    r.message,
    Object.entries((r.consents ?? {}) as Record<string, boolean>).map(([k, v]) => `${k}:${v ? "yes" : "no"}`).join("; "),
    r.consent_version,
    r.signature_name,
    r.ip,
    r.signed_text,
  ]);
  // Quote everything; also stop spreadsheet formula injection from form text.
  const cell = (v: unknown) => {
    let s = v == null ? "" : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return `"${s.replace(/"/g, '""')}"`;
  };
  const csv = [header, ...rows].map((r) => r.map(cell).join(",")).join("\n");
  return new Response(csv, {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="perfx-letters-of-intent.csv"` },
  });
}
