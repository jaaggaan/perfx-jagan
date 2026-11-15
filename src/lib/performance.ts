import "server-only";

export type PastRow = {
  level: string;
  ad_name: string;
  adset_name: string | null;
  campaign_name: string | null;
  spend_inr: number | null;
  impressions: number | null;
  clicks: number | null;
  ctr: number | null;
  results: number | null;
  result_type: string | null;
  purchases: number | null;
  roas: number | null;
  cpa_inr: number | null;
  start_date: string | null;
  end_date: string | null;
  creative_id: string | null;
};

export type PerfItem = {
  key: string;
  level: "ad" | "adset" | "campaign";
  name: string;
  parent: string | null;
  spend: number;
  impressions: number;
  clicks: number;
  ctr: number | null; // %
  results: number;
  resultType: string | null;
  cpr: number | null; // ₹ per result
  roas: number | null;
  from: string | null;
  to: string | null;
  creativeId: string | null;
  rows: number;
};

const n = (x: unknown) => (x === null || x === undefined || Number.isNaN(Number(x)) ? 0 : Number(x));

/** Rolls rows (often one per day or per export) up to one line per campaign, ad set or ad. */
export function rollUp(rows: PastRow[], level: "ad" | "adset" | "campaign"): PerfItem[] {
  const map = new Map<string, PerfItem & { _roasW: number; _ctrW: number; _ctrSum: number }>();
  // If a campaign (or ad set) has its own summary rows, don't also add its ads on top: that would double count.
  const campaignsWithRows = new Set(rows.filter((x) => x.level === "campaign").map((x) => x.campaign_name ?? x.ad_name));
  const adsetsWithRows = new Set(rows.filter((x) => x.level === "adset").map((x) => x.adset_name ?? x.ad_name));
  for (const r of rows) {
    const name = level === "ad" ? (r.level === "ad" ? r.ad_name : null) : level === "adset" ? (r.adset_name ?? (r.level === "adset" ? r.ad_name : null)) : (r.campaign_name ?? (r.level === "campaign" ? r.ad_name : null));
    if (!name) continue;
    // Count each row once at its own level, or roll ad rows up into their ad set / campaign
    if (level === "campaign" && r.level !== "campaign" && campaignsWithRows.has(name)) continue;
    if (level === "adset" && (r.level === "campaign" || (r.level === "ad" && adsetsWithRows.has(name)))) continue;
    const key = `${level}:${name}`;
    const it =
      map.get(key) ??
      ({
        key,
        level,
        name,
        parent: level === "ad" ? r.adset_name ?? r.campaign_name : level === "adset" ? r.campaign_name : null,
        spend: 0,
        impressions: 0,
        clicks: 0,
        ctr: null,
        results: 0,
        resultType: r.result_type,
        cpr: null,
        roas: null,
        from: r.start_date,
        to: r.end_date,
        creativeId: r.creative_id,
        rows: 0,
        _roasW: 0,
        _ctrW: 0,
        _ctrSum: 0,
      } as PerfItem & { _roasW: number; _ctrW: number; _ctrSum: number });
    const spend = n(r.spend_inr);
    it.spend += spend;
    it.impressions += n(r.impressions);
    it.clicks += n(r.clicks);
    it.results += n(r.results ?? r.purchases);
    if (r.roas !== null && spend) {
      it._roasW += Number(r.roas) * spend;
    }
    if (r.ctr !== null) {
      it._ctrSum += Number(r.ctr) * (n(r.impressions) || 1);
      it._ctrW += n(r.impressions) || 1;
    }
    if (r.start_date && (!it.from || r.start_date < it.from)) it.from = r.start_date;
    if (r.end_date && (!it.to || r.end_date > it.to)) it.to = r.end_date;
    it.creativeId ??= r.creative_id;
    it.resultType ??= r.result_type;
    it.rows++;
    map.set(key, it);
  }
  return [...map.values()].map(({ _roasW, _ctrW, _ctrSum, ...it }) => ({
    ...it,
    ctr: it.impressions && it.clicks ? (it.clicks / it.impressions) * 100 : _ctrW ? _ctrSum / _ctrW : null,
    cpr: it.results ? it.spend / it.results : null,
    roas: it.spend && _roasW ? _roasW / it.spend : null,
  }));
}

export function totals(items: PerfItem[]) {
  const spend = items.reduce((s, x) => s + x.spend, 0);
  const results = items.reduce((s, x) => s + x.results, 0);
  const impressions = items.reduce((s, x) => s + x.impressions, 0);
  const clicks = items.reduce((s, x) => s + x.clicks, 0);
  return { spend, results, impressions, clicks, cpr: results ? spend / results : null, ctr: impressions && clicks ? (clicks / impressions) * 100 : null };
}

/** Plain-language label for Meta's result indicator. */
export function resultLabel(t: string | null) {
  if (!t) return "results";
  const s = t.toLowerCase();
  if (s.includes("purchase")) return "purchases";
  if (s.includes("lead")) return "leads";
  if (s.includes("link_click") || s.includes("link click")) return "link clicks";
  if (s.includes("landing")) return "landing page views";
  if (s.includes("video") || s.includes("thruplay")) return "video views";
  if (s.includes("reach")) return "people reached";
  if (s.includes("message") || s.includes("conversation")) return "conversations";
  if (s.includes("install")) return "installs";
  if (s.includes("engagement")) return "engagements";
  return "results";
}
