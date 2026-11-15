import { getContext } from "@/lib/context";
import { createAdminClient } from "@/lib/supabase/admin";
import { VERSIONS } from "@/lib/config";
import { BASE_KEYS, PERSONA_FIELDS } from "@/lib/personas/schema";

/** Admin only: the active persona set as CSV (base fields + question-set answers), for the master sheet. */
export async function GET() {
  const ctx = await getContext();
  if (!ctx.isAdmin) return new Response("Admins only", { status: 403 });
  const db = createAdminClient();
  const rows: Record<string, unknown>[] = [];
  for (let from = 0; ; from += 1000) {
    const { data } = await db.from("personas").select("*").eq("set_version", VERSIONS.personaSet).order("code").range(from, from + 999);
    rows.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  const header = ["code", ...BASE_KEYS, "income_month_inr", "meta_interests", ...PERSONA_FIELDS.map((f) => f.key), "source"];
  const esc = (v: unknown) => {
    const s = v === null || v === undefined ? "" : Array.isArray(v) ? v.join("; ") : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [header.join(",")];
  for (const r of rows) {
    const prof = (r.profile ?? {}) as Record<string, unknown>;
    lines.push(
      [
        r.code,
        ...BASE_KEYS.map((k) => r[k]),
        r.income_month_inr,
        r.meta_interests,
        ...PERSONA_FIELDS.map((f) => prof[f.key]),
        r.generated_for ? "generated" : "hand-written",
      ]
        .map(esc)
        .join(","),
    );
  }
  return new Response(lines.join("\n"), {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="perfx-personas-${VERSIONS.personaSet}.csv"` },
  });
}
