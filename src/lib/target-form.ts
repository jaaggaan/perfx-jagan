import { META_INTERESTS } from "@/lib/personas/schema";
import type { Target } from "@/lib/engine/audience";
import { RE_POOL } from "@/lib/personas/re-skeleton";

/** Reads the ideal-customer fields (TargetFields) from a form. */
export function targetFromForm(formData: FormData): Target {
  const num = (k: string) => {
    const v = Number(formData.get(k));
    return Number.isFinite(v) && v > 0 ? v : undefined;
  };
  const list = (k: string, max = 10) => formData.getAll(k).map(String).filter(Boolean).slice(0, max);
  return {
    customer_type: formData.get("customer_type") === "b2b" ? "b2b" : "b2c",
    // Industry pool (B2C only): people in the market for property
    industry: formData.get("customer_type") !== "b2b" && formData.get("audience_pool") === RE_POOL ? RE_POOL : undefined,
    // Meta location targeting = where people live (city, state, "India", a country or "NRI")
    locations: String(formData.get("locations") ?? "").split(",").map((x) => x.trim()).filter(Boolean).slice(0, 12),
    age_min: num("age_min"),
    age_max: num("age_max"),
    genders: list("gender").filter((g) => ["F", "M"].includes(g)),
    tiers: list("tier").filter((t) => ["Tier 1", "Tier 2", "Tier 3", "Rural"].includes(t)),
    interests: list("interest").filter((i) => (META_INTERESTS as readonly string[]).includes(i)),
    languages: String(formData.get("languages") ?? "").split(",").map((x) => x.trim()).filter(Boolean).slice(0, 6),
    income_min: num("income_min"),
    roles: list("role", 8),
    company_sizes: list("company_size"),
    industries: list("industry"),
    description: String(formData.get("icp_description") ?? "").trim().slice(0, 600) || undefined,
  };
}
