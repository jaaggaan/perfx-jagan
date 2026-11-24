"use server";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/context";
import { createAdminClient } from "@/lib/supabase/admin";
import { welcomeEmail } from "@/lib/mail";

// Admin → Letters of intent: Accept / Reject / Remove each sign-up (founder, 24 Nov 2026).
// Accept = give PerfX access (same as "Give access") + mark accepted. Reject = mark rejected, no email, no access.
// Remove = delete the letter permanently.

export type DecisionState = { ok: boolean; message: string } | null;
const isId = (v: string) => /^[0-9a-f-]{36}$/i.test(v);

export async function acceptSignup(_prev: DecisionState, form: FormData): Promise<DecisionState> {
  const ctx = await requireAdmin();
  const id = String(form.get("id") ?? "");
  if (!isId(id)) return { ok: false, message: "Unknown sign-up." };
  const db = createAdminClient();
  const { data: r } = await db.from("brand_signups").select("email, name, company").eq("id", id).maybeSingle();
  if (!r) return { ok: false, message: "This sign-up no longer exists." };

  const { error } = await db.auth.admin.createUser({
    email: r.email,
    email_confirm: true,
    user_metadata: { full_name: r.name ?? null, company: r.company ?? null, access_given_by: ctx.email, access_given_at: new Date().toISOString(), source: "early_access_loi" },
  });
  const already = !!error && /already|registered|exists/i.test(error.message);
  if (error && !already) return { ok: false, message: "Couldn't give access. Try again." };

  await db.from("brand_signups").update({ status: "accepted", decided_at: new Date().toISOString(), decided_by: ctx.email }).eq("id", id);
  const mail = already ? { sent: false } : await welcomeEmail(r.email, r.name ?? undefined);
  revalidatePath("/admin");
  return { ok: true, message: already ? "Accepted. They already had access." : mail.sent ? "Accepted. Access given and welcome email sent." : "Accepted. Access given; send them perfx.digimuse.in/login yourself." };
}

export async function rejectSignup(_prev: DecisionState, form: FormData): Promise<DecisionState> {
  const ctx = await requireAdmin();
  const id = String(form.get("id") ?? "");
  if (!isId(id)) return { ok: false, message: "Unknown sign-up." };
  const db = createAdminClient();
  const { error } = await db.from("brand_signups").update({ status: "rejected", decided_at: new Date().toISOString(), decided_by: ctx.email }).eq("id", id);
  if (error) return { ok: false, message: "Couldn't update. Try again." };
  revalidatePath("/admin");
  return { ok: true, message: "Rejected. No access given, no email sent." };
}

export async function removeSignup(_prev: DecisionState, form: FormData): Promise<DecisionState> {
  await requireAdmin();
  const id = String(form.get("id") ?? "");
  if (!isId(id)) return { ok: false, message: "Unknown sign-up." };
  const { error } = await createAdminClient().from("brand_signups").delete().eq("id", id);
  if (error) return { ok: false, message: "Couldn't remove. Try again." };
  revalidatePath("/admin");
  return { ok: true, message: "Removed." };
}
