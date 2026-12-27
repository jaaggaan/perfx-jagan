"use server";
import { teamAlert } from "@/lib/mail";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireBrand } from "@/lib/context";
import { createSimulation, type NewOption } from "@/lib/engine/run";
import { askAudience } from "@/lib/engine/ask";
import { createAdminClient } from "@/lib/supabase/admin";
import { randomBytes } from "crypto";
import { assertCan } from "@/lib/permissions";
import { targetFromForm } from "@/lib/target-form";
import { CAMPAIGN_TYPES, SHARE_LINK_DAYS, DEFAULT_COST_CAP_INR, COST_CAP, costCapFor, OPTIONS_MAX, OPTIONS_MIN, PRESETS, type CampaignType, type GoalKey, type PresetKey } from "@/lib/config";
import type { Target } from "@/lib/engine/audience";

/** Sends the person back to the wizard with a plain reason instead of a server-error screen. */
function wizardProblem(message: string): never {
  redirect(`/simulations/new?error=${encodeURIComponent(message.slice(0, 400))}`);
}

export async function startSimulation(formData: FormData) {
  const ctx = await requireBrand();
  assertCan(ctx, "run_simulations");
  if (!ctx.hasConsent) wizardProblem("Give data consent on the Brand page before running simulations.");
  const supabase = await createClient();

  const goal = String(formData.get("goal") ?? "pick_winner") as GoalKey;
  if (goal === "backtest") wizardProblem("Back-tests run from the Admin area.");
  const preset = String(formData.get("preset") ?? "quick") as PresetKey;
  if (!(preset in PRESETS)) wizardProblem("Invalid preset");

  const setIds = formData.getAll("set_id").map(String);
  const creativeIds = formData.getAll("creative_id").map(String);
  const competitorIds = new Set(formData.getAll("competitor_id").map(String));
  const competitorBrand = String(formData.get("competitor_brand") ?? "").trim().slice(0, 80);

  const options: NewOption[] = [];
  if (setIds.length) {
    const { data: items } = await supabase
      .from("option_set_items")
      .select("label, headline, primary_text, offer, language, creative_id, option_sets!inner(brand_id), creatives(kind, description, tags)")
      .in("option_set_id", setIds)
      .eq("option_sets.brand_id", ctx.brand.id);
    for (const i of items ?? []) {
      const c = i.creatives as unknown as { kind: string; description: string | null; tags: Record<string, unknown> } | null;
      options.push({
        label: i.label ?? "Option",
        creative_id: i.creative_id,
        description: c?.description ?? null,
        headline: i.headline,
        primary_text: i.primary_text,
        offer: i.offer,
        language: i.language,
        format: c?.kind ?? null,
        tags: c?.tags ?? {},
      });
    }
  }
  // Competitor benchmark: the brand's saved competitors (name + how well-known) decide how each competitor ad is shown
  const { data: compList } = await supabase.from("brand_competitors").select("id, name, familiarity").eq("brand_id", ctx.brand.id);
  const compById = new Map((compList ?? []).map((c) => [c.id, c]));
  const competitorTags = (creativeId: string, tags: Record<string, unknown>) => {
    const listed = compById.get(String(formData.get(`competitor_for_${creativeId}`) ?? tags.competitor_id ?? ""));
    if (listed) return { ...tags, competitor: true, competitor_id: listed.id, competitor_brand: listed.name, competitor_familiarity: listed.familiarity };
    if (tags.competitor === true && tags.competitor_brand) return tags; // uploaded as a competitor ad earlier
    return { ...tags, competitor: true, competitor_brand: competitorBrand || null, competitor_familiarity: "somewhat" };
  };
  if (creativeIds.length) {
    const { data: creatives } = await supabase.from("creatives").select("*").in("id", creativeIds).eq("brand_id", ctx.brand.id);
    for (const c of creatives ?? []) {
      options.push({
        label: c.name,
        creative_id: c.id,
        description: c.description,
        headline: c.headline,
        primary_text: c.primary_text,
        offer: c.offer,
        language: c.language,
        format: c.kind,
        tags: competitorIds.has(c.id) || (c.tags ?? {}).competitor === true ? competitorTags(c.id, c.tags ?? {}) : (c.tags ?? {}),
      });
    }
  }
  if (options.length < OPTIONS_MIN || options.length > OPTIONS_MAX)
    wizardProblem(`A simulation compares ${OPTIONS_MIN} to ${OPTIONS_MAX} options; you picked ${options.length}.`);
  // Tag untagged ads now instead of refusing (29 Nov 2026)
  const untagged = options.filter((o) => o.creative_id && !o.description && !Object.keys(o.tags ?? {}).length);
  if (untagged.length) {
    const { autoTagCreative } = await import("@/lib/engine/tagging");
    const done = await Promise.all(untagged.map((o) => autoTagCreative(o.creative_id!).catch(() => null)));
    untagged.forEach((o, i) => {
      const d = done[i];
      if (d) {
        o.tags = { ...d.tags, ...(o.tags ?? {}) };
        o.description = o.description || d.description || null;
      }
    });
  }
  const missing = options.filter((o) => !o.description && !Object.keys(o.tags ?? {}).length);
  if (missing.length)
    wizardProblem(`These options have no description or tags, so the audience can't "see" them: ${missing.map((m) => m.label).join(", ")}. Auto-tag failed for them just now: open each in Ad Creative and press Re-run auto-tag to see why, or add a short description.`);

  const campaignType = String(formData.get("campaign_type") ?? "prospecting") as CampaignType;
  if (!(campaignType in CAMPAIGN_TYPES)) wizardProblem("Invalid campaign type");
  const target: Target = targetFromForm(formData);
  const hasCompetitor = options.some((o) => (o.tags as Record<string, unknown> | undefined)?.competitor === true);
  const ownCount = options.length - options.filter((o) => (o.tags as Record<string, unknown> | undefined)?.competitor === true).length;
  if (hasCompetitor && ownCount < 1) wizardProblem("Add at least one of your own ads to benchmark against the competitor's.");
  // Fair benchmark (default when competitor ads are in the test): everyone is new to both brands
  const fair = hasCompetitor && formData.get("benchmark_fair") === "1";
  const mix = fair
    ? { cold: 1, warm: 0, past_buyer: 0 }
    : { cold: Number(formData.get("mix_cold") ?? 0) / 100, warm: Number(formData.get("mix_warm") ?? 0) / 100, past_buyer: Number(formData.get("mix_past_buyer") ?? 0) / 100 };

  const capRaw = Number(formData.get("cost_cap_inr"));
  let simId: string;
  try {
    simId = await createSimulation({
    brandId: ctx.brand.id,
    name: String(formData.get("name") ?? "").trim() || `Simulation ${new Date().toLocaleDateString("en-IN")}`,
    goal,
    preset,
    costCapInr: capRaw > 0 ? Math.min(capRaw, COST_CAP.ceiling) : costCapFor(options.length),
    createdBy: ctx.userId,
    campaignType,
    target,
    mix,
    context: {
      placement: String(formData.get("placement") ?? "") || undefined,
      season: String(formData.get("season") ?? "") || undefined,
      competitors: String(formData.get("competitors") ?? "") || undefined,
      brand_familiarity: String(formData.get("brand_familiarity") ?? "") || undefined,
      ...(hasCompetitor ? { benchmark: fair ? "fair" : "as_is" } : {}),
    },
    options,
    prepareNow: false,
  });
  } catch (e) {
    wizardProblem(e instanceof Error ? e.message : "Couldn't start the simulation.");
  }

  const hypothesisId = String(formData.get("hypothesis_id") ?? "");
  if (hypothesisId) await supabase.from("hypotheses").update({ status: "simulated" }).eq("id", hypothesisId).eq("brand_id", ctx.brand.id);
  if (creativeIds.length) await supabase.from("creatives").update({ status: "simulated" }).in("id", creativeIds).eq("status", "draft");

  redirect(`/simulations/${simId}`);
}

