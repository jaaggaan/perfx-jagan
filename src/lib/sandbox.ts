/**
 * Sandbox mode (30 Dec 2026): a separate deployment that opens straight into one workspace, signed in as one
 * account, showing only the simulation and back-test parts. Off unless both env vars are set on that deployment.
 * The sandbox URL itself is the gate (Vercel deployment protection + share link), so keep it private.
 */
export const SANDBOX_WS = process.env.PERFX_SANDBOX_WS?.trim() || "";
export const SANDBOX_EMAIL = process.env.PERFX_SANDBOX_EMAIL?.trim() || "";
/** Login sandbox: same trimmed app, but people sign in with their own account (PERFX_SANDBOX_LOGIN=1). */
export const SANDBOX_LOGIN = process.env.PERFX_SANDBOX_LOGIN === "1";
/** Auto sandbox: opens signed in as PERFX_SANDBOX_EMAIL, pinned to PERFX_SANDBOX_WS. */
export const SANDBOX_AUTO = !SANDBOX_LOGIN && Boolean(SANDBOX_WS && SANDBOX_EMAIL);
export const IS_SANDBOX = SANDBOX_AUTO || SANDBOX_LOGIN;
/** Admin-console tabs a sandbox may open. */
export const SANDBOX_ADMIN_TABS = new Set(["backtest"]);
