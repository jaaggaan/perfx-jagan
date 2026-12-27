import { NextResponse } from "next/server";
import { timingSafeEqual } from "crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { stepSimulation } from "@/lib/engine/run";
import { nightlyTopUpTick } from "@/lib/personas/topup";
import { syncPendingPersonas } from "@/lib/personas/sheet-sync";
import { normaliseOrigin, runOrigin } from "@/lib/config";

export const maxDuration = 60;
const BUDGET_MS = 45_000; // stop starting new steps after this, so the function ends in time

function authorised(req: Request) {
  const secret = process.env.CRON_SECRET?.trim(); // trim: a pasted secret can carry a stray newline
  if (!secret) return false;
  const got = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  return got.length === want.length && timingSafeEqual(got, want);
}

/**
 * Background runner: called every minute by Supabase pg_cron (see supabase/cron_setup.sql).
 * Advances every running simulation, so runs continue with no page open.
 * Safe alongside an open run page: jobs are claimed with row locks, never run twice.
 */
export async function POST(req: Request) {
  if (!authorised(req)) return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
  const started = Date.now();
  const db = createAdminClient();
  let steps = 0;
  let skipped = 0;

  while (Date.now() - started < BUDGET_MS) {
    const { data: active } = await db
      .from("simulations")
      .select("id, context")
      .in("status", ["preparing", "running", "diagnosing"])
      .order("created_at")
      .limit(50);
    const mine = runOrigin();
    const all = active ?? [];
    const running = all
      .filter((s) => normaliseOrigin((s.context as { origin?: string } | null)?.origin) === mine)
      .slice(0, 10);
    skipped = all.length - running.length;
    if (!running.length) break;
    await Promise.all(running.map((s) => stepSimulation(s.id).catch(() => null)));
    steps += running.length;
    await new Promise((r) => setTimeout(r, 1000)); // avoid a tight loop while notes are being written elsewhere
  }
  // Quiet minute at night: build ahead for thin segments brands asked for
  const topup = steps === 0 ? await nightlyTopUpTick().catch(() => null) : null;
  // Copy any newly built people to the master Google Sheet (same columns as the hand-filled ones)
  const sheet = await syncPendingPersonas().catch((e) => ({ error: e instanceof Error ? e.message : "failed" }));
  return NextResponse.json({ ok: true, origin: runOrigin(), steps, skipped, topup, sheet, ms: Date.now() - started });
}

export const GET = POST;
