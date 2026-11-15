import type { RoleKey } from "@/lib/config";

/**
 * Who can do what. Approved matrix (14 Nov 2026). PerfX admins can do everything.
 * The same rules are enforced in the database (supabase/migrations/0002_roles.sql).
 */
const F: RoleKey = "founder_cmo";
const P: RoleKey = "performance_marketer";
const C: RoleKey = "creative_lead";
const S: RoleKey = "agency_strategist";

export const PERMISSIONS = {
  manage_team: [F],
  api_keys: [F, S],
  consent: [F],
  delete_data: [F],
  edit_brand: [F, P, S],
  upload_past_ads: [F, P, S],
  creatives: [F, P, C, S],
  run_simulations: [F, P, S],
  blind_pick: [F, P, C, S],
  approve: [F, P, S],
  studio: [F, P, C, S],
  deploy: [F, P, S],
  ledger_edit: [F, P, S],
  // Added 15 Nov 2026 (Claude's call, same roles as running simulations / approving — flagged for review)
  ask_audience: [F, P, S],
  share_results: [F, P, S],
} satisfies Record<string, RoleKey[]>;

export type Permission = keyof typeof PERMISSIONS;

export function can(ctx: { isAdmin: boolean; workspace: { role: RoleKey } | null }, p: Permission) {
  if (ctx.isAdmin) return true;
  if (!ctx.workspace) return false;
  return (PERMISSIONS[p] as RoleKey[]).includes(ctx.workspace.role);
}

export function assertCan(ctx: { isAdmin: boolean; workspace: { role: RoleKey } | null }, p: Permission) {
  if (!can(ctx, p)) throw new Error("Your role doesn't allow this. Ask your workspace's Founder / CMO.");
}
