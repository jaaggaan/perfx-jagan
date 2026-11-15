import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { decryptToken } from "./crypto";

export const GRAPH_VERSION = process.env.META_GRAPH_VERSION ?? "v24.0";
const BASE = `https://graph.facebook.com/${GRAPH_VERSION}`;

/** Permissions PerfX asks a brand for. Only what is needed to build and run test campaigns. */
export const META_SCOPES = ["ads_management", "ads_read", "business_management", "pages_show_list", "pages_read_engagement", "pages_manage_ads"];

export class MetaError extends Error {
  constructor(message: string, readonly code?: number, readonly userMessage?: string) {
    super(message);
  }
}

/** One Graph API call. GET when `body` is absent; POST otherwise (form-encoded). */
export async function graph<T>(path: string, token: string, opts: { params?: Record<string, string | number | undefined>; body?: Record<string, unknown>; method?: "GET" | "POST" | "DELETE" } = {}): Promise<T> {
  const url = new URL(`${BASE}/${path.replace(/^\//, "")}`);
  for (const [k, v] of Object.entries(opts.params ?? {})) if (v !== undefined) url.searchParams.set(k, String(v));
  const method = opts.method ?? (opts.body ? "POST" : "GET");
  const init: RequestInit = { method, headers: token ? { authorization: `Bearer ${token}` } : {}, cache: "no-store" };
  if (opts.body) {
    const form = new URLSearchParams();
    for (const [k, v] of Object.entries(opts.body)) if (v !== undefined && v !== null) form.set(k, typeof v === "string" ? v : JSON.stringify(v));
    init.body = form;
  }
  const res = await fetch(url, init);
  const json = (await res.json().catch(() => ({}))) as { error?: { message?: string; code?: number; error_user_msg?: string } } & T;
  if (!res.ok || json.error) {
    const e = json.error ?? {};
    throw new MetaError(e.message ?? `Meta returned ${res.status}`, e.code, e.error_user_msg);
  }
  return json;
}

export function appCreds() {
  const id = process.env.META_APP_ID?.trim();
  const secret = process.env.META_APP_SECRET?.trim();
  if (!id || !secret) throw new MetaError("META_APP_ID / META_APP_SECRET not set", undefined, "Meta isn't set up for PerfX yet.");
  return { id, secret };
}

export function metaConfigured() {
  return Boolean(process.env.META_APP_ID && process.env.META_APP_SECRET && process.env.META_TOKEN_KEY);
}

/** The brand's stored connection with its token decrypted. Server-only. */
export async function brandConnection(brandId: string) {
  const { data } = await createAdminClient().from("meta_connections").select("*").eq("brand_id", brandId).maybeSingle();
  if (!data) return null;
  return { ...data, token: decryptToken(data.token_ciphertext) } as {
    brand_id: string;
    meta_user_name: string | null;
    token: string;
    token_expires_at: string | null;
    ad_account_id: string | null;
    ad_account_name: string | null;
    page_id: string | null;
    page_name: string | null;
  };
}

/** Meta's targeting interests for our interest categories (best match per category). */
export async function findInterests(token: string, names: string[]) {
  const out: { id: string; name: string }[] = [];
  for (const q of names.slice(0, 10)) {
    try {
      const r = await graph<{ data: { id: string; name: string; audience_size_lower_bound?: number }[] }>("search", token, { params: { type: "adinterest", q, limit: 1 } });
      if (r.data?.[0]) out.push({ id: r.data[0].id, name: r.data[0].name });
    } catch {
      /* skip a category Meta doesn't know */
    }
  }
  return out;
}
