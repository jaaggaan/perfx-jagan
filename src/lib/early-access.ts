/**
 * /early-access: waitlist, free-pilot application and online LOI.
 * Wording lives here so the page shows exactly what the server stores. Change any consent or LOI wording →
 * bump CONSENT_VERSION, so every saved row says which wording the brand agreed to.
 * LOI wording follows the "PerfX By Digimuse | LOI" Google Doc (LOI Template + Free Pilot Agreement tabs).
 */
export const CONSENT_VERSION = "ea-1.1 (22 Nov 2026)";

export const KINDS = ["waitlist", "pilot", "loi"] as const;
export type Kind = (typeof KINDS)[number];

export const KIND_COPY: Record<Kind, { tab: string; title: string; blurb: string; button: string }> = {
  waitlist: { tab: "Join the waitlist", title: "Join the waitlist", blurb: "Hear first when we open more seats. No commitment.", button: "Join the waitlist" },
  pilot: { tab: "Apply for a pilot", title: "Apply for a pilot", blurb: "We test your past and next ads, then check our picks against your real results.", button: "Apply for the pilot" },
  loi: { tab: "Sign a letter of intent", title: "Sign a letter of intent", blurb: "A non-binding letter that simply shows your interest in piloting PerfX. No pricing or commitment; we discuss pricing separately.", button: "Sign the letter" },
};

export const SPEND = ["Under ₹1 lakh / month", "₹1–5 lakh / month", "₹5–20 lakh / month", "₹20 lakh+ / month", "Not running ads yet"];
export const CATEGORIES = ["Beauty & personal care", "Fashion & footwear", "Food & beverage", "Health & wellness", "Home & electronics", "Fintech / BFSI", "Edtech", "Real estate", "Other"];
export const METRICS = ["ROAS", "CPA", "CTR", "Ranking accuracy"];
export const DATA_ACCESS = [
  ["meta_read", "Read-only access to our Meta ad account"],
  ["export", "An export of past ad results"],
  ["later", "Decide on a call"],
] as const;
export const WEEKS = [6, 8, 12];

/** Every checkbox on the page. `required` lists the forms where it must be ticked. */
export const CONSENTS: { key: string; label: string; required: Kind[]; showOn: Kind[] }[] = [
  {
    key: "privacy",
    label: "I agree that PerfX (a product of Digimuse Private Ltd) may store the details in this form to contact me about PerfX, as set out in the Privacy and data page.",
    required: ["waitlist", "pilot", "loi"],
    showOn: ["waitlist", "pilot", "loi"],
  },
  {
    key: "authorised",
    label: "I am authorised to share this brand's ad data and to act for the brand on this form.",
    required: ["pilot", "loi"],
    showOn: ["pilot", "loi"],
  },
  {
    key: "ad_data",
    label: "We opt in to share our past and live ad results (no customer personal data) with PerfX, used only to make our predictions and measure PerfX's accuracy. We can withdraw at any time by emailing contact@digimuse.in.",
    required: ["pilot", "loi"],
    showOn: ["pilot", "loi"],
  },
  {
    key: "aggregate_learning",
    label: "Optional: PerfX may also use our results in anonymised, combined form (never showing our brand, ads or numbers to anyone else) to improve its accuracy for all brands.",
    required: [],
    showOn: ["pilot", "loi"],
  },
  {
    key: "updates",
    label: "Optional: send me occasional PerfX product updates. Unsubscribe anytime.",
    required: [],
    showOn: ["waitlist", "pilot", "loi"],
  },
  {
    key: "esign",
    label: "I agree that typing my name below is my electronic signature on this letter of intent.",
    required: ["loi"],
    showOn: ["loi"],
  },
];

export type LoiFields = {
  legal_name: string;
  company: string;
  name: string;
  title: string;
  email: string;
  pilot_weeks: number;
  primary_metric: string;
  data_access: string;
  start_month?: string;
};

const dataAccessLabel = (k: string) => DATA_ACCESS.find(([v]) => v === k)?.[1] ?? "data access agreed on a call";

/** The full LOI text, built from the form. The same function renders the preview and the stored snapshot. */
export function loiText(f: LoiFields, date: string): string {
  const brand = f.legal_name || f.company || "[Brand]";
  return [
    `Letter of Intent to pilot PerfX (synthetic ads simulator) — ${f.company || "[Brand]"}`,
    `Date: ${date}`,
    `To: PerfX (a product of Digimuse Private Ltd), B-502, Vaswani Exquisite, ITPL Main Road, near Zuri Hotel, Bengaluru, Karnataka 560048. Attn: Srishiv Patro, Founder.`,
    ``,
    `1. Intent. ${brand} intends to run a pilot of PerfX, which shows ad options to a simulated population of Indian consumers and predicts which will perform best before media is spent.`,
    `2. Scope. About ${f.pilot_weeks} weeks${f.start_month ? ` from ${f.start_month}` : ""}: a back-test on our past Meta ads, then live test cycles of new creative, offer or language options. Primary metric: ${f.primary_metric}. Data: ${dataAccessLabel(f.data_access)}.`,
    `3. Commercials. Pricing will be discussed separately. Nothing in this letter commits either party to any fee.`,
    `4. Success criteria. PerfX's top pick beats our own pick in at least 3 of 5 comparisons on the primary metric, and at least 60% of live results fall within PerfX's predicted range. All results, including misses, are shared with us.`,
    `5. Data and confidentiality. Data is shared opt-in, kept confidential and used only for our predictions and PerfX's accuracy, in line with the Digital Personal Data Protection Act, 2023. No customer personal data is needed. We can withdraw at any time.`,
    `6. Non-binding. This letter only shows our interest in piloting PerfX. It is not binding on either party and creates no obligation to buy or pay. Any pilot will be governed by a separate written agreement.`,
    ``,
    `Signed for ${brand} by ${f.name || "[Name]"}, ${f.title || "[Title]"} (${f.email || "[email]"}).`,
  ].join("\n");
}

export const todayIST = () => new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
