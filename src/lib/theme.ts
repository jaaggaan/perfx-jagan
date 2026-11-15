import "server-only";
import { cookies } from "next/headers";
import type { Theme } from "@/components/theme-toggle";

/** The visitor's theme from their cookie. Light unless they chose dark. */
export async function getTheme(): Promise<Theme> {
  const v = (await cookies()).get("perfx_theme")?.value;
  return v === "dark" ? "dark" : "light";
}