/**
 * Runs a finished test again with exactly the same ads, audience, campaign type, mix, size and context.
 * The brand panel is fixed (same brand + buyer + campaign type → same people), so a re-run shows the same
 * people the same ads: comparing the two runs shows how consistent the simulated audience is.
 */
export async function rerunSimulation(formData: FormData) {
  const ctx = await requireBrand();
  assertCan(ctx, "run_simulations");
  if (!ctx.hasConsent) throw new Error("Give data consent on the Brand page before running simulations.");
  const supabase = await createClient();
  const id = String(formData.get("simulation_id"));
  const { data: sim } = await supabase.from("simulations").select("*").eq("id", id).eq("brand_id", ctx.brand.id).maybeSingle();
  if (!sim) throw new Error("Simulation not found");
  if (sim.goal === "backtest" || sim.source !== "app") throw new Error("Only tests started in the app can be re-run here.");
  const { data: opts } = await supabase.from("simulation_options").select("*").eq("simulation_id", id).order("position");
  const options: NewOption[] = (opts ?? []).map((o) => ({
    label: o.label,
    creative_id: o.creative_id,
    description: o.description,
    headline: o.headline,
    primary_text: o.primary_text,
    offer: o.offer,
    language: o.language,
    format: o.format,
    tags: o.tags ?? {},
  }));
  const base = String(sim.name).replace(/ · re-run \d+$/, "");
  const { count } = await supabase.from("simulations").select("id", { count: "exact", head: true }).eq("brand_id", ctx.brand.id).like("name", `${base} · re-run %`);
  const simId = await createSimulation({
    brandId: ctx.brand.id,
    name: `${base} · re-run ${(count ?? 0) + 1}`,
    goal: sim.goal as GoalKey,
    preset: sim.preset as PresetKey,
    costCapInr: Number(sim.cost_cap_inr) || DEFAULT_COST_CAP_INR,
    createdBy: ctx.userId,
    campaignType: (sim.campaign_type ?? "prospecting") as CampaignType,
    target: (sim.target ?? {}) as Target,
    mix: sim.audience_mix ?? undefined,
    context: sim.context ?? {},
    options,
    prepareNow: false,
  });
  redirect(`/simulations/${simId}`);
}

