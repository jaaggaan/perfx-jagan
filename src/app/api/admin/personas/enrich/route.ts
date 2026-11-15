import { NextResponse } from "next/server";
import { getContext } from "@/lib/context";
import { enrichNext } from "@/lib/personas/enrich";

export const maxDuration = 60;

/** Admin only: fills the question-set profile for the next 10 personas. The admin page calls this until none remain. */
export async function POST() {
  const ctx = await getContext();
  if (!ctx.isAdmin) return NextResponse.json({ error: "Admins only" }, { status: 403 });
  try {
    return NextResponse.json(await enrichNext(10));
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
