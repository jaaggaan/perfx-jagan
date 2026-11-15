import { NextResponse } from "next/server";
import { getContext } from "@/lib/context";
import { can } from "@/lib/permissions";
import { createAdminClient } from "@/lib/supabase/admin";
import { appCreds, graph } from "@/lib/meta/graph";
import { encryptToken, verifyState } from "@/lib/meta/crypto";

/** Meta sends the brand back here after login. Swaps the code for a long-lived token and stores it encrypted. */
export async function GET(req: Request) {
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? new URL(req.url).origin;
  const back = (q: string) => NextResponse.redirect(`${site}/brand?tab=data&meta=${q}`);
  const u = new URL(req.url);
  if (u.searchParams.get("error")) return back("cancelled");
  const code = u.searchParams.get("code");
  const state = verifyState<{ b: string; u: string }>(u.searchParams.get("state") ?? "");
  if (!code || !state) return back("expired");

  const ctx = await getContext();
  if (ctx.userId !== state.u || !ctx.brands.some((b) => b.id === state.b) || !can(ctx, "deploy")) return back("no_access");

  try {
    const { id, secret } = appCreds();
    const short = await graph<{ access_token: string }>("oauth/access_token", "", {
      params: { client_id: id, client_secret: secret, redirect_uri: `${site}/api/meta/callback`, code },
    });
    const long = await graph<{ access_token: string; expires_in?: number }>("oauth/access_token", "", {
      params: { grant_type: "fb_exchange_token", client_id: id, client_secret: secret, fb_exchange_token: short.access_token },
    });
    const me = await graph<{ id: string; name?: string }>("me", long.access_token, { params: { fields: "id,name" } });

    const { error } = await createAdminClient()
      .from("meta_connections")
      .upsert(
        {
          brand_id: state.b,
          meta_user_id: me.id,
          meta_user_name: me.name ?? null,
          token_ciphertext: encryptToken(long.access_token),
          token_expires_at: long.expires_in ? new Date(Date.now() + long.expires_in * 1000).toISOString() : null,
          connected_by: ctx.userId,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "brand_id" },
      );
    if (error) throw error;
    return back("connected");
  } catch (e) {
    console.error("meta callback failed", e instanceof Error ? e.message : e); // never log the token
    return back("failed");
  }
}
