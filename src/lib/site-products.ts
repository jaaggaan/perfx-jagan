import "server-only";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { callClaudeStructured } from "@/lib/engine/claude";
import { MODELS } from "@/lib/config";
import type Anthropic from "@anthropic-ai/sdk";

/**
 * Reads a brand's own website to learn what it sells: products, prices, category and a one-line "about".
 * Order: Shopify's public /products.json → schema.org Product data (JSON-LD) on the home and shop pages →
 * Claude reads the page text. Claude only keeps prices that appear on the site; it never guesses them.
 */

export type SiteProduct = { name: string; price: number | null };
export type SiteResult = {
  products: SiteProduct[];
  category: string | null;
  about: string | null;
  priceRange: { min: number; max: number; median: number } | null;
  source: "shopify" | "structured" | "page" ;
  url: string;
  costInr: number;
};

const MAX_BYTES = 3_000_000;
const TIMEOUT_MS = 12_000;
const MAX_PRODUCTS = 30;
const UA = "Mozilla/5.0 (compatible; PerfXBot/1.0; +https://perfx.digimuse.in)";

export function normaliseUrl(raw: string): URL {
  const s = raw.trim();
  if (!s) throw new Error("Add the brand's website first.");
  let u: URL;
  try {
    u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
  } catch {
    throw new Error("That website address doesn't look right.");
  }
  if (!["http:", "https:"].includes(u.protocol)) throw new Error("Only http(s) websites can be read.");
  return u;
}

function privateIp(ip: string) {
  if (isIP(ip) === 6) {
    const x = ip.toLowerCase();
    return x === "::1" || x.startsWith("fc") || x.startsWith("fd") || x.startsWith("fe80") || x.startsWith("::ffff:127.") || x.startsWith("::ffff:10.") || x.startsWith("::ffff:192.168.");
  }
  const [a, b] = ip.split(".").map(Number);
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
}

/** Blocks localhost / private-network targets so a website field can't be used to probe internal services. */
async function assertPublic(u: URL) {
  const host = u.hostname;
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) throw new Error("That website isn't public.");
  const addrs = isIP(host) ? [{ address: host }] : await lookup(host, { all: true }).catch(() => []);
  if (!addrs.length) throw new Error(`Couldn't find ${host}. Check the website address.`);
  if (addrs.some((a) => privateIp(a.address))) throw new Error("That website isn't public.");
}

async function get(u: URL, accept = "text/html"): Promise<{ ok: boolean; text: string; finalUrl: URL; type: string }> {
  await assertPublic(u);
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    let url = u;
    let res: Response | null = null;
    for (let hop = 0; hop < 4; hop++) {
      res = await fetch(url, { headers: { "user-agent": UA, accept }, redirect: "manual", signal: ctrl.signal, cache: "no-store" });
      const loc = res.headers.get("location");
      if (res.status >= 300 && res.status < 400 && loc) {
        url = new URL(loc, url);
        await assertPublic(url);
        continue;
      }
      break;
    }
    if (!res) return { ok: false, text: "", finalUrl: url, type: "" };
    const reader = res.body?.getReader();
    let size = 0;
    const chunks: Uint8Array[] = [];
    while (reader) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > MAX_BYTES) { await reader.cancel(); break; }
      chunks.push(value);
    }
    const text = new TextDecoder().decode(Buffer.concat(chunks));
    return { ok: res.ok, text, finalUrl: url, type: res.headers.get("content-type") ?? "" };
  } catch {
    return { ok: false, text: "", finalUrl: u, type: "" };
  } finally {
    clearTimeout(t);
  }
}

const toNum = (v: unknown) => {
  const n = Number(String(v ?? "").replace(/[^\d.]/g, ""));
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
};

async function shopifyProducts(origin: string) {
  const r = await get(new URL("/products.json?limit=250", origin), "application/json");
  if (!r.ok || !r.type.includes("json")) return null;
  try {
    const j = JSON.parse(r.text) as { products?: { title: string; product_type?: string; variants?: { price?: string; available?: boolean }[] }[] };
    if (!Array.isArray(j.products) || !j.products.length) return null;
    return j.products.map((p) => {
      const prices = (p.variants ?? []).map((v) => toNum(v.price)).filter((x): x is number => x !== null);
      return { name: p.title.trim(), price: prices.length ? Math.min(...prices) : null, type: p.product_type ?? "" };
    });
  } catch {
    return null;
  }
}

function jsonLdProducts(html: string) {
  const out: { name: string; price: number | null }[] = [];
  const walk = (n: unknown) => {
    if (!n || typeof n !== "object") return;
    if (Array.isArray(n)) return n.forEach(walk);
    const o = n as Record<string, unknown>;
    const type = ([] as unknown[]).concat(o["@type"] ?? []).map(String);
    if (type.includes("Product") && typeof o.name === "string") {
      const offers = ([] as unknown[]).concat(o.offers ?? []) as Record<string, unknown>[];
      const prices = offers.flatMap((f) => [f.price, f.lowPrice]).map(toNum).filter((x): x is number => x !== null);
      out.push({ name: o.name.trim(), price: prices.length ? Math.min(...prices) : null });
    }
    Object.values(o).forEach(walk);
  };
  for (const m of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try { walk(JSON.parse(m[1])); } catch { /* bad JSON-LD on the site: skip */ }
  }
  return out;
}

