import "server-only";
import { createClient } from "@/lib/supabase/server";

/** Signed URLs (1 hour) for creative files the current user can access. */
export async function signedUrls(paths: (string | null | undefined)[]) {
  const clean = [...new Set(paths.filter((p): p is string => Boolean(p)))];
  if (!clean.length) return new Map<string, string>();
  const supabase = await createClient();
  const { data } = await supabase.storage.from("creatives").createSignedUrls(clean, 3600);
  const map = new Map<string, string>();
  for (const d of data ?? []) if (d.path && d.signedUrl) map.set(d.path, d.signedUrl);
  return map;
}

/** Same, with the service role — only for the public share page after the share token was checked. */
export async function signedUrlsAdmin(paths: (string | null | undefined)[]) {
  const clean = [...new Set(paths.filter((p): p is string => Boolean(p)))];
  if (!clean.length) return new Map<string, string>();
  const { createAdminClient } = await import("@/lib/supabase/admin");
  const { data } = await createAdminClient().storage.from("creatives").createSignedUrls(clean, 3600);
  const map = new Map<string, string>();
  for (const d of data ?? []) if (d.path && d.signedUrl) map.set(d.path, d.signedUrl);
  return map;
}
