import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import LoginDesign from "@/components/perfx/LoginDesign";
import { AuthForm } from "@/components/site/auth-form";

export const metadata: Metadata = { title: "Log in · PerfX" };

export default async function LoginPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) redirect("/home");
  // Visual shell from the PerfX design; sign-in (email code, Google) stays in AuthForm.
  return <LoginDesign form={<AuthForm mode="login" />} />;
}
