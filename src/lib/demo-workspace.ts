import { createAdminClient } from "@/lib/supabase/admin";
import { createSimulation, type NewOption } from "@/lib/engine/run";
import { askAudience } from "@/lib/engine/ask";
import { analysePerformance } from "@/lib/engine/insights";
import { rollUp, type PastRow } from "@/lib/performance";
import { VERSIONS } from "@/lib/config";

/**
 * Demo workspace for showing PerfX to people (founder, 16 Nov 2026).
 * A FICTIONAL brand with sample past ads, ideal customer, ideas and creatives. The simulations are REAL runs
 * on the real audience pool (so every results screen is genuine engine output); ledger actuals and
 * micro-test numbers are SAMPLE values, marked as such. Admin-only to build, finish or delete.
 */

export const DEMO_NAME = "Demo · Kesar & Clay (sample data)";
const BRAND = "Kesar & Clay (sample)";

const CREATIVES = [
  {
    name: "Reel - Haldi glow demo (Hinglish)",
    kind: "video",
    description: "15-second vertical reel. A 26-year-old woman, face to camera in her bathroom, applies a turmeric-kesar face pack, then shows glowing skin after washing. On-screen text: '7 din mein natural glow'. Ends on the jar and 'Free mini serum with first order'.",
    headline: "7 din mein natural glow",
    primary_text: "Haldi + kesar, no harsh chemicals. Free mini serum with your first order. COD available.",
    offer: "Free mini serum with first order",
    language: "Hinglish",
    tags: { hook: "face to camera demo", format: "reel", angle: "results", offer: "free gift", language: "Hinglish", faces: "yes" },
  },
  {
    name: "Static - Flat 25% off (Hindi)",
    kind: "image",
    description: "Square static. The face-pack jar on a bright yellow background with a big '25% OFF' badge. Hindi headline 'Asli haldi, asli chamak'. Small text: 'Sirf aaj tak'.",
    headline: "Asli haldi, asli chamak",
    primary_text: "Flat 25% off on Kesar & Clay face pack. Sirf aaj tak. Cash on delivery available.",
    offer: "25% off today",
    language: "Hindi",
    tags: { hook: "price badge", format: "static", angle: "price", offer: "discount", language: "Hindi", faces: "no" },
  },
  {
    name: "Carousel - Ingredient story (English)",
    kind: "carousel",
    description: "4-card carousel in muted luxury tones: card 1 turmeric root, card 2 saffron strands, card 3 multani mitti, card 4 the jar with 'Crafted in small batches'. Premium, calm, no people.",
    headline: "Four ingredients. Nothing else.",
    primary_text: "Small-batch face pack with turmeric, saffron, multani mitti and sandalwood. Dermatologically tested.",
    offer: null,
    language: "English",
    tags: { hook: "ingredients", format: "carousel", angle: "quality", offer: "none", language: "English", faces: "no" },
  },
  {
    name: "Reel - Dermatologist explains (English)",
    kind: "video",
    description: "20-second reel. A dermatologist in a white coat explains why turmeric helps dull skin, then shows the ingredient list. Text: 'Dermat-approved. Patch tested.' Ends with 'COD available'.",
    headline: "Dermat-approved glow",
    primary_text: "A dermatologist explains what turmeric actually does for your skin. Patch tested. COD available.",
    offer: null,
    language: "English",
    tags: { hook: "expert", format: "reel", angle: "trust", offer: "none", language: "English", faces: "yes" },
  },
  {
    name: "Static - Free gift above Rs 599 (Hinglish)",
    kind: "image",
    description: "Square static. Jar plus a small gift box with a bow. Headline 'Free gift on ₹599+'. Hinglish tagline 'Glow bhi, gift bhi'.",
    headline: "Glow bhi, gift bhi",
    primary_text: "Free gift on orders above ₹599. Turmeric-kesar face pack, made in India.",
    offer: "Free gift above ₹599",
    language: "Hinglish",
    tags: { hook: "gift", format: "static", angle: "value", offer: "free gift", language: "Hinglish", faces: "no" },
  },
  {
    name: "UGC - College routine (Hinglish)",
    kind: "video",
    description: "Phone-shot UGC reel. A college student shows her 2-minute morning routine in a hostel room, uses the face pack, and says 'pocket-friendly and actually works'. Casual, unpolished.",
    headline: "My 2-minute hostel routine",
    primary_text: "Pocket-friendly glow that actually works. Try it with COD.",
    offer: null,
    language: "Hinglish",
    tags: { hook: "UGC routine", format: "reel", angle: "relatable", offer: "none", language: "Hinglish", faces: "yes" },
  },
] as const;