export async function setBlindPick(formData: FormData) {
  const ctx = await requireBrand();
  assertCan(ctx, "blind_pick");
  const supabase = await createClient();
  const simId = String(formData.get("simulation_id"));
  const optionId = String(formData.get("option_id") ?? "");
  const { error } = await supabase.rpc("set_blind_pick", { sim: simId, option: optionId || null });
  if (error) throw error;
  revalidatePath(`/simulations/${simId}`);
}

export async function skipBlindPick(formData: FormData) {
  const ctx = await requireBrand();
  assertCan(ctx, "blind_pick");
  const supabase = await createClient();
  const simId = String(formData.get("simulation_id"));
  const { error } = await supabase.rpc("set_blind_pick", { sim: simId, option: null });
  if (error) throw error;
  revalidatePath(`/simulations/${simId}`);
}

/** Saves an approval as a new version (full history) and syncs the ledger. */
export async function saveApproval(formData: FormData) {
  const ctx = await requireBrand();
  assertCan(ctx, "approve");
  const supabase = await createClient();
  const simId = String(formData.get("simulation_id"));
  // Competitor ads are a yardstick only: never approved or locked in the ledger
  const { data: optTags } = await supabase.from("simulation_options").select("id, tags").eq("simulation_id", String(formData.get("simulation_id")));
  const compIds = new Set((optTags ?? []).filter((o) => (o.tags as Record<string, unknown> | null)?.competitor === true).map((o) => o.id as string));
  const optionIds = formData.getAll("option_id").map(String).filter((id) => !compIds.has(id));
  const note = String(formData.get("note") ?? "").trim() || null;

  const { data: sim } = await supabase.from("simulations").select("*").eq("id", simId).eq("brand_id", ctx.brand.id).single();
  if (!sim) throw new Error("Not found");

  const { data: last } = await supabase.from("approvals").select("version").eq("simulation_id", simId).order("version", { ascending: false }).limit(1);
  const version = (last?.[0]?.version ?? 0) + 1;
  const { error } = await supabase.from("approvals").insert({ simulation_id: simId, version, approved_option_ids: optionIds, note, changed_by: ctx.userId });
  if (error) throw error;

  const { data: results } = await supabase.from("sim_results").select("*").eq("simulation_id", simId);
  const { data: existing } = await supabase.from("ledger_entries").select("*").eq("simulation_id", simId);
  const existingByOption = new Map((existing ?? []).map((e) => [e.option_id, e]));
  const versions = { engine: sim.engine_version, prompt: sim.prompt_version, personas: sim.persona_set_version, model: sim.model, approval_version: version };

  for (const optionId of optionIds) {
    const r = results?.find((x) => x.option_id === optionId);
    if (!r || existingByOption.has(optionId)) continue;
    const { data: entry } = await supabase
      .from("ledger_entries")
      .insert({
        brand_id: ctx.brand.id,
        simulation_id: simId,
        option_id: optionId,
        metric: "sim_click_rate",
        predicted: r.click_rate,
        band_low: r.click_low,
        band_high: r.click_high,
        is_demo: sim.is_demo,
        versions,
      })
      .select("*")
      .single();
    if (entry) await supabase.from("ledger_history").insert({ entry_id: entry.id, changed_by: ctx.userId, before: null, after: entry });
  }
  for (const [optionId, entry] of existingByOption) {
    if (!optionIds.includes(optionId)) {
      await supabase.from("ledger_history").insert({ entry_id: entry.id, changed_by: ctx.userId, before: entry, after: { removed_by_approval_version: version } });
      await supabase.from("ledger_entries").delete().eq("id", entry.id);
    }
  }
  revalidatePath(`/simulations/${simId}`);
  // Tell the team (founder, 16 Nov 2026: every approval emails srishiv@digimuse.in)
  {
    const { data: s2 } = await supabase.from("simulations").select("name").eq("id", simId).single();
    const { data: opts } = await supabase.from("simulation_options").select("id, label").in("id", optionIds.length ? optionIds : ["00000000-0000-0000-0000-000000000000"]);
    await teamAlert(`Ads approved: ${ctx.brand.name} · ${s2?.name ?? "test"}`, [
      `${ctx.brand.name} approved ${optionIds.length} ad${optionIds.length === 1 ? "" : "s"} in "${s2?.name ?? "a test"}".`,
      ...(opts ?? []).map((o) => `• ${o.label}`),
      note ? `Note: ${note}` : "",
    ].filter(Boolean), { label: "Open the test", path: `/simulations/${simId}` }).catch(() => null);
  }
  revalidatePath("/ledger");
}

