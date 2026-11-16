"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireBrand } from "@/lib/context";
import { assertCan } from "@/lib/permissions";

const n = (v: FormDataEntryValue | null) => {
  const s = String(v ?? "").replace(/[₹,%\s]/g, "");
  return s === "" || Number.isNaN(Number(s)) ? null : Number(s);
};

export async function createTestPlan(formData: FormData) {
  const ctx = await requireBrand();
  assertCan(ctx, "deploy");
  const supabase = await createClient();
  const simulationId = String(formData.get("simulation_id"));
  const { data: approval } = await supabase
    .from("approvals")
    .select("approved_option_ids, simulations!inner(brand_id, name)")
    .eq("simulation_id", simulationId)
    .eq("simulations.brand_id", ctx.brand.id)
    .order("version", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!approval?.approved_option_ids?.length) throw new Error("Approve options in the simulation first.");

  const { data, error } = await supabase
    .from("test_plans")
    .insert({
      brand_id: ctx.brand.id,
      simulation_id: simulationId,
      name: String(formData.get("name") ?? "").trim() || `Micro-test: ${(approval.simulations as unknown as { name: string }).name}`,
      option_ids: approval.approved_option_ids,
      budget_per_ad_inr: n(formData.get("budget_per_ad_inr")) ?? 1000,
      days: n(formData.get("days")) ?? 5,
      cities: String(formData.get("cities") ?? "").trim() || null,
      created_by: ctx.userId,
    })
    .select("id")
    .single();
  if (error) throw error;
  redirect(`/deploy/${data.id}`);
}

export async function setPlanStatus(formData: FormData) {
  const ctx = await requireBrand();
  assertCan(ctx, "deploy");
  const supabase = await createClient();
  const id = String(formData.get("id"));
  await supabase.from("test_plans").update({ status: String(formData.get("status")) }).eq("id", id).eq("brand_id", ctx.brand.id);
  revalidatePath(`/deploy/${id}`);
}

/** Records live results for one option and writes the actual CTR to its ledger entry (with history). */
export async function recordResult(formData: FormData) {
  const ctx = await requireBrand();
  assertCan(ctx, "deploy");
  const supabase = await createClient();
  const planId = String(formData.get("test_plan_id"));
  const optionId = String(formData.get("option_id"));
  const impressions = n(formData.get("impressions"));
  const clicks = n(formData.get("clicks"));
  const ctr = impressions && clicks !== null ? (clicks / impressions) * 100 : n(formData.get("ctr"));

  const { data: plan } = await supabase.from("test_plans").select("id, simulation_id").eq("id", planId).eq("brand_id", ctx.brand.id).single();
  if (!plan) throw new Error("Not found");
  await supabase.from("test_results").insert({
    test_plan_id: planId,
    option_id: optionId,
    spend_inr: n(formData.get("spend_inr")),
    impressions,
    clicks,
    ctr,
    cpa_inr: n(formData.get("cpa_inr")),
    roas: n(formData.get("roas")),
    recorded_by: ctx.userId,
  });

  const { data: entry } = await supabase.from("ledger_entries").select("*").eq("simulation_id", plan.simulation_id).eq("option_id", optionId).maybeSingle();
  if (entry && ctr !== null) {
    const { data: after } = await supabase
      .from("ledger_entries")
      .update({ actual_ctr: ctr / 100, updated_at: new Date().toISOString() }) // ledger stores a fraction; test results store a percent
      .eq("id", entry.id)
      .select("*")
      .single();
    await supabase.from("ledger_history").insert({ entry_id: entry.id, changed_by: ctx.userId, before: entry, after });
  }
  revalidatePath(`/deploy/${planId}`);
  revalidatePath("/ledger");
}
