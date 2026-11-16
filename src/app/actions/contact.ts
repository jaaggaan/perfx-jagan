"use server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { newRequestEmail } from "@/lib/mail";

const Schema = z.object({
  name: z.string().trim().min(1, "Add your name").max(120),
  email: z.string().trim().toLowerCase().email("Enter a valid email").max(200),
  company: z.string().trim().max(160).optional(),
  role: z.string().trim().max(80).optional(),
  ad_spend: z.string().trim().max(40).optional(),
  topic: z.string().trim().max(40).optional(),
  message: z.string().trim().max(4000).optional(),
});

export type ContactState = { ok: boolean; error?: string } | null;

export async function submitContact(_prev: ContactState, form: FormData): Promise<ContactState> {
  // Honeypot: real people never fill this hidden field.
  if (String(form.get("website") ?? "")) return { ok: true };

  const parsed = Schema.safeParse({
    name: form.get("name"),
    email: form.get("email"),
    company: form.get("company") || undefined,
    role: form.get("role") || undefined,
    ad_spend: form.get("ad_spend") || undefined,
    topic: form.get("topic") || undefined,
    message: form.get("message") || undefined,
  });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the form and try again." };

  const db = createAdminClient();
  // Same email within 10 minutes counts as one request (double clicks, resubmits).
  const since = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  const { count } = await db.from("contact_requests").select("id", { count: "exact", head: true }).eq("email", parsed.data.email).gte("created_at", since);
  if (count) return { ok: true };

  const { error } = await db.from("contact_requests").insert(parsed.data);
  if (error) return { ok: false, error: "We couldn't send that. Please try again in a minute." };
  // Tell the PerfX team (everyone marked admin, plus ADMIN_ALERT_EMAILS) so access can be approved.
  const { data: admins } = await db.from("profiles").select("id").eq("is_admin", true);
  const ids = new Set((admins ?? []).map((a) => a.id));
  const { data: users } = await db.auth.admin.listUsers({ perPage: 1000 });
  const to = [...new Set([...(users?.users ?? []).filter((u) => ids.has(u.id) && u.email).map((u) => u.email!), ...(process.env.ADMIN_ALERT_EMAILS ?? "").split(",").map((x) => x.trim()).filter(Boolean)])];
  if (to.length) await newRequestEmail(to, parsed.data);
  return { ok: true };
}