function pageText(html: string) {
  const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.trim() ?? "";
  const meta = html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)/i)?.[1] ?? "";
  const body = html
    .replace(/<(script|style|noscript|svg)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&#8377;|&#x20b9;/gi, "₹")
    .replace(/\s+/g, " ")
    .trim();
  return `Title: ${title}\nDescription: ${meta}\n\n${body}`.slice(0, 14_000);
}

function dedupe(list: { name: string; price: number | null }[]) {
  const seen = new Map<string, SiteProduct>();
  for (const p of list) {
    const k = p.name.toLowerCase().replace(/\s+/g, " ").trim();
    if (!k || k.length > 120) continue;
    if (!seen.has(k)) seen.set(k, { name: p.name.replace(/\s+/g, " ").trim(), price: p.price });
  }
  return [...seen.values()];
}

export function priceRange(products: SiteProduct[]) {
  const ps = products.map((p) => p.price).filter((x): x is number => typeof x === "number" && x > 0).sort((a, b) => a - b);
  if (!ps.length) return null;
  return { min: ps[0], max: ps[ps.length - 1], median: ps[Math.floor(ps.length / 2)] };
}

/** One line for the simulation prompt, e.g. "Sells: Vitamin C serum (₹599), … Prices ₹299–₹1,499 (most around ₹599)." */
export function productsNote(products: SiteProduct[] | null | undefined) {
  if (!products?.length) return undefined;
  const top = products.slice(0, 6).map((p) => (p.price ? `${p.name} (₹${p.price.toLocaleString("en-IN")})` : p.name)).join(", ");
  const r = priceRange(products);
  const range = r ? ` Prices ₹${r.min.toLocaleString("en-IN")}–₹${r.max.toLocaleString("en-IN")} (most around ₹${r.median.toLocaleString("en-IN")}).` : "";
  return `The brand sells: ${top}${products.length > 6 ? ", and more" : ""}.${range}`;
}

const SCHEMA: Anthropic.Tool.InputSchema = {
  type: "object",
  properties: {
    about: { type: "string", description: "One plain sentence: what the brand sells and to whom. Max 25 words." },
    category: { type: "string", description: "Short category, e.g. Skincare, Snacks, Apparel, B2B marketing services." },
    products: {
      type: "array",
      description: "Up to 30 real products or services from the site, best-sellers / main ones first.",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          price: { type: ["number", "null"], description: "Price in INR exactly as shown on the site; null if no price is shown. Never guess." },
        },
        required: ["name", "price"],
      },
    },
  },
  required: ["about", "category", "products"],
};

export async function fetchBrandSite(raw: string): Promise<SiteResult> {
  const start = normaliseUrl(raw);
  const home = await get(start);
  if (!home.ok || !home.text) throw new Error(`Couldn't open ${start.hostname}. The site may be down or blocking automated visits. Add products by hand instead.`);
  const origin = home.finalUrl.origin;

  let source: SiteResult["source"] = "page";
  let candidates: { name: string; price: number | null }[] = [];
  const shop = await shopifyProducts(origin);
  if (shop?.length) {
    source = "shopify";
    candidates = shop;
  } else {
    candidates = jsonLdProducts(home.text);
    if (candidates.length < 3) {
      for (const path of ["/collections/all", "/shop", "/products"]) {
        const r = await get(new URL(path, origin));
        if (r.ok) candidates.push(...jsonLdProducts(r.text));
        if (candidates.length >= 3) break;
      }
    }
    if (candidates.length) source = "structured";
  }
  candidates = dedupe(candidates);

  const list = candidates.slice(0, 120).map((p) => `- ${p.name}${p.price ? ` | ₹${p.price}` : ""}`).join("\n");
  const { data, costInr } = await callClaudeStructured<{ about: string; category: string; products: SiteProduct[] }>({
    model: MODELS.tagging,
    system:
      "You read an Indian brand's own website and describe what it sells, for an ad-testing tool. Use only what is on the page or in the product list. " +
      "Prices are in INR; copy them exactly, never estimate. Skip gift cards, bundles of everything, test products, shipping or service fees. " +
      "If the site sells services (B2B, agencies, SaaS), list the services as products; price null unless shown.",
    content: `Website: ${origin}\n\n${list ? `Products found on the site (${candidates.length}):\n${list}\n\n` : ""}Home page text:\n${pageText(home.text)}`,
    schema: SCHEMA,
    maxTokens: 2500,
  });

  // Prices come from the site's own data when we have it; Claude's copy is only used for page-text products.
  const known = new Map(candidates.map((c) => [c.name.toLowerCase(), c.price]));
  const products = dedupe(
    (data.products ?? []).map((p) => ({ name: String(p.name ?? ""), price: known.get(String(p.name ?? "").toLowerCase()) ?? toNum(p.price) })),
  ).slice(0, MAX_PRODUCTS);
  const final = products.length ? products : candidates.slice(0, MAX_PRODUCTS);
  if (!final.length) throw new Error(`Read ${start.hostname} but found no products or prices. Add them by hand below.`);

  return {
    products: final,
    category: data.category?.trim() || null,
    about: data.about?.trim() || null,
    priceRange: priceRange(final),
    source,
    url: origin,
    costInr,
  };
}
