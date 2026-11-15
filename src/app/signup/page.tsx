import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getTheme } from "@/lib/theme";
import { AuthShell } from "@/components/site/auth-shell";
import { RequestAccess } from "@/components/site/request-access";

export const metadata: Metadata = { title: "Request access · PerfX" };

export default async function SignupPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) redirect("/home");
  return (
    <AuthShell theme={await getTheme()}>
      <RequestAccess />
    </AuthShell>
  );
}
