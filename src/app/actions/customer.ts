"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireBrand } from "@/lib/context";
import { assertCan } from "@/lib/permissions";
import { MODELS } from "@/lib/config";
import { callClaudeStructured } from "@/lib/engine/claude";
import { brandConnection, graph } from "@/lib/meta/graph";
import { META_INTERESTS } from "@/lib/personas/schema";
import { B2B_INDUSTRIES, B2B_SIZES } from "@/lib/personas/skeleton";
import { targetFromForm } from "@/lib/target-form";
import type { Target } from "@/lib/engine/audience";

const back = (msg?: string) => redirect(`/brand?tab=customer${msg ? `&customer_msg=${encodeURIComponent(msg)}` : ""}`);
type Suggestion = { source: "website" | "meta" | "typed"; label: string; why: string; target: Target };

const arr = (enumv?: readonly string[]) => ({ type: "array", items: enumv ? { type: "string", enum: [...enumv] } : { type: "string" } });
const TARGET_SCHEMA = {
  type: "object",
  properties: {
    customer_type: { type: "string", enum: ["b2c", "b2b"] },
    age_min: { type: "integer" },
    age_max: { type: "integer" },
    genders: arr(["F", "M"]),
    tiers: arr(["Tier 1", "Tier 2", "Tier 3", "Rural"]),
    interests: arr(META_INTERESTS),
    languages: arr(),
    income_min: { type: "integer", description: "household ₹ per month; omit if unknown" },
    roles: arr(["Founder / owner", "Marketing head / CMO", "Performance marketing manager", "Brand manager", "Business head", "E-commerce / D2C manager", "Sales head"]),
    company_sizes: arr(B2B_SIZES),
    industries: arr(B2B_INDUSTRIES),
    description: { type: "string", description: "one or two sentences in plain words" },
  },
  required: ["customer_type", "description"],
};

const RULES = `Rules: India only. For consumer brands ALWAYS set income_min (household ₹ per month) from the price level: roughly the household income at which the product's price is an easy buy (e.g. ₹2,500 dresses → about ₹60,000; ₹300 snacks → leave low). Say the price point you used in the description. Leave a field out when there is no real basis for it (empty = everyone). Genders "F"/"M"; both or empty = everyone.
Tiers: Tier 1 = 8 metros, Tier 2 = cities of 5–50 lakh, Tier 3 = smaller towns, Rural = villages. B2B only if the brand sells to businesses.`;

function clean(t: Target): Target {
  const out: Target = { ...t };
  for (const [k, v] of Object.entries(out)) if (v === null || (Array.isArray(v) && !v.length)) delete (out as Record<string, unknown>)[k];
  if (out.age_min && out.age_max && out.age_min > out.age_max) [out.age_min, out.age_max] = [out.age_max, out.age_min];
  return out;
}

async function save(target: Target, source: string) {
  const ctx = await requireBrand();
  assertCan(ctx, "edit_brand");
  const supabase = await createClient();
  const t = clean(target);
  const { error } = await supabase.from("brands").update({ icp: t, customer_type: t.customer_type ?? "b2c", icp_source: source, updated_at: new Date().toISOString() }).eq("id", ctx.brand.id);
  if (error) throw error;
  revalidatePath("/", "layout");
}

/** Way 1: set it with the form. */
export async function saveCustomer(formData: FormData) {
  await save(targetFromForm(formData), "set");
  back("Saved. New simulations start with this customer.");
}

/** Way 2: type it in plain words; the AI turns it into the form for the brand to check. */
export async function describeCustomer(formData: FormData) {
  const ctx = await requireBrand();
  assertCan(ctx, "edit_brand");
  const text = String(formData.get("text") ?? "").trim().slice(0, 1500);
  if (text.length < 10) back("Write a sentence or two about who buys from you.");
  try {
    const res = await callClaudeStructured<Target>({
      model: MODELS.ask,
      system: `Turn a brand's description of its customer into a structured ad-targeting profile. ${RULES}`,
      content: `Brand: ${ctx.brand.name} (${ctx.brand.category ?? "category not given"})\nTheir words: "${text}"`,
      schema: TARGET_SCHEMA as never,
      maxTokens: 800,
    });
    await save({ ...res.data, description: text }, "typed");
  } catch {
    back("Couldn't read that. Please try again or use the form.");
  }
  back("Done. Check the fields below and adjust anything that's off.");
}

async function storeSuggestions(list: Suggestion[]) {
  const ctx = await requireBrand();
  const supabase = await createClient();
  const existing = ((ctx.brand as unknown as { icp_suggestions?: Suggestion[] }).icp_suggestions ?? []).filter((s) => !list.some((n) => n.source === s.source));
  await supabase.from("brands").update({ icp_suggestions: [...list, ...existing].slice(0, 8) }).eq("id", ctx.brand.id);
  revalidatePath("/brand");
}

