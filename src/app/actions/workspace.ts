"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { BRAND_COOKIE, WS_COOKIE, getContext } from "@/lib/context";
import { ROLES, type RoleKey } from "@/lib/config";
import { assertCan } from "@/lib/permissions";

const cookieOpts = { path: "/", httpOnly: true, sameSite: "lax" as const, maxAge: 60 * 60 * 24 * 365 };

export async function createWorkspace(formData: FormData) {
  const name = String(formData.get("name") ?? "").trim();
  const role = String(formData.get("role") ?? "founder_cmo") as RoleKey;
  let kind = String(formData.get("kind") ?? "brand");
  if (!name) throw new Error("Name is required");
  if (!(role in ROLES)) throw new Error("Invalid role");
  if (!["brand", "agency", "master"].includes(kind)) kind = "brand";
  const ctx = await getContext().catch(() => null);
  if (kind === "master" && !ctx?.isAdmin) kind = "agency"; // only the PerfX team gets a master space
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_workspace", { ws_name: name, creator_role: role });
  if (error) throw error;
  const wsId = data as string;
  const admin = createAdminClient();
  await admin.from("workspaces").update({ kind }).eq("id", wsId);
  const jar = await cookies();
  jar.set(WS_COOKIE, wsId, cookieOpts);
  jar.delete(BRAND_COOKIE);
  if (kind === "brand") {
    // A brand gets one view: the brand is created with the space, no separate "add a brand" step.
    const { data: brand } = await admin.from("brands").insert({ workspace_id: wsId, name, created_by: (await supabase.auth.getUser()).data.user?.id ?? null }).select("id").single();
    if (brand) jar.set(BRAND_COOKIE, brand.id, cookieOpts);
    redirect("/brand");
  }
  redirect("/brand?new=1");
}

export async function switchBrand(formData: FormData) {
  const value = String(formData.get("brand") ?? "");
  const [wsId, brandId] = value.split(":");
  const jar = await cookies();
  if (wsId) jar.set(WS_COOKIE, wsId, cookieOpts);
  if (brandId === "new") redirect("/brand?new=1");
  if (brandId) jar.set(BRAND_COOKIE, brandId, cookieOpts);
  revalidatePath("/", "layout");
}

export async function inviteMember(formData: FormData) {
  const ctx = await getContext();
  if (!ctx.workspace) throw new Error("No workspace");
  assertCan(ctx, "manage_team");
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const role = String(formData.get("role") ?? "performance_marketer") as RoleKey;
  if (!email.includes("@")) throw new Error("Enter a valid email");
  if (!(role in ROLES)) throw new Error("Invalid role");

  const supabase = await createClient();
  const admin = createAdminClient();
  const { data: existing } = await admin.from("profiles").select("id").ilike("email", email).maybeSingle();
  if (existing) {
    const { error } = await supabase.from("workspace_members").upsert({ workspace_id: ctx.workspace.id, user_id: existing.id, role });
    if (error) throw error;
  } else {
    const { error } = await supabase
      .from("workspace_invites")
      .upsert({ workspace_id: ctx.workspace.id, email, role, invited_by: ctx.userId }, { onConflict: "workspace_id,email" });
    if (error) throw error;
    const origin = process.env.NEXT_PUBLIC_SITE_URL ?? "";
    await admin.auth.admin.inviteUserByEmail(email, origin ? { redirectTo: `${origin}/auth/callback` } : undefined);
  }
  revalidatePath("/settings");
}

export async function updateMemberRole(formData: FormData) {
  const ctx = await getContext();
  if (!ctx.workspace) return;
  assertCan(ctx, "manage_team");
  const userId = String(formData.get("user_id"));
  const role = String(formData.get("role")) as RoleKey;
  if (!(role in ROLES)) throw new Error("Invalid role");
  const supabase = await createClient();
  await supabase.from("workspace_members").update({ role }).eq("workspace_id", ctx.workspace.id).eq("user_id", userId);
  revalidatePath("/settings");
}

export async function removeMember(formData: FormData) {
  const ctx = await getContext();
  if (!ctx.workspace) return;
  assertCan(ctx, "manage_team");
  const userId = String(formData.get("user_id"));
  if (userId === ctx.userId) throw new Error("You can't remove yourself");
  const supabase = await createClient();
  await supabase.from("workspace_members").delete().eq("workspace_id", ctx.workspace.id).eq("user_id", userId);
  revalidatePath("/settings");
}

export async function cancelInvite(formData: FormData) {
  assertCan(await getContext(), "manage_team");
  const supabase = await createClient();
  await supabase.from("workspace_invites").delete().eq("id", String(formData.get("id")));
  revalidatePath("/settings");
}
