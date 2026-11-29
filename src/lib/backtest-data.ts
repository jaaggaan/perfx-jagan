import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { mergeRows, type AdActual } from "@/lib/backtest";

type Row = Parameters<typeof mergeRows>[0][number] & { creative_id: string | null };

/** A brand's ad-level past ads, with date-split rows merged into one result per ad (admin only). */
export async function loadBacktestAds(brandId: string): Promise<(AdActual & { creativeId: string | null })[]> {
  const db = createAdminClient();
  const rows: Row[] = [];
  for (let from = 0; ; from += 1000) {
    const { data } = await db
      .from("past_ads")
      .select("id, ad_name, adset_name, campaign_name, impressions, clicks, spend_inr, results, purchases, roas, ctr, creative_id")
      .eq("brand_id", brandId)
      .eq("level", "ad")
      .order("id")
      .range(from, from + 999);
    rows.push(...((data ?? []) as Row[]));
    if (!data || data.length < 1000) break;
  }
  // Any row of a merged ad may carry the creative link
  const nameCreative = new Map<string, string>();
  for (const r of rows) if (r.creative_id) nameCreative.set(r.ad_name.trim().toLowerCase(), r.creative_id);
  return mergeRows(rows).map((a) => ({ ...a, creativeId: nameCreative.get(a.adName.toLowerCase()) ?? null }));
}
