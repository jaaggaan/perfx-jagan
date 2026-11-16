"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireBrand, getContext } from "@/lib/context";
import { newApiKey } from "@/lib/apikeys";
import { cookies } from "next/headers";
import { assertCan } from "@/lib/permissions";

/** Ledger edits are allowed, and every change is kept in ledger_history. */
export async function updateLedgerEntry(formData: FormData) {
  const ctx = await requireBrand();
  assertCan(ctx, "ledger_edit");
  const supabase = await createClient();
  const id = String(formData.get("id"));
  const { data: before } = await supabase.from("ledger_entries").select("*").eq("id", id).eq("brand_id", ctx.brand.id).single();
  if (!before) throw new Error("Not found");
  const actualRaw = String(formData.get("actual_ctr") ?? "").trim();
  const missCause = String(formData.get("miss_cause") ?? "") || null;
  const { data: after } = await supabase
    .from("ledger_entries")
    .update({
      status: String(formData.get("status")),
      // Typed as a percent (e.g. "1.8" or "1.8%"); stored as a fraction (0.018) like the predictions
      actual_ctr: actualRaw === "" || !Number.isFinite(Number(actualRaw.replace("%", ""))) ? null : Number(actualRaw.replace("%", "")) / 100,
      miss_cause: missCause,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .select("*")
    .single();
  await supabase.from("ledger_history").insert({ entry_id: id, changed_by: ctx.userId, before, after });
  revalidatePath("/ledger");
}

export async function addHypothesis(formData: FormData) {
  const ctx = await requireBrand();
  assertCan(ctx, "studio");
  const supabase = await createClient();
  const text = String(formData.get("text") ?? "").trim();
  if (!text) return;
  await supabase.from("hypotheses").insert({
    brand_id: ctx.brand.id,
    text,
    segment: String(formData.get("segment") ?? "").trim() || null,
    angle: String(formData.get("angle") ?? "").trim() || null,
    created_by: ctx.userId,
  });
  revalidatePath("/discovery");
}

export async function setHypothesisStatus(formData: FormData) {
  const ctx = await requireBrand();
  assertCan(ctx, "studio");
  const supabase = await createClient();
  await supabase.from("hypotheses").update({ status: String(formData.get("status")) }).eq("id", String(formData.get("id"))).eq("brand_id", ctx.brand.id);
  revalidatePath("/discovery");
}

export async function createApiKey(formData: FormData) {
  const ctx = await getContext();
  if (!ctx.workspace) return;
  assertCan(ctx, "api_keys");
  const supabase = await createClient();
  const { key, hash, prefix } = newApiKey();
  await supabase.from("score_api_keys").insert({
    workspace_id: ctx.workspace.id,
    label: String(formData.get("label") ?? "").trim() || "API key",
    key_hash: hash,
    key_prefix: prefix,
    created_by: ctx.userId,
  });
  // Shown once on the next page load, then gone
  (await cookies()).set("perfx_new_key", key, { path: "/settings", httpOnly: true, maxAge: 60 });
  revalidatePath("/settings");
}

export async function revokeApiKey(formData: FormData) {
  assertCan(await getContext(), "api_keys");
  const supabase = await createClient();
  await supabase.from("score_api_keys").update({ revoked_at: new Date().toISOString() }).eq("id", String(formData.get("id")));
  revalidatePath("/settings");
}
