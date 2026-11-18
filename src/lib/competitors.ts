/**
 * Competitor benchmarking (18 Nov 2026). Shared by the Brand page, upload, the new-test wizard and the engine.
 * Meta's Ad Library API does not return Indian commercial ads, so we link to the Ad Library website instead.
 */
export type Familiarity = "well_known" | "somewhat" | "new";
export type Competitor = { id: string; name: string; familiarity: Familiarity; instagram?: string | null; website?: string | null };

export const FAMILIARITY: Record<Familiarity, { label: string; prompt: string }> = {
  well_known: { label: "Well-known", prompt: "well-known brand most people in this audience have heard of" },
  somewhat: { label: "Somewhat known", prompt: "somewhat known brand; some people have heard of it" },
  new: { label: "New / little-known", prompt: "new / little-known brand" },
};

export function familiarityPrompt(f: unknown) {
  return FAMILIARITY[(f as Familiarity) in FAMILIARITY ? (f as Familiarity) : "somewhat"].prompt;
}

/** Opens Meta's Ad Library website: active ads in India matching the competitor's name. */
export function adLibraryUrl(name: string) {
  const q = encodeURIComponent(name.trim());
  return `https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=IN&q=${q}&search_type=keyword_unordered&media_type=all`;
}

/** Only keep links to Meta's Ad Library (or an http(s) page) as a creative's source. */
export function cleanSourceUrl(v: unknown) {
  const s = String(v ?? "").trim();
  if (!s) return null;
  try {
    const u = new URL(s);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString().slice(0, 500) : null;
  } catch {
    return null;
  }
}
