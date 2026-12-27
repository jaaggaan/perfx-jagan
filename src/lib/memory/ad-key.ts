import { createHash } from "crypto";

/**
 * Ad key (23 Dec 2026): the same ad = the same key. Built from the ad's text fields and its creative id.
 * An offer or price change makes a new key (new ad). A perceptual image hash (pHash), to catch re-uploads of the
 * same picture inside one workspace, is step 1b (needs the image decoded). Until then a re-upload is a new ad.
 */
export type AdKeyInput = {
  creativeId: string;
  headline?: string | null;
  primaryText?: string | null;
  offer?: string | null;
  language?: string | null;
  onScreenText?: string | null;
  priceOffer?: string | null;
};

const norm = (v: string | null | undefined) => String(v ?? "").normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();

export function adKey(a: AdKeyInput): string {
  const canonical = JSON.stringify({
    c: a.creativeId,
    h: norm(a.headline),
    p: norm(a.primaryText),
    o: norm(a.offer),
    l: norm(a.language),
    s: norm(a.onScreenText),
    pr: norm(a.priceOffer),
  });
  return createHash("sha256").update(canonical).digest("hex");
}
