import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { RoleKey } from "@/lib/config";

export const WS_COOKIE = "perfx_ws";
export const BRAND_COOKIE = "perfx_brand";

export type Brand = {
  id: string;
  workspace_id: string;
  name: string;
  website: string | null;
  category: string | null;
  brand_stage: string | null;
  products: { name: string; price: number | null }[];
  aov_inr: number | null;
  cod_share_pct: number | null;
  target_cities: string | null;
  target_tiers: string[];
  languages: string[];
  age_range: string | null;
  genders: string | null;
  kpi: string | null;
  kpi_target: number | null;
  monthly_budget_inr: number | null;
};

export type AppContext = {
  userId: string;
  email: string;
  isAdmin: boolean;
  workspaces: { id: string; name: string; role: RoleKey }[];
  workspace: { id: string; name: string; role: RoleKey } | null;
  brands: Brand[];
  brand: Brand | null;
  hasConsent: boolean;
};

/** Everything a signed-in page needs: who you are, your workspace, the selected brand. */
export async function getContext(): Promise<AppContext> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [{ data: profile }, { data: memberships }] = await Promise.all([
    supabase.from("profiles").select("is_admin").eq("id", user.id).maybeSingle(),
    supabase.from("workspace_members").select("role, workspaces(id, name)").eq("user_id", user.id),
  ]);

  const workspaces = (memberships ?? [])
    .map((m) => {
      const ws = m.workspaces as unknown as { id: string; name: string } | null;
      return ws ? { id: ws.id, name: ws.name, role: m.role as RoleKey } : null;
    })
    .filter((w): w is { id: string; name: string; role: RoleKey } => w !== null);

  const jar = await cookies();
  const wsId = jar.get(WS_COOKIE)?.value;
  const workspace = workspaces.find((w) => w.id === wsId) ?? workspaces[0] ?? null;

  let brands: Brand[] = [];
  if (workspace) {
    const { data } = await supabase.from("brands").select("*").eq("workspace_id", workspace.id).order("created_at");
    brands = (data ?? []) as Brand[];
  }
  const brandId = jar.get(BRAND_COOKIE)?.value;
  const brand = brands.find((b) => b.id === brandId) ?? brands[0] ?? null;

  let hasConsent = false;
  if (brand) {
    const { data: consent } = await supabase
      .from("brand_consents")
      .select("id")
      .eq("brand_id", brand.id)
      .is("withdrawn_at", null)
      .limit(1);
    hasConsent = (consent ?? []).length > 0;
  }

  return {
    userId: user.id,
    email: user.email ?? "",
    isAdmin: Boolean(profile?.is_admin),
    workspaces,
    workspace,
    brands,
    brand,
    hasConsent,
  };
}

/** For pages that need a selected brand. Sends people to set one up if missing. */
export async function requireBrand() {
  const ctx = await getContext();
  if (!ctx.workspace) redirect("/welcome");
  if (!ctx.brand) redirect("/brand?new=1");
  return ctx as AppContext & { brand: Brand; workspace: NonNullable<AppContext["workspace"]> };
}

export async function requireAdmin() {
  const ctx = await getContext();
  if (!ctx.isAdmin) redirect("/home");
  return ctx;
}
