import { getContext } from "@/lib/context";
import { createAdminClient } from "@/lib/supabase/admin";
import { VERSIONS } from "@/lib/config";
import { ADMIN_PERSONA_COLS, SHEET_HEADER, expandAdminRow, sheetRow } from "@/lib/personas/sheet-row";

/** Admin only: the active persona set as CSV (base fields + question-set answers), for the master sheet. */
export async function GET() {
  const ctx = await getContext();
  if (!ctx.isAdmin) return new Response("Admins only", { status: 403 });
  const db = createAdminClient();
  const rows: Record<string, unknown>[] = [];
  for (let from = 0; ; from += 1000) {
    const { data } = await db.from("personas").select(ADMIN_PERSONA_COLS).eq("set_version", VERSIONS.personaSet).order("code").range(from, from + 999);
    rows.push(...((data ?? []) as Record<string, unknown>[]).map(expandAdminRow));
    if (!data || data.length < 1000) break;
  }
  const esc = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  const lines = [SHEET_HEADER.map(esc).join(","), ...rows.map((r) => sheetRow(r).map(esc).join(","))];
  return new Response(lines.join("\n"), {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="perfx-personas-${VERSIONS.personaSet}.csv"` },
  });
}