/** Way 3: infer it from the brand's website. */
export async function suggestFromWebsite() {
  const ctx = await requireBrand();
  assertCan(ctx, "edit_brand");
  const site = ctx.brand.website?.trim();
  if (!site) back("Add your website on the Profile tab first.");
  let text = "";
  try {
    const url = new URL(/^https?:\/\//.test(site!) ? site! : `https://${site}`);
    if (!/^https?:$/.test(url.protocol) || /^(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(url.hostname)) throw new Error("bad host");
    const res = await fetch(url, { headers: { "user-agent": "PerfX/1.0 (+https://perfx-app.vercel.app)" }, signal: AbortSignal.timeout(12000) });
    const html = await res.text();
    text = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 9000);
  } catch {
    back("Couldn't open your website. Check the address on the Profile tab, or type your customer instead.");
  }
  try {
    const res = await callClaudeStructured<{ segments: { label: string; why: string; target: Target }[] }>({
      model: MODELS.ask,
      system: `You read a brand's website and suggest the 2 to 4 customer segments most likely to buy. Each gets a short label, one line on why (point to what on the site), and a targeting profile. ${RULES}`,
      content: `Brand: ${ctx.brand.name}\nWebsite text:\n${text}`,
      schema: { type: "object", properties: { segments: { type: "array", items: { type: "object", properties: { label: { type: "string" }, why: { type: "string" }, target: TARGET_SCHEMA }, required: ["label", "why", "target"] } } }, required: ["segments"] } as never,
      maxTokens: 2000,
    });
    await storeSuggestions(res.data.segments.slice(0, 4).map((s) => ({ source: "website", label: s.label, why: s.why, target: clean(s.target) })));
  } catch {
    back("Couldn't suggest segments this time. Please try again.");
  }
  back("Suggestions ready. Pick the one that fits best.");
}

type Breakdown = { age?: string; gender?: string; spend?: string; actions?: { action_type: string; value: string }[] };

/** Way 4: pull it from who actually responded to the brand's Meta ads (last 12 months). */
export async function suggestFromMeta() {
  const ctx = await requireBrand();
  assertCan(ctx, "edit_brand");
  const conn = await brandConnection(ctx.brand.id);
  if (!conn?.ad_account_id) back("Connect Meta and choose an ad account on the Data tab first.");
  const since = new Date();
  since.setFullYear(since.getFullYear() - 1);
  let rows: Breakdown[] = [];
  try {
    const page = await graph<{ data: Breakdown[] }>(`${conn!.ad_account_id}/insights`, conn!.token, {
      params: { level: "account", breakdowns: "age,gender", fields: "spend,actions", time_range: JSON.stringify({ since: since.toISOString().slice(0, 10), until: new Date().toISOString().slice(0, 10) }), limit: 100 },
    });
    rows = page.data ?? [];
  } catch {
    back("Meta didn't return results. Try again, or reconnect Meta.");
  }
  // Results = leads + purchases + conversations + link clicks, whichever the account has
  const results = (r: Breakdown) => (r.actions ?? []).filter((a) => /lead|purchase|messaging_conversation|link_click/.test(a.action_type)).reduce((s, a) => s + Number(a.value || 0), 0);
  const total = rows.reduce((s, r) => s + results(r), 0);
  if (!total) back("No results found in your Meta account for the last 12 months.");
  // Age groups that together bring ~80% of results
  const byAge = new Map<string, number>();
  const byGender = new Map<string, number>();
  for (const r of rows) {
    byAge.set(r.age ?? "", (byAge.get(r.age ?? "") ?? 0) + results(r));
    byGender.set(r.gender ?? "", (byGender.get(r.gender ?? "") ?? 0) + results(r));
  }
  const ages = [...byAge.entries()].filter(([a]) => /\d/.test(a)).sort((a, b) => b[1] - a[1]);
  const keep: string[] = [];
  let acc = 0;
  for (const [a, v] of ages) {
    if (acc / total >= 0.8) break;
    keep.push(a);
    acc += v;
  }
  const nums = keep.flatMap((a) => a.split(/[-+]/).map(Number).filter(Boolean));
  const women = (byGender.get("female") ?? 0) / total;
  const men = (byGender.get("male") ?? 0) / total;
  const genders = women >= 0.7 ? ["F"] : men >= 0.7 ? ["M"] : [];
  const target: Target = { customer_type: (ctx.brand as unknown as { customer_type?: "b2c" | "b2b" }).customer_type ?? "b2c", age_min: Math.min(...nums), age_max: Math.max(...nums) >= 65 ? 65 : Math.max(...nums), genders };
  const why = `From your last 12 months on Meta: ages ${keep.join(", ")} brought ${Math.round((acc / total) * 100)}% of results; women ${Math.round(women * 100)}%, men ${Math.round(men * 100)}%.`;
  await storeSuggestions([{ source: "meta", label: "Who responded to your Meta ads", why, target: clean(target) }]);
  back("Pulled from Meta. Review it below.");
}

/** Apply a suggestion as the brand's customer. */
export async function applySuggestion(formData: FormData) {
  const ctx = await requireBrand();
  const list = (ctx.brand as unknown as { icp_suggestions?: Suggestion[] }).icp_suggestions ?? [];
  const s = list[Number(formData.get("i"))];
  if (!s) back();
  await save({ ...(ctx.brand as unknown as { icp?: Target }).icp, ...s!.target, description: s!.target.description ?? s!.why }, s!.source);
  back("Applied. Adjust anything below if needed.");
}
