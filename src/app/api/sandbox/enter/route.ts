import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { SANDBOX_AUTO as IS_SANDBOX, SANDBOX_EMAIL, SANDBOX_WS } from "@/lib/sandbox";
import { WS_COOKIE } from "@/lib/context";

/** Sandbox only: signs this browser in as the sandbox account (no login page), pins the workspace, goes on. */
export async function GET(req: NextRequest) {
  if (!IS_SANDBOX) return new NextResponse("Not found", { status: 404 });
  const raw = req.nextUrl.searchParams.get("next") ?? "/home";
  const next = raw.startsWith("/") && !raw.startsWith("//") && !raw.startsWith("/api/sandbox") ? raw : "/home";

  const { data, error } = await createAdminClient().auth.admin.generateLink({ type: "magiclink", email: SANDBOX_EMAIL });
  const tokenHash = data?.properties?.hashed_token;
  if (error || !tokenHash) return new NextResponse("Sandbox sign-in failed", { status: 500 });

  const res = NextResponse.redirect(new URL(next, req.nextUrl.origin));
  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (list) => list.forEach(({ name, value, options }) => res.cookies.set(name, value, options)),
    },
  });
  const { error: vErr } = await supabase.auth.verifyOtp({ type: "magiclink", token_hash: tokenHash });
  if (vErr) return new NextResponse("Sandbox sign-in failed", { status: 500 });

  res.cookies.set(WS_COOKIE, SANDBOX_WS, { path: "/", httpOnly: true, sameSite: "lax", secure: true, maxAge: 60 * 60 * 24 * 365 });
  return res;
}
