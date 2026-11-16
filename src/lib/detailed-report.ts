import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import type { ResultRow } from "@/components/results-view";
import { counts, type FunnelCounts } from "@/lib/report";

/**
 * Everything the detailed report needs, built from the stored reactions of one simulation.
 * Called only after the page has confirmed (through the signed-in user's own access) that the
 * simulation belongs to their brand; the admin client is used because reactions are team-only tables.
 */

type Reaction = {
  option_id: string;
  persona_id: string;
  stopped: boolean;
  watched: boolean;
  clicked: boolean;
  carted: boolean;
  bought: boolean;
  reason: string | null;
  intent_text: string | null;
  brand_state: string | null;
  exposure: number | null;
};
type Persona = { id: string; age: number | null; gender: string | null; tier: string | null; city: string | null; occupation: string | null; income_month_inr: number | null; languages: string[] | null };

export type Cell = { n: number; stopped: number; clicked: number };
export type SegmentRow = { dim: string; value: string; cells: Record<string, Cell>; total: number };
export type Quote = { text: string; who: string };
export type Theme = { key: string; label: string; positive: number; negative: number; posTotal: number; negTotal: number };
export type AdDetail = {
  optionId: string;
  rank: number;
  c: FunnelCounts;
  steps: { label: string; from: number; to: number }[];
  quadrant: { label: string; advice: string; tone: "good" | "bad" | "info" };
  likes: Quote[];
  dislikes: Quote[];
  themes: Theme[];
};

