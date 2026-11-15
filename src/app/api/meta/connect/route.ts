import { NextResponse } from "next/server";
import { getContext } from "@/lib/context";
import { can } from "@/lib/permissions";
import { appCreds, GRAPH_VERSION, META_SCOPES, metaConfigured } from "@/lib/meta/graph";
import { signState } from "@/lib/meta/crypto";

/** Starts "Log in with Meta" for the selected brand. */
export async function GET(req: Request) {
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? new URL(req.url).origin;
  if (!metaConfigured()) return NextResponse.redirect(`${site}/brand?tab=data&meta=not_configured`);
  const ctx = await getContext();
  if (!ctx.brand || !can(ctx, "deploy")) return NextResponse.redirect(`${site}/brand?tab=data&meta=no_access`);

  const state = signState({ b: ctx.brand.id, u: ctx.userId, ts: Date.now() });
  const url = new URL(`https://www.facebook.com/${GRAPH_VERSION}/dialog/oauth`);
  url.searchParams.set("client_id", appCreds().id);
  url.searchParams.set("redirect_uri", `${site}/api/meta/callback`);
  url.searchParams.set("state", state);
  // Business apps use a "Facebook Login for Business" configuration; classic apps use a scope list
  const configId = process.env.META_LOGIN_CONFIG_ID?.trim();
  if (configId) url.searchParams.set("config_id", configId);
  else url.searchParams.set("scope", META_SCOPES.join(","));
  url.searchParams.set("response_type", "code");
  return NextResponse.redirect(url);
}