/** Pause a running simulation (29 Nov 2026): queued work waits, no AI credits are used until Resume. */
export async function pauseSimulation(formData: FormData) {
  const ctx = await requireBrand();
  assertCan(ctx, "run_simulations");
  const simId = String(formData.get("simulation_id"));
  const db = createAdminClient();
  const { data: sim } = await db.from("simulations").select("status").eq("id", simId).eq("brand_id", ctx.brand.id).maybeSingle();
  if (!sim || !["preparing", "running"].includes(sim.status)) return;
  const { error } = await db.from("simulations").update({ status: "paused", paused_from: sim.status }).eq("id", simId).eq("status", sim.status);
  if (error) throw new Error("Pause needs database update 0029_pause.sql. Ask the PerfX team to run it.");
  revalidatePath(`/simulations/${simId}`);
  revalidatePath("/simulations");
}

/** Resume a paused simulation where it left off. */
export async function resumeSimulation(formData: FormData) {
  const ctx = await requireBrand();
  assertCan(ctx, "run_simulations");
  const simId = String(formData.get("simulation_id"));
  const db = createAdminClient();
  const { data: sim } = await db.from("simulations").select("status, paused_from").eq("id", simId).eq("brand_id", ctx.brand.id).maybeSingle();
  if (!sim || sim.status !== "paused") return;
  await db.from("simulations").update({ status: sim.paused_from === "preparing" ? "preparing" : "running", paused_from: null }).eq("id", simId).eq("status", "paused");
  revalidatePath(`/simulations/${simId}`);
  revalidatePath("/simulations");
}

/**
 * Stop early and rank what has been collected so far (saves the rest of the credits).
 * With no reactions yet there is nothing to rank, so the run is cancelled instead.
 */