// Sample past ads (fictional). Names that match a creative get linked to it.
function pastAds() {
  const rows: Record<string, unknown>[] = [];
  const base = [
    ["Prospecting - Women 22-35", "Broad - Tier 1+2", "Reel - Haldi glow demo (Hinglish)", 118000, 2.4, 3.6],
    ["Prospecting - Women 22-35", "Broad - Tier 1+2", "Static - Flat 25% off (Hindi)", 64000, 1.7, 2.4],
    ["Prospecting - Women 22-35", "Interest - Beauty", "Carousel - Ingredient story (English)", 52000, 0.9, 1.3],
    ["Prospecting - Women 22-35", "Interest - Beauty", "Reel - Dermatologist explains (English)", 71000, 1.5, 2.9],
    ["Prospecting - Tier 2+3", "Tier 2+3 - Hindi belt", "Static - Flat 25% off (Hindi)", 48000, 2.1, 2.8],
    ["Prospecting - Tier 2+3", "Tier 2+3 - Hindi belt", "UGC - College routine (Hinglish)", 39000, 2.6, 3.1],
    ["Prospecting - Tier 2+3", "Tier 2+3 - South", "Carousel - Ingredient story (English)", 22000, 0.7, 0.9],
    ["Retargeting - Cart", "Cart 14d", "Static - Free gift above Rs 599 (Hinglish)", 28000, 3.4, 5.2],
    ["Retargeting - Cart", "Cart 14d", "Reel - Dermatologist explains (English)", 19000, 2.9, 4.6],
    ["Retargeting - Viewers", "Video viewers 30d", "Reel - Haldi glow demo (Hinglish)", 24000, 2.8, 4.1],
    ["Festive - Diwali 2025", "Broad - All India", "Static - Free gift above Rs 599 (Hinglish)", 96000, 1.9, 3.3],
    ["Festive - Diwali 2025", "Broad - All India", "Reel - Haldi glow demo (Hinglish)", 132000, 2.2, 3.8],
    ["Festive - Diwali 2025", "Broad - All India", "Static - Diwali hamper (English)", 54000, 1.1, 1.6],
    ["Prospecting - Women 22-35", "Lookalike 1%", "Reel - Founder story (English)", 41000, 1.2, 1.8],
    ["Prospecting - Women 22-35", "Lookalike 1%", "Static - Before after (Hinglish)", 36000, 1.6, 2.2],
    ["Prospecting - Tier 2+3", "Tier 2+3 - Hindi belt", "Reel - Mom and daughter (Hindi)", 44000, 2.3, 2.9],
  ] as const;
  base.forEach(([campaign, adset, ad, spend, ctr, roas], i) => {
    const impressions = Math.round((spend / 140) * 1000); // ~₹140 CPM 🔴 sample
    const clicks = Math.round((impressions * ctr) / 100);
    const revenue = spend * roas;
    const purchases = Math.round(revenue / 549);
    const start = new Date(Date.now() - (300 - i * 16) * 86400000);
    const end = new Date(start.getTime() + 21 * 86400000);
    rows.push({
      level: "ad",
      campaign_name: campaign,
      adset_name: adset,
      ad_name: ad,
      spend_inr: spend,
      impressions,
      clicks,
      ctr,
      purchases,
      results: purchases,
      result_type: "purchase",
      roas,
      cpa_inr: purchases ? Math.round(spend / purchases) : null,
      start_date: start.toISOString().slice(0, 10),
      end_date: end.toISOString().slice(0, 10),
    });
  });
  return rows;
}

export async function findDemo(userId: string) {
  const db = createAdminClient();
  const { data } = await db.from("workspaces").select("id, name, created_at, brands(id, name)").eq("name", DEMO_NAME).eq("created_by", userId).order("created_at", { ascending: false }).limit(1);
  const ws = data?.[0];
  if (!ws) return null;
  const brand = (ws.brands as unknown as { id: string; name: string }[])?.[0] ?? null;
  const { data: sims } = brand ? await db.from("simulations").select("id, name, status, done_calls, total_calls, cost_inr").eq("brand_id", brand.id).order("created_at") : { data: [] };
  const { count: ledger } = brand ? await db.from("ledger_entries").select("id", { count: "exact", head: true }).eq("brand_id", brand.id) : { count: 0 };
  return { workspaceId: ws.id as string, brandId: brand?.id ?? null, sims: sims ?? [], finished: (ledger ?? 0) > 0 };
}

