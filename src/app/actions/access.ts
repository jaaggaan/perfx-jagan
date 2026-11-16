"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/context";
import { createAdminClient } from "@/lib/supabase/admin";
import { welcomeEmail } from "@/lib/mail";

// PerfX is invite-only (founder, 15 Nov 2026). Public sign-up is switched off in Supabase,
// so the only ways in are: a PerfX admin gives access here, or a workspace owner invites a teammate.

const Grant = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email").max(200),
  name: z.string().trim().max(120).optional(),
  company: z.string().trim().max(160).optional(),
});

export type AccessState = { ok: boolean; message: string } | null;

export async function grantAccess(_prev: AccessState, form: FormData): Promise<AccessState> {
  const ctx = await requireAdmin();
  const parsed = Grant.safeParse({ email: form.get("email"), name: form.get("name") || undefined, company: form.get("company") || undefined });
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Check the email." };
  const { email, name, company } = parsed.data;

  const admin = createAdminClient();
  const { error } = await admin.auth.admin.createUser({
    email,
    email_confirm: true,
    user_metadata: { full_name: name ?? null, company: company ?? null, access_given_by: ctx.email, access_given_at: new Date().toISOString() },
  });
  if (error) {
    if (/already|registered|exists/i.test(error.message)) return { ok: false, message: `${email} already has access.` };
    return { ok: false, message: "Couldn't give access. Try again." };
  }
  const contactId = String(form.get("contact_id") ?? "");
  if (contactId) await admin.from("contact_requests").update({ status: "contacted" }).eq("id", contactId);
  revalidatePath("/admin");
  const mail = await welcomeEmail(email, name);
  return {
    ok: true,
    message: mail.sent
      ? `Access given to ${email}. We emailed them a welcome with the login link; they sign in with a one-time code.`
      : `Access given to ${email}. Email isn't set up yet, so send them the login link yourself: perfx-app.vercel.app/login`,
  };
}

async function setBanned(form: FormData, banned: boolean) {
  const ctx = await requireAdmin();
  const id = String(form.get("user_id") ?? "");
  if (!id || id === ctx.userId) return; // never lock yourself out
  await createAdminClient().auth.admin.updateUserById(id, { ban_duration: banned ? "876000h" : "none" });
  revalidatePath("/admin");
}

export async function revokeAccess(form: FormData) {
  await setBanned(form, true);
}

export async function restoreAccess(form: FormData) {
  await setBanned(form, false);
}
