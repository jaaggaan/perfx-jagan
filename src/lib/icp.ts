import type { Target } from "@/lib/engine/audience";

type BrandLike = {
  customer_type?: string | null;
  icp?: unknown;
  age_range?: string | null;
  genders?: string | null;
  target_tiers?: string[] | null;
  languages?: string[] | null;
};

/** The brand's ideal customer as a simulation target. Falls back to the older audience fields on the brand. */
export function brandTarget(b: BrandLike): Target {
  const icp = (b.icp ?? {}) as Target;
  if (icp && Object.keys(icp).length) return { ...icp, customer_type: (b.customer_type as Target["customer_type"]) ?? icp.customer_type ?? "b2c" };
  const [lo, hi] = String(b.age_range ?? "").split(/[-–]/).map((x) => Number(x.trim()));
  const g = String(b.genders ?? "").toLowerCase();
  return {
    customer_type: b.customer_type === "b2b" ? "b2b" : "b2c",
    age_min: lo || undefined,
    age_max: hi || undefined,
    genders: g.startsWith("w") || g === "f" || g.includes("female") ? ["F"] : g.startsWith("m") && !g.includes("all") ? ["M"] : [],
    tiers: (b.target_tiers ?? []).filter((t) => /^Tier [123]$/.test(t)),
    languages: b.languages ?? [],
  };
}
