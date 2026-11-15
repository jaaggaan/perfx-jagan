import { getTheme } from "@/lib/theme";
import { LoginForm } from "./login-form";

export default async function LoginPage() {
  return <LoginForm theme={await getTheme()} />;
}
