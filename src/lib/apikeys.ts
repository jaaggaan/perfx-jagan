import "server-only";
import { createHash, randomBytes } from "crypto";
import { createAdminClient } from "@/lib/supabase/admin";

export function newApiKey() {
  const key = `pfx_${randomBytes(24).toString("base64url")}`;
  return { key, hash: hashKey(key), prefix: key.slice(0, 10) };
}

export function hashKey(key: string) {
  return createHash("sha256").update(key).digest("hex");
}

/** Returns the workspace id for a valid, unrevoked key from an Authorization: Bearer header. */
export async function workspaceFromRequest(req: Request) {
  const auth = req.headers.get("authorization") ?? "";
  const key = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!key.startsWith("pfx_")) return null;
  const db = createAdminClient();
  const { data } = await db.from("score_api_keys").select("workspace_id").eq("key_hash", hashKey(key)).is("revoked_at", null).maybeSingle();
  return data?.workspace_id ?? null;
}
