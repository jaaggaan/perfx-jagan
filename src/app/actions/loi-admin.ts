"use server";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/context";
import { welcomeEmail } from "@/lib/mail";
import { createAdminClient } from "@/lib/supabase/admin";

// Admin → Letters of intent: Accept / Reject / Remove each sign-up (founder, 24 Nov 2026).
// Accept = mark accepted ONLY. It never gives PerfX access or emails anyone: access is set up in person by the team
// (founder, 24 Nov 2026). Reject = mark rejected, no email, no access. Give access = its own button + confirm step.
// Remove = delete the letter permanently.

export type DecisionState = { ok: boolean; message: string } | null;
const isId = (v: string) => /^[0-9a-f-]{36}$/i.test(v);

export async function acceptSignup(_prev: DecisionState, form: FormData): Promise<DecisionState> {
  const ctx = await requireAdmin();
  const id = String(form.get("id") ?? "");
  if (!isId(id)) return { ok: false, message: "Unknown sign-up." };
  const { error } = await createAdminClient().from("brand_signups").update({ status: "accepted", decided_at: new Date().toISOString(), decided_by: ctx.email }).eq("id", id);
  if (error) return { ok: false, message: "Couldn't update. Try again." };
  revalidatePath("/admin");
  return { ok: true, message: "Accepted. No access given, no email sent." };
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

/** Separate, deliberate "Give access" (with its own confirm step in the UI). Creates the login and sends the welcome email. */
export async function giveAccessSignup(_prev: DecisionState, form: FormData): Promise<DecisionState> {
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
  if (error) {
    if (/already|registered|exists/i.test(error.message)) return { ok: true, message: `${r.email} already has access.` };
    return { ok: false, message: "Couldn't give access. Try again." };
  }
  const mail = await welcomeEmail(r.email, r.name ?? undefined);
  revalidatePath("/admin");
  return { ok: true, message: mail.sent ? `Access given to ${r.email}; welcome email sent.` : `Access given to ${r.email}; send them perfx.digimuse.in/login yourself.` };
}
