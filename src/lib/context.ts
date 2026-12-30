import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { RoleKey } from "@/lib/config";
import { IS_SANDBOX, SANDBOX_WS } from "@/lib/sandbox";

export const WS_COOKIE = "perfx_ws";
export const BRAND_COOKIE = "perfx_brand";
/** brand = one brand, one view; agency = many client brands; master = founder's own space (real + demo brands). */
export type WorkspaceKind = "brand" | "agency" | "master";

export type Brand = {
  id: string;
  workspace_id: string;
  name: string;
  website: string | null;
  category: string | null;
  brand_stage: string | null;
  products: { name: string; price: number | null }[];
  /** One line learnt from the brand's website (migration 0030). */
  about?: string | null;
  site_meta?: { url?: string; source?: string; fetched_at?: string; count?: number; price_range?: { min: number; max: number; median: number } | null; error?: string } | null;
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
  workspaces: { id: string; name: string; kind: WorkspaceKind; role: RoleKey }[];
  workspace: { id: string; name: string; kind: WorkspaceKind; role: RoleKey } | null;
  brands: Brand[];
  brand: Brand | null;
  hasConsent: boolean;
  /** Sandbox deployment (lib/sandbox.ts): one pinned workspace, simulation and back-test parts only. */
  sandbox: boolean;
};

/**
 * Everything a signed-in page needs: who you are, your workspace, the selected brand.
 * Wrapped in React cache so the layout and the page share one lookup per request.
 */
export const getContext = cache(loadContext);

async function loadContext(): Promise<AppContext> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [{ data: profile }, { data: memberships }] = await Promise.all([
    supabase.from("profiles").select("is_admin").eq("id", user.id).maybeSingle(),
    supabase.from("workspace_members").select("role, workspaces(id, name, kind)").eq("user_id", user.id),
  ]);

  const allWorkspaces = (memberships ?? [])
    .map((m) => {
      const ws = m.workspaces as unknown as { id: string; name: string; kind: WorkspaceKind | null } | null;
      return ws ? { id: ws.id, name: ws.name, kind: (ws.kind ?? "agency") as WorkspaceKind, role: m.role as RoleKey } : null;
    })
    .filter((w): w is { id: string; name: string; kind: WorkspaceKind; role: RoleKey } => w !== null);
  // Sandbox: only its own workspace exists here, whatever the cookie says
  const workspaces = IS_SANDBOX && SANDBOX_WS ? allWorkspaces.filter((w) => w.id === SANDBOX_WS) : allWorkspaces;

  const jar = await cookies();
  const wsId = jar.get(WS_COOKIE)?.value;
  const workspace = workspaces.find((w) => w.id === wsId) ?? workspaces[0] ?? null;

  // Brands and their consent in one round trip
  const brands: Brand[] = [];
  const consented = new Set<string>();
  if (workspace) {
    const { data } = await supabase.from("brands").select("*, brand_consents(id, withdrawn_at)").eq("workspace_id", workspace.id).order("created_at");
    for (const row of data ?? []) {
      const { brand_consents, ...b } = row as Brand & { brand_consents: { id: string; withdrawn_at: string | null }[] | null };
      if ((brand_consents ?? []).some((c) => !c.withdrawn_at)) consented.add(b.id);
      brands.push(b as Brand);
    }
  }
  const brandId = jar.get(BRAND_COOKIE)?.value;
  const brand = brands.find((b) => b.id === brandId) ?? brands[0] ?? null;
  const hasConsent = brand ? consented.has(brand.id) : false;

  return {
    userId: user.id,
    email: user.email ?? "",
    isAdmin: Boolean(profile?.is_admin),
    workspaces,
    workspace,
    brands,
    brand,
    hasConsent,
    sandbox: IS_SANDBOX,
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

/** Back-test pages and actions: the PerfX team, or a sandbox deployment (its own workspace's brands only). */
export async function requireBacktest() {
  const ctx = await getContext();
  if (!ctx.isAdmin && !ctx.sandbox) redirect("/home");
  return ctx;
}
