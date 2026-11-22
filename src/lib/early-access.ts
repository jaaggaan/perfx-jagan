/**
 * /early-access: one form. The brand picks what they want to start with (early access, a back-test on past ads,
 * or a live pilot) and can optionally also sign a non-binding letter of intent (founder, 22 Nov 2026).
 * Wording lives here so the page shows exactly what the server stores. Change any consent or LOI wording →
 * bump CONSENT_VERSION, so every saved row says which wording the brand agreed to.
 * No pilot pricing anywhere: the LOI only shows interest; pricing is discussed separately.
 */
export const CONSENT_VERSION = "ea-2.0 (22 Nov 2026)";

export const INTERESTS = [
  ["early_access", "Early access: keep me posted"],
  ["backtest", "Back-test on our past ads"],
  ["pilot", "Pilot on our live ads"],
] as const;
export type Interest = (typeof INTERESTS)[number][0];
export const isInterest = (v: unknown): v is Interest => INTERESTS.some(([k]) => k === v);
/** Back-tests and pilots need the brand's ad data; plain early access does not. */
export const needsData = (i: Interest) => i !== "early_access";

/** Stored `kind`: loi if they signed, otherwise what they asked for. */
export const kindOf = (i: Interest, signed: boolean) => (signed ? "loi" : i === "early_access" ? "waitlist" : i);

export const SPEND = ["Under ₹1 lakh / month", "₹1–5 lakh / month", "₹5–20 lakh / month", "₹20 lakh+ / month", "Not running ads yet"];
export const CATEGORIES = ["Beauty & personal care", "Fashion & footwear", "Food & beverage", "Health & wellness", "Home & electronics", "Fintech / BFSI", "Edtech", "Real estate", "Other"];
export const METRICS = ["ROAS", "CPA", "CTR", "Ranking accuracy"];
export const DATA_ACCESS = [
  ["meta_read", "Read-only access to our Meta ad account"],
  ["export", "An export of past ad results"],
  ["later", "Decide on a call"],
] as const;
export const WEEKS = [6, 8, 12];

/** Every checkbox. `when` decides when it shows; `required` whether it must be ticked when shown. */
export type ConsentCtx = { interest: Interest; loi: boolean };
export const CONSENTS: { key: string; label: string; when: (c: ConsentCtx) => boolean; required: boolean }[] = [
  {
    key: "privacy",
    label: "I agree that PerfX (a product of Digimuse Private Ltd) may store the details in this form to contact me about PerfX, as set out in the Privacy and data page.",
    when: () => true,
    required: true,
  },
  {
    key: "authorised",
    label: "I am authorised to share this brand's ad data and to act for the brand on this form.",
    when: (c) => needsData(c.interest) || c.loi,
    required: true,
  },
  {
    key: "ad_data",
    label: "We opt in to share our past and live ad results (no customer personal data) with PerfX, used only to make our predictions and measure PerfX's accuracy. We can withdraw at any time by emailing contact@digimuse.in.",
    when: (c) => needsData(c.interest),
    required: true,
  },
  {
    key: "aggregate_learning",
    label: "Optional: PerfX may also use our results in anonymised, combined form (never showing our brand, ads or numbers to anyone else) to improve its accuracy for all brands.",
    when: (c) => needsData(c.interest),
    required: false,
  },
  {
    key: "updates",
    label: "Optional: send me occasional PerfX product updates. Unsubscribe anytime.",
    when: () => true,
    required: false,
  },
  {
    key: "esign",
    label: "I agree that typing my name below is my electronic signature on this letter of intent.",
    when: (c) => c.loi,
    required: true,
  },
];

export type LoiFields = {
  interest: Interest;
  legal_name: string;
  company: string;
  name: string;
  title: string;
  email: string;
  pilot_weeks?: number;
  primary_metric?: string;
  data_access?: string;
  start_month?: string;
};

const dataAccessLabel = (k?: string) => DATA_ACCESS.find(([v]) => v === k)?.[1] ?? "to be agreed on a call";

function scope(f: LoiFields) {
  const data = `Data: ${dataAccessLabel(f.data_access)}.`;
  const metric = f.primary_metric ? ` Primary metric: ${f.primary_metric}.` : "";
  const start = f.start_month ? ` Preferred start: ${f.start_month}.` : "";
  if (f.interest === "backtest") return `A back-test: PerfX ranks our past Meta ads without seeing their results, then compares its ranking with what actually happened.${metric} ${data}${start}`;
  if (f.interest === "pilot") return `About ${f.pilot_weeks ?? 8} weeks: a back-test on our past Meta ads, then live test cycles of new creative, offer or language options.${metric} ${data}${start}`;
  return `Scope to be agreed together once early access opens for us, starting with a back-test on our past ads.`;
}

/** The full LOI text, built from the form. The same function renders the preview and the stored snapshot. */
export function loiText(f: LoiFields, date: string): string {
  const brand = f.legal_name || f.company || "[Brand]";
  return [
    `Letter of Intent to pilot PerfX (synthetic ads simulator) — ${f.company || "[Brand]"}`,
    `Date: ${date}`,
    `To: PerfX (a product of Digimuse Private Ltd), B-502, Vaswani Exquisite, ITPL Main Road, near Zuri Hotel, Bengaluru, Karnataka 560048. Attn: Srishiv Patro, Founder.`,
    ``,
    `1. Intent. ${brand} is interested in piloting PerfX, which shows ad options to a simulated population of Indian consumers and predicts which will perform best before media is spent.`,
    `2. Scope. ${scope(f)}`,
    `3. Commercials. Pricing will be discussed separately. Nothing in this letter commits either party to any fee.`,
    `4. Success criteria. PerfX's top pick beats our own pick in at least 3 of 5 comparisons on the primary metric, and at least 60% of live results fall within PerfX's predicted range. All results, including misses, are shared with us.`,
    `5. Data and confidentiality. Any data we share is opt-in, kept confidential and used only for our predictions and PerfX's accuracy, in line with the Digital Personal Data Protection Act, 2023. No customer personal data is needed. We can withdraw at any time.`,
    `6. Non-binding. This letter only shows our interest in piloting PerfX. It is not binding on either party and creates no obligation to buy or pay. Any pilot will be governed by a separate written agreement.`,
    ``,
    `Signed for ${brand} by ${f.name || "[Name]"}, ${f.title || "[Title]"} (${f.email || "[email]"}).`,
  ].join("\n");
}

export const todayIST = () => new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