const THEMES: { key: string; label: string; words: RegExp }[] = [
  { key: "unknown", label: "Don't know the brand", words: /(never heard|don'?t know (this|the) brand|unknown brand|new brand|not heard of)/i },
  { key: "trust", label: "Trust and proof (reviews, experts, claims)", words: /\b(trust\w*|doctor\w*|dermat\w*|expert\w*|proof|reviews?|genuine|fake|claims?|certif\w*|believ\w*|credib\w*|scam|clinical\w*|tested|before.?after|too good)\b/i },
  { key: "price", label: "Price, offer or discount", words: /(\bprice\w*|\bexpensive|\bcostly|\bafford\w*|\bcheap\b|\bdiscount\w*|\boffer\w*|\bdeal\b|% ?off|\bfree\b|₹|\brs\.? ?\d|\bworth\b|\bcod\b|cash on delivery)/i },
  { key: "product", label: "Product and ingredients", words: /\b(ingredients?|natural|haldi|turmeric|chemicals?|saffron|kesar|ayurved\w*|organic|acne|formula|irritat\w*|sensitive skin|oil.?free)\b/i },
  { key: "language", label: "Language and relatability", words: /\b(relat\w*|hindi|hinglish|english|odia|tamil|telugu|marathi|bengali|kannada|language|someone like me|like me)\b/i },
  { key: "execution", label: "Creative execution (hook, visuals, length)", words: /(\bboring\b|too long|\bslow\b|\bhook\b|\bvisuals?\b|\bmusic\b|\bcatchy\b|clutter\w*|\bgeneric\b|\bdesign\b|cheap.?looking|looks cheap|\baesthetic\b|caught my eye|grabbed)/i },
  { key: "relevance", label: "Relevance (not for me / no need)", words: /(not for me|don'?t need|no need|not relevant|irrelevant|not interested|already (use|have)|doesn'?t apply)/i },
];

const ageBand = (a: number | null) => (a === null ? null : a < 25 ? "18–24" : a < 35 ? "25–34" : a < 45 ? "35–44" : "45+");
const incomeBand = (x: number | null) => (x === null ? null : x < 25000 ? "Under ₹25k / month" : x < 50000 ? "₹25k–50k / month" : x < 100000 ? "₹50k–1L / month" : "₹1L+ / month");
const genderName = (g: string | null) => (!g ? null : /^f/i.test(g) ? "Women" : /^m/i.test(g) ? "Men" : g);
const tierName = (t: string | null) => {
  if (!t) return null;
  const k = t.toLowerCase().replace(/[\s_-]/g, "");
  return ({ tier1: "Tier 1 cities", tier2: "Tier 2 cities", tier3: "Tier 3 towns", rural: "Rural", metro: "Metros" } as Record<string, string>)[k] ?? t;
};
const STATE: Record<string, string> = { cold: "New to the brand", warm: "Know the brand", past_buyer: "Past buyers" };
const seen = (e: number | null) => (e === null ? null : e <= 1 ? "Seeing it the first time" : e === 2 ? "Seen it twice" : "Seen it 3+ times");

function who(p: Persona | undefined) {
  if (!p) return "A shopper";
  const g = /^f/i.test(p.gender ?? "") ? "Woman" : /^m/i.test(p.gender ?? "") ? "Man" : "Person";
  return [g + (p.age ? `, ${p.age}` : ""), p.occupation, p.city].filter(Boolean).join(" · ");
}

export async function buildDetailedReport(simulationId: string, results: ResultRow[], competitors: string[]) {
  const db = createAdminClient();
  const reactions: Reaction[] = [];
  for (let from = 0; ; from += 1000) {
    const { data } = await db
      .from("sim_reactions")
      .select("option_id, persona_id, stopped, watched, clicked, carted, bought, reason, intent_text, brand_state, exposure")
      .eq("simulation_id", simulationId)
      .order("id")
      .range(from, from + 999);
    reactions.push(...((data ?? []) as Reaction[]));
    if (!data || data.length < 1000) break;
  }
  const ids = [...new Set(reactions.map((r) => r.persona_id))];
  const personas = new Map<string, Persona>();
  for (let i = 0; i < ids.length; i += 300) {
    const { data } = await db.from("personas").select("id, age, gender, tier, city, occupation, income_month_inr, languages").in("id", ids.slice(i, i + 300));
    for (const p of (data ?? []) as Persona[]) personas.set(p.id, p);
  }

  // Segment table: every group × every ad
  const dims: [string, (r: Reaction, p?: Persona) => string | null][] = [
    ["Gender", (_r, p) => genderName(p?.gender ?? null)],
    ["Age", (_r, p) => ageBand(p?.age ?? null)],
    ["Where they live", (_r, p) => tierName(p?.tier ?? null)],
    ["Income", (_r, p) => incomeBand(p?.income_month_inr ?? null)],
    ["Relationship with the brand", (r) => (r.brand_state ? STATE[r.brand_state] ?? r.brand_state : null)],
    ["Times seen the ad", (r) => seen(r.exposure)],
  ];
  const segments: SegmentRow[] = [];
  for (const [dim, fn] of dims) {
    const rows = new Map<string, SegmentRow>();
    for (const r of reactions) {
      const v = fn(r, personas.get(r.persona_id));
      if (!v) continue;
      const row = rows.get(v) ?? { dim, value: v, cells: {}, total: 0 };
      const c = (row.cells[r.option_id] ??= { n: 0, stopped: 0, clicked: 0 });
      c.n++;
      if (r.stopped) c.stopped++;
      if (r.clicked) c.clicked++;
      rows.set(v, row);
    }
    const order = ["18–24", "25–34", "35–44", "45+", "Under ₹25k / month", "₹25k–50k / month", "₹50k–1L / month", "₹1L+ / month", "Metros", "Tier 1 cities", "Tier 2 cities", "Tier 3 towns", "Rural", "New to the brand", "Know the brand", "Past buyers", "Seeing it the first time", "Seen it twice", "Seen it 3+ times"];
    const list = [...rows.values()].map((x) => ({ ...x, total: Math.max(...Object.values(x.cells).map((c) => c.n)) }));
    list.sort((a, b) => (order.indexOf(a.value) + 1 || 99) - (order.indexOf(b.value) + 1 || 99) || b.total - a.total);
    segments.push(...list);
  }

  // Where a different ad wins a group (groups of 25+, a real gap of 2+ clicks and 3+ points)
  const overall = results[0]?.option_id;
  const flips: { segment: string; dim: string; winner: string; winnerRate: number; overallRate: number; n: number }[] = [];
  for (const s of segments) {
    if (s.total < 25 || !overall || !s.cells[overall]) continue;
    const best = Object.entries(s.cells).sort((a, b) => b[1].clicked / b[1].n - a[1].clicked / a[1].n)[0];
    if (!best || best[0] === overall) continue;
    const o = s.cells[overall];
    const br = best[1].clicked / best[1].n, or = o.clicked / o.n;
    if (best[1].clicked - o.clicked >= 2 && br - or >= 0.03) flips.push({ segment: s.value, dim: s.dim, winner: best[0], winnerRate: br, overallRate: or, n: s.total });
  }

  // Per-ad detail
  const stopMed = median(results.map((r) => Number(r.stop_rate)));
  const convs = results.map((r) => (Number(r.stop_rate) ? Number(r.click_rate) / Number(r.stop_rate) : 0));
  const convMed = median(convs);
  const ads: AdDetail[] = results.map((r, i) => {
    const c = counts(r);
    const rs = reactions.filter((x) => x.option_id === r.option_id);
    const steps = [
      { label: "Stopped scrolling", from: c.n, to: c.stopped },
      { label: "Kept watching", from: c.stopped, to: c.watched },
      { label: "Would click", from: c.watched, to: c.clicked },
      { label: "Would add to cart", from: c.clicked, to: c.carted },
      { label: "Would buy", from: c.carted, to: c.bought },
    ];
    const hook = Number(r.stop_rate) >= stopMed, msg = convs[i] >= convMed;
    const single = results.length < 2;
    const quadrant = single
      ? { label: "Only ad tested", advice: "Add 2+ variations next time to see what beats it.", tone: "info" as const }
      : hook && msg
        ? { label: "Strong hook, strong message", advice: "Scale it. Make 2–3 variations of this to avoid fatigue.", tone: "good" as const }
        : hook && !msg
          ? { label: "Strong hook, weak message", advice: "Keep the opening; people stop for it. Rework the offer, proof or call to action.", tone: "info" as const }
          : !hook && msg
            ? { label: "Weak hook, strong message", advice: "The message converts once seen. Give it a stronger first 3 seconds.", tone: "info" as const }
            : { label: "Weak hook, weak message", advice: "Drop it, or rebuild from the winner's angle.", tone: "bad" as const };
    const pickQuotes = (list: Reaction[], n: number) => {
      const out: Quote[] = [];
      const seenText = new Set<string>();
      for (const x of list) {
        const t = (x.intent_text || x.reason || "").trim();
        const key = t.slice(0, 40).toLowerCase();
        if (t.length < 15 || seenText.has(key)) continue;
        seenText.add(key);
        out.push({ text: t, who: who(personas.get(x.persona_id)) });
        if (out.length >= n) break;
      }
      return out;
    };
    const likes = pickQuotes(rs.filter((x) => x.clicked), 4);
    const dislikes = pickQuotes([...rs.filter((x) => x.stopped && !x.clicked), ...rs.filter((x) => !x.stopped)], 4);
    const pos = rs.filter((x) => x.clicked || (x.watched && x.carted)).map((x) => `${x.reason ?? ""} ${x.intent_text ?? ""}`);
    const neg = rs.filter((x) => !x.clicked).map((x) => `${x.reason ?? ""} ${x.intent_text ?? ""}`);
    const themes = THEMES.map((t) => ({
      key: t.key,
      label: t.label,
      positive: pos.filter((s) => t.words.test(s)).length,
      negative: neg.filter((s) => t.words.test(s)).length,
      posTotal: pos.length,
      negTotal: neg.length,
    }));
    return { optionId: r.option_id, rank: r.rank, c, steps, quadrant, likes, dislikes, themes };
  });

  // Themes across the whole test, for people who said no
  const allNeg = reactions.filter((x) => !x.clicked).map((x) => `${x.reason ?? ""} ${x.intent_text ?? ""}`);
  const allPos = reactions.filter((x) => x.clicked).map((x) => `${x.reason ?? ""} ${x.intent_text ?? ""}`);
  const testThemes = THEMES.map((t) => ({ label: t.label, no: allNeg.filter((s) => t.words.test(s)).length, yes: allPos.filter((s) => t.words.test(s)).length })).sort((a, b) => b.no - a.no);

  // Competitors named in the brief: how often people brought them up
  const competitorMentions = competitors.map((name) => {
    const re = new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
    const hits = reactions.filter((x) => re.test(`${x.reason ?? ""} ${x.intent_text ?? ""}`));
    return { name, mentions: hits.length, quotes: hits.slice(0, 2).map((x) => ({ text: (x.intent_text || x.reason || "").trim(), who: who(personas.get(x.persona_id)) })) };
  });

  return { segments, flips, ads, testThemes, negTotal: allNeg.length, posTotal: allPos.length, competitorMentions, people: ids.length, reactions: reactions.length };
}

function median(xs: number[]) {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
