import { PassThrough, Readable } from "node:stream";
import { getContext } from "@/lib/context";
import { createAdminClient } from "@/lib/supabase/admin";
import { VERSIONS } from "@/lib/config";
import { writeSectorWorkbook, type SheetPerson } from "@/lib/personas/sector-sheet";

export const maxDuration = 60;

const COLS = "code, name, age, gender, city, tier, income, income_month_inr, summary, meta_interests, shopping, profile, industry_profile, industry_pool, origin, generated_for, created_by_simulation, segment_key, enriched_at";

type Row = {
  code: string;
  name: string;
  age: number | null;
  gender: string | null;
  city: string | null;
  tier: string | null;
  income: string | null;
  income_month_inr: number | null;
  summary: string | null;
  meta_interests: string[] | null;
  shopping: string | null;
  profile: Record<string, unknown> | null;
  industry_profile: Record<string, unknown> | null;
  industry_pool: string | null;
  origin: string | null;
  generated_for: { target?: { sector?: string } } | null;
  created_by_simulation: string | null;
  segment_key: string | null;
  enriched_at: string | null;
};

function toPerson(r: Row): SheetPerson {
  return {
    code: r.code,
    name: r.name,
    age: r.age,
    gender: r.gender,
    city: r.city,
    tier: r.tier,
    income: r.income ?? (r.income_month_inr ? `₹${Math.round(r.income_month_inr / 1000)}K` : null),
    summary: r.summary,
    meta_interests: r.meta_interests ?? [],
    shopping: r.shopping,
    profile: r.profile ?? {},
    re: r.industry_pool ? (r.industry_profile ?? {}) : null,
    industry_pool: r.industry_pool,
    // Built people = built by the adaptive agent for a run. The whole pool is AI-built (origin = generated),
    // so origin alone would list everyone; the run id is what marks an adaptive build.
    built: r.created_by_simulation
      ? { segment: r.segment_key, sector: r.generated_for?.target?.sector ?? null, runId: r.created_by_simulation, date: r.enriched_at }
      : null,
  };
}

/** Admin only: the persona workbook split by sector (+ Real estate, General, Adaptive agents), built live as xlsx. */
export async function GET() {
  const ctx = await getContext();
  if (!ctx.isAdmin) return new Response("Admins only", { status: 403 });
  const db = createAdminClient();
  const people: SheetPerson[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db
      .from("personas")
      .select(COLS)
      .eq("set_version", VERSIONS.personaSet)
      .eq("persona_type", "b2c")
      .or("pool_status.is.null,pool_status.not.in.(rejected,archived)")
      .order("code")
      .range(from, from + 999);
    if (error) return new Response(`Could not read personas: ${error.message}`, { status: 500 });
    people.push(...((data ?? []) as unknown as Row[]).map(toPerson));
    if (!data || data.length < 1000) break;
  }

  const out = new PassThrough();
  writeSectorWorkbook(people, out, `the live personas table (set ${VERSIONS.personaSet}, consumers, not rejected or archived)`).catch((e) => out.destroy(e as Error));
  const day = new Date().toISOString().slice(0, 10);
  return new Response(Readable.toWeb(out) as ReadableStream, {
    headers: {
      "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "content-disposition": `attachment; filename="perfx-persona-sheet-by-sector-${day}.xlsx"`,
      "cache-control": "no-store",
    },
  });
}
