import "server-only";
import { createSign } from "crypto";

/**
 * Minimal Google Sheets client using a service account (no extra packages).
 * Env: GOOGLE_SERVICE_ACCOUNT_JSON = the key file's JSON (raw or base64). Share the sheet with the account's email as Editor.
 */
type Key = { client_email: string; private_key: string };

function key(): Key | null {
  const raw = process.env.GOOGLE_SERVICE_ACCOUNT_JSON?.trim();
  if (!raw) return null;
  try {
    return JSON.parse(raw.startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8")) as Key;
  } catch {
    return null;
  }
}

export function sheetsConfigured() {
  return key() !== null;
}

let cached: { token: string; exp: number } | null = null;

async function token() {
  if (cached && cached.exp > Date.now() + 60_000) return cached.token;
  const k = key();
  if (!k) throw new Error("Google service account not set");
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  const body = `${b64({ alg: "RS256", typ: "JWT" })}.${b64({ iss: k.client_email, scope: "https://www.googleapis.com/auth/spreadsheets", aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 })}`;
  const sig = createSign("RSA-SHA256").update(body).sign(k.private_key).toString("base64url");
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${body}.${sig}` }),
  });
  if (!res.ok) throw new Error(`Google token error ${res.status}`);
  const j = (await res.json()) as { access_token: string; expires_in: number };
  cached = { token: j.access_token, exp: Date.now() + j.expires_in * 1000 };
  return j.access_token;
}

async function api(path: string, init: RequestInit = {}) {
  const res = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${path}`, {
    ...init,
    headers: { authorization: `Bearer ${await token()}`, "content-type": "application/json", ...(init.headers ?? {}) },
  });
  if (!res.ok) throw new Error(`Sheets API ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res.json();
}

const rng = (tab: string, a1: string) => encodeURIComponent(`'${tab}'!${a1}`);

export async function getRow1(sheetId: string, tab: string): Promise<string[]> {
  const j = (await api(`${sheetId}/values/${rng(tab, "1:1")}`)) as { values?: string[][] };
  return j.values?.[0] ?? [];
}

export async function setRow1(sheetId: string, tab: string, header: string[]) {
  await api(`${sheetId}/values/${rng(tab, "A1")}?valueInputOption=RAW`, { method: "PUT", body: JSON.stringify({ values: [header] }) });
}

/** Appends rows as plain text (RAW: "₹45K" or "25-34" never turn into numbers or dates). */
export async function appendRows(sheetId: string, tab: string, rows: string[][]) {
  if (!rows.length) return;
  await api(`${sheetId}/values/${rng(tab, "A1")}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`, { method: "POST", body: JSON.stringify({ values: rows }) });
}

/** Creates the tab if the spreadsheet doesn't have it yet. */
export async function ensureTab(sheetId: string, tab: string) {
  const meta = (await api(`${sheetId}?fields=sheets.properties.title`)) as { sheets?: { properties: { title: string } }[] };
  if ((meta.sheets ?? []).some((x) => x.properties.title === tab)) return false;
  await api(`${sheetId}:batchUpdate`, { method: "POST", body: JSON.stringify({ requests: [{ addSheet: { properties: { title: tab, gridProperties: { frozenRowCount: 1, frozenColumnCount: 2 } } } }] }) });
  return true;
}