export async function buildDemo(userId: string) {
  const db = createAdminClient();
  const existing = await findDemo(userId);
  if (existing) throw new Error("A demo workspace already exists. Delete it first to rebuild.");

  const { data: ws, error: wsErr } = await db.from("workspaces").insert({ name: DEMO_NAME, created_by: userId }).select("id").single();
  if (wsErr || !ws) throw new Error("Couldn't create the workspace.");
  await db.from("workspace_members").insert({ workspace_id: ws.id, user_id: userId, role: "founder_cmo" });

  const target = {
    customer_type: "b2c" as const,
    age_min: 20,
    age_max: 38,
    genders: ["F"],
    tiers: ["Tier 1", "Tier 2", "Tier 3"],
    interests: ["Shopping and fashion", "Fitness and wellness"],
    income_min: 25000,
    description: "Women 20–38 in cities and towns who want natural skincare that works, at a fair price. Many prefer COD and trust reviews, demos and dermatologists over celebrity ads.",
  };
  const { data: brand, error: bErr } = await db
    .from("brands")
    .insert({
      workspace_id: ws.id,
      name: BRAND,
      website: null,
      category: "Beauty & skincare (D2C)",
      brand_stage: "new",
      products: [
        { name: "Turmeric-kesar face pack 100g", price: 549 },
        { name: "Saffron glow serum 30ml", price: 699 },
        { name: "Glow kit (pack + serum)", price: 1099 },
      ],
      aov_inr: 649,
      cod_share_pct: 52,
      target_cities: "Delhi NCR, Mumbai, Pune, Jaipur, Lucknow, Indore, Bhopal, Patna",
      target_tiers: ["Tier 1", "Tier 2", "Tier 3"],
      languages: ["Hindi", "English", "Hinglish"],
      age_range: "20-38",
      genders: "Women",
      kpi: "ROAS",
      kpi_target: 3,
      monthly_budget_inr: 600000,
      customer_type: "b2c",
      icp: target,
      icp_source: "typed",
      created_by: userId,
    })
    .select("id")
    .single();
  if (bErr || !brand) throw new Error("Couldn't create the brand.");

  await db.from("brand_consents").insert({ brand_id: brand.id, consent_version: "demo", consent_text: "Sample brand for demonstrations. No real customer data.", accepted_by: userId });

  const { data: creatives } = await db
    .from("creatives")
    .insert(CREATIVES.map((c) => ({ ...c, brand_id: brand.id, tags_source: "human", status: "draft", created_by: userId })))
    .select("id, name, kind, description, headline, primary_text, offer, language, tags");
  const byName = new Map((creatives ?? []).map((c) => [c.name, c]));

  const { data: imp } = await db.from("past_ad_imports").insert({ brand_id: brand.id, file_name: "sample_meta_export.csv", window_months: 12, row_count: 16, matched_count: 0, created_by: userId }).select("id").single();
  const rows = pastAds().map((r) => ({ ...r, brand_id: brand.id, import_id: imp?.id ?? null, creative_id: byName.get(String(r.ad_name))?.id ?? null }));
  await db.from("past_ads").insert(rows);
  if (imp) await db.from("past_ad_imports").update({ matched_count: rows.filter((r) => r.creative_id).length }).eq("id", imp.id);

  await db.from("hypotheses").insert([
    { brand_id: brand.id, text: "A face-to-camera demo beats a price badge with Tier 2 women.", segment: "Tier 2 · women 22–34", angle: "demo vs price", status: "simulated", created_by: userId },
    { brand_id: brand.id, text: "A free gift converts better than a % discount for COD buyers.", segment: "COD buyers", angle: "offer", status: "simulated", created_by: userId },
    { brand_id: brand.id, text: "Hinglish UGC outperforms polished English creative in Tier 3.", segment: "Tier 3", angle: "language", status: "open", created_by: userId },
  ]);

  const opt = (name: string): NewOption => {
    const c = byName.get(name)!;
    return { label: c.name, creative_id: c.id, description: c.description, headline: c.headline, primary_text: c.primary_text, offer: c.offer, language: c.language, format: c.kind, tags: c.tags ?? {} };
  };
  const common = { brandId: brand.id, preset: "quick" as const, createdBy: userId, campaignType: "prospecting" as const, target, costCapInr: 250 };
  await createSimulation({ ...common, name: "Diwali launch · pick the winner", goal: "pick_winner", context: { placement: "Reels", season: "Diwali" }, options: [opt(CREATIVES[0].name), opt(CREATIVES[1].name), opt(CREATIVES[2].name)] });
  await createSimulation({ ...common, name: "Offer test · 25% off vs free gift", goal: "test_offer", context: { placement: "Feed" }, options: [opt(CREATIVES[1].name), opt(CREATIVES[4].name)] });
  await createSimulation({ ...common, name: "Angle test · expert vs UGC vs demo", goal: "test_angle", context: { placement: "Reels" }, options: [opt(CREATIVES[3].name), opt(CREATIVES[5].name), opt(CREATIVES[0].name)] });
  await db.from("creatives").update({ status: "simulated" }).eq("brand_id", brand.id);
  return { workspaceId: ws.id as string, brandId: brand.id as string };
}