export async function stopAndScoreSimulation(formData: FormData) {
  const ctx = await requireBrand();
  assertCan(ctx, "run_simulations");
  const simId = String(formData.get("simulation_id"));
  const db = createAdminClient();
  const { data: sim } = await db.from("simulations").select("status, done_calls").eq("id", simId).eq("brand_id", ctx.brand.id).maybeSingle();
  if (!sim || !["preparing", "running", "paused"].includes(sim.status)) return;
  await db.from("sim_jobs").update({ status: "failed" }).eq("simulation_id", simId).eq("status", "pending");
  if (!Number(sim.done_calls)) {
    await db.from("simulations").update({ status: "cancelled", paused_from: null }).eq("id", simId);
  } else {
    await db
      .from("simulations")
      .update({ status: "running", paused_from: null, was_capped: true, error: "Stopped early by you: results use the reactions collected so far." })
      .eq("id", simId);
    const { aggregateSimulation } = await import("@/lib/engine/run");
    await aggregateSimulation(simId);
  }
  revalidatePath(`/simulations/${simId}`);
  revalidatePath("/simulations");
}

export async function cancelSimulation(formData: FormData) {
  const ctx = await requireBrand();
  assertCan(ctx, "run_simulations");
  const supabase = await createClient();
  const simId = String(formData.get("simulation_id"));
  await supabase.from("simulations").update({ status: "cancelled" }).eq("id", simId).eq("brand_id", ctx.brand.id).in("status", ["preparing", "running", "paused"]);
  await createAdminClient().from("sim_jobs").update({ status: "failed" }).eq("simulation_id", simId).eq("status", "pending");
  revalidatePath(`/simulations/${simId}`);
}

/** Asks the run's personas one follow-up question about one ad (default: the #1 ad). */
export async function askAudienceAction(formData: FormData) {
  const ctx = await requireBrand();
  assertCan(ctx, "ask_audience");
  const supabase = await createClient();
  const simId = String(formData.get("simulation_id"));
  const { data: sim } = await supabase.from("simulations").select("id").eq("id", simId).eq("brand_id", ctx.brand.id).maybeSingle();
  if (!sim) throw new Error("Not found");
  await askAudience({
    simulationId: simId,
    optionId: String(formData.get("option_id") ?? "") || null,
    question: String(formData.get("question") ?? ""),
    userId: ctx.userId,
  });
  revalidatePath(`/simulations/${simId}`);
}

/** Creates (or keeps) a read-only share link for a finished simulation. */
export async function createShareLink(formData: FormData) {
  const ctx = await requireBrand();
  assertCan(ctx, "share_results");
  const supabase = await createClient();
  const simId = String(formData.get("simulation_id"));
  const { data: sim } = await supabase.from("simulations").select("id, status, share_token, share_expires_at").eq("id", simId).eq("brand_id", ctx.brand.id).maybeSingle();
  if (!sim) throw new Error("Not found");
  if (!["done", "capped"].includes(sim.status)) throw new Error("Share once the run has finished.");
  const expired = sim.share_expires_at && new Date(sim.share_expires_at) < new Date();
  if (!sim.share_token || expired) {
    await createAdminClient()
      .from("simulations")
      .update({
        share_token: randomBytes(18).toString("base64url"), // 144 random bits
        share_created_at: new Date().toISOString(),
        share_expires_at: new Date(Date.now() + SHARE_LINK_DAYS * 86_400_000).toISOString(),
        share_created_by: ctx.userId,
      })
      .eq("id", simId);
  }
  revalidatePath(`/simulations/${simId}`);
}

export async function revokeShareLink(formData: FormData) {
  const ctx = await requireBrand();
  assertCan(ctx, "share_results");
  const supabase = await createClient();
  const simId = String(formData.get("simulation_id"));
  const { data: sim } = await supabase.from("simulations").select("id").eq("id", simId).eq("brand_id", ctx.brand.id).maybeSingle();
  if (!sim) throw new Error("Not found");
  await createAdminClient().from("simulations").update({ share_token: null, share_created_at: null, share_expires_at: null, share_created_by: null }).eq("id", simId);
  revalidatePath(`/simulations/${simId}`);
}

/** Rename a simulation (29 Nov 2026). Same roles as running one. */
export async function renameSimulation(formData: FormData) {
  const ctx = await requireBrand();
  assertCan(ctx, "run_simulations");
  const id = String(formData.get("simulation_id") ?? "");
  const name = String(formData.get("name") ?? "").trim().slice(0, 120);
  if (!name) return;
  await createAdminClient().from("simulations").update({ name }).eq("id", id).eq("brand_id", ctx.brand.id);
  revalidatePath(`/simulations/${id}`);
  revalidatePath("/simulations");
}
