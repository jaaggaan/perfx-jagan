import "server-only";
import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * Encrypts Meta access tokens before they are stored (AES-256-GCM).
 * Key: META_TOKEN_KEY, 32 random bytes as 64 hex characters, kept only in Vercel.
 */
function key() {
  const hex = (process.env.META_TOKEN_KEY ?? "").trim();
  if (!/^[0-9a-f]{64}$/i.test(hex)) throw new Error("META_TOKEN_KEY is missing or not 64 hex characters");
  return Buffer.from(hex, "hex");
}

export function encryptToken(plain: string) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const enc = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return ["v1", iv.toString("base64url"), c.getAuthTag().toString("base64url"), enc.toString("base64url")].join(".");
}

export function decryptToken(stored: string) {
  const [v, iv, tag, enc] = stored.split(".");
  if (v !== "v1" || !iv || !tag || !enc) throw new Error("Unreadable token");
  const d = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64url"));
  d.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([d.update(Buffer.from(enc, "base64url")), d.final()]).toString("utf8");
}

/** Signed, short-lived OAuth state so the Meta callback can trust which brand and user started it. */
export function signState(payload: Record<string, string | number>) {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = createHmac("sha256", key()).update(body).digest("base64url");
  return `${body}.${sig}`;
}

export function verifyState<T>(state: string, maxAgeMs = 10 * 60 * 1000): T | null {
  const [body, sig] = state.split(".");
  if (!body || !sig) return null;
  const want = createHmac("sha256", key()).update(body).digest();
  const got = Buffer.from(sig, "base64url");
  if (got.length !== want.length || !timingSafeEqual(got, want)) return null;
  const data = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as T & { ts: number };
  if (!data.ts || Date.now() - data.ts > maxAgeMs) return null;
  return data;
}