/** After the runs finish: approvals + ledger (sample actuals), a micro-test, two audience questions, and the AI analysis of past ads. */
export async function finishDemo(userId: string) {
  const db = createAdminClient();
  const demo = await findDemo(userId);
  if (!demo?.brandId) throw new Error("No demo workspace yet.");
  const notDone = demo.sims.filter((s) => !["done", "capped"].includes(String(s.status)));
  if (notDone.length) throw new Error(`Still running: ${notDone.map((s) => s.name).join(", ")}. Try again when they finish.`);
  if (demo.finished) throw new Error("The demo is already finished.");

  const { data: simRows } = await db.from("simulations").select("*").eq("brand_id", demo.brandId).order("created_at");
  let k = 0;
  for (const sim of simRows ?? []) {
    const { data: results } = await db.from("sim_results").select("*").eq("simulation_id", sim.id).order("rank");
    const top = (results ?? []).slice(0, 2);
    if (!top.length) continue;
    await db.from("approvals").insert({ simulation_id: sim.id, version: 1, approved_option_ids: top.map((r) => r.option_id), note: "Sample approval for the demo.", changed_by: userId });
    const versions = { engine: sim.engine_version, prompt: sim.prompt_version, personas: sim.persona_set_version, model: sim.model, approval_version: 1, sample_actuals: true };
    for (const r of top) {
      // SAMPLE actual: mostly inside the band, one deliberate miss so the ledger shows both.
      const miss = k === 2;
      const mid = (Number(r.click_low) + Number(r.click_high)) / 2;
      const actual = miss ? Number(r.click_high) * 1.35 : mid * (0.9 + (k % 3) * 0.08);
      const inBand = actual >= Number(r.click_low) && actual <= Number(r.click_high);
      await db.from("ledger_entries").insert({
        brand_id: demo.brandId,
        simulation_id: sim.id,
        option_id: r.option_id,
        metric: "sim_click_rate",
        predicted: r.click_rate,
        band_low: r.click_low,
        band_high: r.click_high,
        actual_ctr: Number(actual.toFixed(4)),
        status: inBand ? "hit" : "miss",
        miss_cause: inBand ? null : "external",
        is_demo: true,
        versions,
      });
      k++;
    }
  }

  // A finished micro-test on the first simulation's top two (sample numbers)
  const first = simRows?.[0];
  if (first) {
    const { data: r } = await db.from("sim_results").select("option_id, rank").eq("simulation_id", first.id).order("rank").limit(2);
    if (r?.length) {
      const { data: plan } = await db
        .from("test_plans")
        .insert({ brand_id: demo.brandId, simulation_id: first.id, name: "Diwali micro-test (sample)", option_ids: r.map((x) => x.option_id), budget_per_ad_inr: 1500, days: 5, cities: "Pune, Jaipur, Lucknow, Indore", status: "done", created_by: userId })
        .select("id")
        .single();
      if (plan)
        await db.from("test_results").insert(
          r.map((x, i) => ({ test_plan_id: plan.id, option_id: x.option_id, spend_inr: 1500, impressions: i ? 10400 : 11200, clicks: i ? 168 : 263, ctr: i ? 1.62 : 2.35, cpa_inr: i ? 310 : 214, roas: i ? 2.1 : 3.0, recorded_by: userId })),
        );
    }
  }
  // Two real questions to the simulated audience, run alongside the analysis to stay inside the time limit
  const asks = first
    ? ["What would make you trust this brand enough to order?", "Would you pay ₹549 for this, or wait for a sale? Why?"].map((q) =>
        askAudience({ simulationId: first.id, optionId: null, question: q, userId }).catch(() => null),
      )
    : [];

  // Real AI analysis of the sample past ads
  const { data: past } = await db
    .from("past_ads")
    .select("level, ad_name, adset_name, campaign_name, spend_inr, impressions, clicks, ctr, results, result_type, purchases, roas, cpa_inr, start_date, end_date, creative_id")
    .eq("brand_id", demo.brandId);
  const rows = (past ?? []) as PastRow[];
  if (rows.length) {
    const items = [...rollUp(rows, "campaign"), ...rollUp(rows, "adset"), ...rollUp(rows, "ad")];
    const { data: cs } = await db.from("creatives").select("id, tags").eq("brand_id", demo.brandId);
    const tags = new Map((cs ?? []).map((c) => [c.id as string, (c.tags ?? {}) as Record<string, string>]));
    const out = await analysePerformance({ brand: BRAND, category: "Beauty & skincare (D2C)", items, tags }).catch(() => null);
    if (out) await db.from("brand_insights").insert({ brand_id: demo.brandId, content: out.content, rows_used: out.rowsUsed, model: out.model, prompt_version: VERSIONS.insightPrompt, created_by: userId });
  }
  await Promise.all(asks);
}

export async function deleteDemo(userId: string) {
  const demo = await findDemo(userId);
  if (!demo) return;
  await createAdminClient().from("workspaces").delete().eq("id", demo.workspaceId).eq("name", DEMO_NAME);
}
