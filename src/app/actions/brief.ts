"use server";
import { redirect } from "next/navigation";
import { requireBrand } from "@/lib/context";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { newRequestEmail } from "@/lib/mail";

/** The brand asks the PerfX team to make the ads in a brief. Logged as a request and emailed to the team. */
export async function requestProduction(formData: FormData) {
  const ctx = await requireBrand();
  const supabase = await createClient();
  const simId = String(formData.get("simulation_id"));
  const kind = String(formData.get("kind")).slice(0, 20);
  const option = String(formData.get("option") ?? "").slice(0, 60);
  const note = String(formData.get("note") ?? "").trim().slice(0, 1000);
  // Access check as the signed-in user: only this brand's simulation is found
  const { data: sim } = await supabase.from("simulations").select("id, name").eq("id", simId).eq("brand_id", ctx.brand.id).maybeSingle();
  if (!sim) redirect("/simulations");
  const db = createAdminClient();
  const { data: user } = await db.auth.admin.getUserById(ctx.userId);
  const email = user?.user?.email ?? "unknown@perfx.digimuse.in";
  const link = `/simulations/${simId}/brief?kind=${kind}${option ? `&option=${option}` : ""}`;
  const message = `Make the ads in this brief for ${ctx.brand.name}.\nTest: ${sim.name}\nBrief: https://perfx.digimuse.in${link}${note ? `\nNote: ${note}` : ""}`;
  await db.from("contact_requests").insert({ name: ctx.brand.name, email, company: ctx.brand.name, topic: "production", message });
  // Mark the brief as "quote requested" so Studio shows it
  const { data: s } = await db.from("simulations").select("report_ai").eq("id", simId).single();
  const ai = (s?.report_ai ?? {}) as Record<string, unknown>;
  const requests = { ...((ai.requests as Record<string, string>) ?? {}), [`${kind}:${option || "all"}`]: new Date().toISOString() };
  await db.from("simulations").update({ report_ai: { ...ai, requests } }).eq("id", simId);
  const { data: admins } = await db.from("profiles").select("id").eq("is_admin", true);
  const ids = new Set((admins ?? []).map((a) => a.id));
  const { data: users } = await db.auth.admin.listUsers({ perPage: 1000 });
  const to = (users?.users ?? []).filter((u) => ids.has(u.id) && u.email).map((u) => u.email!);
  if (to.length) await newRequestEmail(to, { name: ctx.brand.name, email, company: ctx.brand.name, topic: "production", message });
  redirect(`${link}&requested=1`);
}
