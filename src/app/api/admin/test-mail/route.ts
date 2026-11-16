import { NextResponse } from "next/server";
import { getContext } from "@/lib/context";
import { TEAM_INBOX, sendMail } from "@/lib/mail";

/** Admin only: sends one test email to the team inbox and shows why it failed, if it did. Never shows the key. */
export async function GET() {
  const ctx = await getContext();
  if (!ctx.isAdmin) return NextResponse.json({ error: "Admins only" }, { status: 403 });
  const key = process.env.RESEND_API_KEY ?? "";
  const r = await sendMail(TEAM_INBOX, "PerfX test email", "<p>Test from PerfX. Team emails work.</p>", "Test from PerfX. Team emails work.");
  return NextResponse.json({ to: TEAM_INBOX, keySet: key.length > 0, keyLooksRight: key.trim().startsWith("re_"), keyHasSpaces: key !== key.trim(), ...r });
}
