/**
 * Sandbox mode (30 Dec 2026): a separate deployment that opens straight into one workspace, signed in as one
 * account, showing only the simulation and back-test parts. Off unless both env vars are set on that deployment.
 * The sandbox URL itself is the gate (Vercel deployment protection + share link), so keep it private.
 */
export const SANDBOX_WS = process.env.PERFX_SANDBOX_WS?.trim() || "";
export const SANDBOX_EMAIL = process.env.PERFX_SANDBOX_EMAIL?.trim() || "";
export const IS_SANDBOX = Boolean(SANDBOX_WS && SANDBOX_EMAIL);
/** Admin-console tabs a sandbox may open. */
export const SANDBOX_ADMIN_TABS = new Set(["backtest"]);
