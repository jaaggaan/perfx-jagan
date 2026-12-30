/**
 * Opinion banks for the 11 non-property sectors (29 Dec 2026). Same shape as the real-estate bank
 * (10 categories × 2 first-person lines), one bank per person for their PRIMARY sector, stored in
 * profile.opinions with `sector` set. Category ids (sector id × 100 + n) are in opinion_categories; no persona_opinions
 * rows for these (30 Dec 2026: duplicates pushed the free database over 500 MB).
 * A run only shows a person's bank when the run's sector matches the bank's sector.
 * Self-contained (no app imports) so scripts can load it directly.
 */
export const SECTOR_OPINIONS_VERSION = "sector-opinions-0.1";

type Topics = Record<string, string>;
export const SECTOR_OPINION_TOPICS: Record<string, { id: number; topics: Topics; always: string[]; triggers: [RegExp, string[]][] }> = {
  fashion: { id: 1, always: ["price", "proof"], topics: { style: "what styles and occasions they buy for", price: "price per item, value", fit_size: "size, fit, fabric worries online", brand_trust: "brands they trust vs new labels", returns: "returns, exchanges, COD", quality: "fabric, stitching, colour match", offers: "sales, discounts, bundles", proof: "real model photos, try-ons, reviews", ad_style: "language, reels vs static, tone", action: "what they do after a good ad" },
    triggers: [[/off|%|sale|discount|offer|free|combo|bundle/i, ["offers", "price"]], [/size|fit|fabric|cotton|silk/i, ["fit_size", "quality"]], [/return|exchange|cod/i, ["returns"]], [/wedding|festive|party|office|casual|ethnic|kurta|saree|dress/i, ["style"]], [/review|rating|model|try/i, ["proof"]]] },
  beauty_personal_care: { id: 2, always: ["price", "proof"], topics: { concerns: "skin or hair concerns it must solve", ingredients: "ingredients, chemicals, natural claims", price: "price, pack size, value", brand_trust: "known vs new brands", safety: "side effects, patch tests, fakes", results: "how fast results show, before/after", offers: "discounts, minis, combos", proof: "dermat advice, reviews, influencers", ad_style: "language, video vs static, tone", action: "what they do after a good ad" },
    triggers: [[/off|%|discount|offer|free|combo|mini/i, ["offers", "price"]], [/acne|pimple|tan|glow|hair ?fall|dandruff|dry|oily/i, ["concerns", "results"]], [/natural|ayurved|niacinamide|vitamin|serum|paraben|chemical/i, ["ingredients", "safety"]], [/dermat|derma|review|before|after|influencer/i, ["proof", "results"]]] },
  fmcg_grocery: { id: 3, always: ["price", "proof"], topics: { switching: "switching a daily brand", price: "price, per-unit value, MRP", pack_size: "small packs vs bulk", brand_trust: "household brands vs new", freshness: "freshness, expiry, quality", where_buy: "kirana vs app vs supermarket", offers: "combo, cashback, free item", proof: "family use, reviews, samples", ad_style: "language, video vs static, tone", action: "what they do after a good ad" },
    triggers: [[/off|%|discount|offer|free|combo|cashback/i, ["offers", "price"]], [/pack|kg|litre|bulk|family size|sachet/i, ["pack_size"]], [/fresh|expiry|pure|organic/i, ["freshness"]], [/blinkit|zepto|instamart|bigbasket|kirana|store/i, ["where_buy"]], [/new|switch|try/i, ["switching"]]] },
  food_beverage: { id: 4, always: ["price", "taste"], topics: { taste: "taste and flavour fit", health: "ingredients, sugar, health claims", price: "price per pack or order", brand_trust: "known vs new food brands", trying_new: "what makes them try something new", delivery: "delivery, freshness, hygiene", offers: "discounts, combos, free delivery", proof: "reviews, tasting, recommendations", ad_style: "language, food shots, tone", action: "what they do after a good ad" },
    triggers: [[/off|%|discount|offer|free|combo/i, ["offers", "price"]], [/sugar|protein|healthy|millet|calorie|no added/i, ["health"]], [/new|launch|flavour|try/i, ["trying_new"]], [/deliver|swiggy|zomato|hygien/i, ["delivery"]], [/review|rating|chef|recommend/i, ["proof"]]] },
  electronics: { id: 5, always: ["price", "proof"], topics: { specs: "specs and features that matter", price: "price, budget, value", emi: "EMI, exchange, card offers", brand_trust: "trusted brands vs new", warranty: "warranty, service centres, fakes", upgrade: "when they upgrade", offers: "sale events, bank offers", proof: "YouTube reviews, comparisons, ratings", ad_style: "language, demo video, tone", action: "what they do after a good ad" },
    triggers: [[/off|%|discount|offer|sale|deal/i, ["offers", "price"]], [/emi|exchange|no.?cost|bank/i, ["emi"]], [/gb|mah|battery|camera|display|processor|5g|spec/i, ["specs"]], [/warranty|service|genuine/i, ["warranty"]], [/review|rating|vs|compare/i, ["proof"]]] },
  home_kitchen: { id: 6, always: ["price", "proof"], topics: { need: "what home need it must solve", price: "price per item, value", durability: "durability vs looks", brand_trust: "known vs new brands", size_fit: "size, space, compatibility", delivery: "delivery, installation, returns", offers: "festive sales, combos", proof: "demos, reviews, real-home photos", ad_style: "language, demo video, tone", action: "what they do after a good ad" },
    triggers: [[/off|%|discount|offer|sale|combo/i, ["offers", "price"]], [/steel|durable|warranty|years|non.?stick/i, ["durability"]], [/size|litre|cm|space|compact/i, ["size_fit"]], [/deliver|install|return/i, ["delivery"]], [/demo|review|rating/i, ["proof"]]] },
  health_fitness: { id: 7, always: ["price", "proof"], topics: { goals: "health goals it must serve", safety: "safety, side effects, ingredients", price: "monthly cost, value", brand_trust: "known vs new brands", results: "claims and results timelines", advice: "doctor, trainer or family advice", offers: "trials, discounts, subscriptions", proof: "certifications, reviews, transformations", ad_style: "language, tone, video vs static", action: "what they do after a good ad" },
    triggers: [[/off|%|discount|offer|trial|free/i, ["offers", "price"]], [/weight|muscle|protein|immunity|sugar|energy/i, ["goals", "results"]], [/doctor|trainer|expert|nutrition/i, ["advice"]], [/side effect|natural|ingredient|safe|fssai/i, ["safety"]], [/before|after|transform|review|certif/i, ["proof", "results"]]] },
  education: { id: 8, always: ["fees", "proof"], topics: { outcome: "outcome they want (job, marks, skill)", fees: "fees, EMI, refund policy", mode: "online vs offline vs hybrid", brand_trust: "known institutes vs new", faculty: "teachers and quality", decider: "who decides and what convinces them", offers: "scholarships, discounts, free demos", proof: "results, toppers, placements, reviews", ad_style: "language, tone, video vs static", action: "what they do after a good ad" },
    triggers: [[/scholarship|discount|offer|free|demo class/i, ["offers", "fees"]], [/job|placement|salary|rank|marks|career/i, ["outcome", "proof"]], [/online|offline|live|recorded|app/i, ["mode"]], [/teacher|faculty|mentor|iit/i, ["faculty"]], [/topper|result|review|alumni/i, ["proof"]]] },
  finance: { id: 9, always: ["fees", "proof"], topics: { safety: "safety of money, regulator backing", fees: "fees, charges, hidden costs", returns: "returns, interest, risk", brand_trust: "banks vs new apps", process: "KYC, paperwork, app ease", goals: "money goals it must serve", offers: "cashback, joining bonus, rate offers", proof: "RBI/SEBI, ratings, reviews, advice", ad_style: "language, tone, numbers shown", action: "what they do after a good ad" },
    triggers: [[/cashback|bonus|offer|free|reward/i, ["offers"]], [/return|interest|%|growth|sip|fd/i, ["returns"]], [/rbi|sebi|insured|safe|secure/i, ["safety"]], [/kyc|instant|paperless|minutes|app/i, ["process"]], [/loan|emi|card|insurance|tax/i, ["goals"]]] },
  travel: { id: 10, always: ["price", "proof"], topics: { trips: "kind of trips they take", price: "budget, total cost, hidden fees", booking: "apps vs agents vs direct", brand_trust: "known vs new travel brands", cancellation: "refunds, cancellations, changes", comfort: "hotel, transport, safety", offers: "deals, coupons, bank offers", proof: "reviews, real photos, friends' trips", ad_style: "language, destination video, tone", action: "what they do after a good ad" },
    triggers: [[/off|%|deal|offer|coupon|sale/i, ["offers", "price"]], [/refund|cancel|free cancellation/i, ["cancellation"]], [/hotel|resort|stay|flight|train|bus/i, ["comfort", "booking"]], [/goa|manali|kerala|international|trip|tour|package/i, ["trips"]], [/review|rating|photo/i, ["proof"]]] },
  auto: { id: 11, always: ["price", "proof"], topics: { needs: "mileage, comfort, use case", price: "on-road price, budget", finance: "loan, EMI, down payment", brand_trust: "known vs new brands", ev: "views on EVs", service: "service network, resale", offers: "festive offers, exchange bonus", proof: "test rides, reviews, owners' views", ad_style: "language, tone, video vs static", action: "what they do after a good ad" },
    triggers: [[/off|%|offer|discount|exchange|bonus/i, ["offers", "price"]], [/emi|loan|down ?payment|finance/i, ["finance"]], [/ev|electric|charg|battery|range/i, ["ev"]], [/mileage|kmpl|comfort|boot|seat/i, ["needs"]], [/service|resale|warranty/i, ["service"]], [/test ride|test drive|review|owner/i, ["proof"]]] },
};

export const sectorOpinionCategoryId = (sector: string, cat: string) => {
  const s = SECTOR_OPINION_TOPICS[sector];
  const i = s ? Object.keys(s.topics).indexOf(cat) : -1;
  return s && i >= 0 ? s.id * 100 + i + 1 : null;
};

/** Up to 4 lines from a sector bank that match this ad; null if the bank is not a sector bank. */
export function sectorOpinionLines(bank: Record<string, unknown>, adText: string, runSector?: string): string[] | null {
  const sector = typeof bank.sector === "string" ? bank.sector : null;
  if (!sector) return null;
  const def = SECTOR_OPINION_TOPICS[sector];
  if (!def || sector !== runSector) return []; // another sector's views would mislead this ad
  const want = new Set<string>();
  for (const [re, cats] of def.triggers) if (re.test(adText)) cats.forEach((c) => want.add(c));
  def.always.forEach((c) => want.add(c));
  return [...want].slice(0, 4).flatMap((c) => {
    const v = bank[c];
    return Array.isArray(v) && v.length ? [`${c.replace(/_/g, " ")}: ${v.slice(0, 2).join(" / ")}`] : [];
  });
}
