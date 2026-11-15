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
    console.error("enrich failed", e); // details stay in server logs
    return NextResponse.json({ error: "Something went wrong. It has been logged; try again." }, { status: 500 });
  }
}
