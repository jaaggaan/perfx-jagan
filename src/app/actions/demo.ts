"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireAdmin, WS_COOKIE, BRAND_COOKIE } from "@/lib/context";
import { buildDemo, deleteDemo, findDemo, finishDemo } from "@/lib/demo-workspace";

const back = (msg: string) => redirect(`/admin?tab=demo&msg=${encodeURIComponent(msg)}`);

async function openWorkspace(workspaceId: string, brandId: string | null) {
  const jar = await cookies();
  jar.set(WS_COOKIE, workspaceId, { path: "/", httpOnly: true, sameSite: "lax", secure: true });
  if (brandId) jar.set(BRAND_COOKIE, brandId, { path: "/", httpOnly: true, sameSite: "lax", secure: true });
}

export async function buildDemoAction() {
  const ctx = await requireAdmin();
  let msg = "Demo workspace created. 3 simulations are running in the background (about 10–20 minutes).";
  try {
    await buildDemo(ctx.userId);
  } catch (e) {
    msg = e instanceof Error ? e.message : "Couldn't build the demo.";
  }
  revalidatePath("/admin");
  back(msg);
}

export async function finishDemoAction() {
  const ctx = await requireAdmin();
  let msg = "Demo finished: approvals, ledger, micro-test, audience questions and past-ad analysis added.";
  try {
    await finishDemo(ctx.userId);
  } catch (e) {
    msg = e instanceof Error ? e.message : "Couldn't finish the demo.";
  }
  revalidatePath("/admin");
  back(msg);
}

export async function openDemoAction() {
  const ctx = await requireAdmin();
  const demo = await findDemo(ctx.userId);
  if (!demo) back("No demo workspace yet.");
  await openWorkspace(demo!.workspaceId, demo!.brandId);
  redirect("/home");
}

export async function deleteDemoAction() {
  const ctx = await requireAdmin();
  await deleteDemo(ctx.userId);
  const jar = await cookies();
  jar.delete(WS_COOKIE);
  jar.delete(BRAND_COOKIE);
  revalidatePath("/admin");
  back("Demo workspace deleted.");
}
