import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { IS_SANDBOX, SANDBOX_AUTO } from "@/lib/sandbox";

const PUBLIC_PATHS = ["/login", "/signup", "/auth", "/api/v1", "/api/cron", "/share/"]; // score API and cron use their own key auth; /share/<token> is a read-only link
const PUBLIC_PAGES = new Set(["/", "/about", "/pricing", "/contact", "/privacy", "/early-access"]); // the public website (exact paths)

/** Sandbox: website, sign-in and app parts outside simulations/back-test all go to /home. */
const SANDBOX_HIDDEN = ["/login", "/signup", "/welcome", "/discovery", "/deploy", "/ledger", "/settings"];

export async function proxy(request: NextRequest) {
  // Old address forwards to perfx.digimuse.in (pages only; /api stays so cron and webhooks keep working)
  if (request.headers.get("host") === "perfx-app.vercel.app" && !request.nextUrl.pathname.startsWith("/api/")) {
    return NextResponse.redirect(`https://perfx.digimuse.in${request.nextUrl.pathname}${request.nextUrl.search}`, 308);
  }
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    },
  );

  // Refreshes the session cookie when needed. Real access checks happen in pages and RLS.
  // getClaims checks the token locally where it can, instead of a round trip to Supabase Auth on every request
  // (getUser added 50 ms to 1.5 s to each page and to every poll of a live run; 17 Dec 2026).
  const { data: claims } = await supabase.auth.getClaims();
  const user = claims?.claims?.sub ? { id: claims.claims.sub } : null;

  const path = request.nextUrl.pathname;
  // Sandbox deployment: no website, no login page. Signed out: sign in as the sandbox account; website pages: go to the app.
  if (IS_SANDBOX) {
    if (path.startsWith("/api/sandbox")) return response;
    if (SANDBOX_AUTO && !user && !path.startsWith("/api/")) {
      const url = request.nextUrl.clone();
      url.pathname = "/api/sandbox/enter";
      url.search = "";
      url.searchParams.set("next", PUBLIC_PAGES.has(path) || path === "/login" || path === "/signup" ? "/home" : path + request.nextUrl.search);
      return NextResponse.redirect(url);
    }
    const hidden = SANDBOX_AUTO ? SANDBOX_HIDDEN : SANDBOX_HIDDEN.filter((p) => p !== "/login" && p !== "/welcome");
    if (PUBLIC_PAGES.has(path) || hidden.some((p) => path === p || path.startsWith(p + "/"))) {
      const url = request.nextUrl.clone();
      url.pathname = user || SANDBOX_AUTO ? "/home" : "/login";
      url.search = "";
      return NextResponse.redirect(url);
    }
  }
  const isPublic = PUBLIC_PAGES.has(path) || PUBLIC_PATHS.some((p) => path.startsWith(p));
  if (!user && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    url.searchParams.set("next", path + request.nextUrl.search); // come back to the same tab after sign-in
    return NextResponse.redirect(url);
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|mp4|webm)$).*)"],
};
