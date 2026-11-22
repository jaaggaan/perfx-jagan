/**
 * /early-access: one simple form with one dropdown (founder, 22 Nov 2026):
 *   1. Early access  2. Early access + back-test on our past ads  3. Sign a letter of intent (non-binding)
 * No pilot option, no pricing. Wording lives here so the page shows exactly what the server stores.
 * Change any consent or LOI wording → bump CONSENT_VERSION.
 */
export const CONSENT_VERSION = "ea-3.0 (22 Nov 2026)";

export const INTERESTS = [
  ["early_access", "Early access"],
  ["backtest", "Early access + back-test on our past ads"],
  ["loi", "Sign a letter of intent (non-binding)"],
] as const;
export type Interest = (typeof INTERESTS)[number][0];
export const isInterest = (v: unknown): v is Interest => INTERESTS.some(([k]) => k === v);

/** Stored `kind`: waitlist | backtest | loi. */
export const kindOf = (i: Interest) => (i === "early_access" ? "waitlist" : i);

export const SPEND = ["Under ₹1 lakh / month", "₹1–5 lakh / month", "₹5–20 lakh / month", "₹20 lakh+ / month", "Not running ads yet"];
export const CATEGORIES = ["Beauty & personal care", "Fashion & footwear", "Food & beverage", "Health & wellness", "Home & electronics", "Fintech / BFSI", "Edtech", "Real estate", "Other"];
export const DATA_ACCESS = [
  ["meta_read", "Read-only access to our Meta ad account"],
  ["export", "An export of past ad results"],
  ["later", "Decide on a call"],
] as const;

/** Every checkbox: shown for the listed choices; `required` = must be ticked when shown. */
export const CONSENTS: { key: string; label: string; showOn: Interest[]; required: boolean }[] = [
  {
    key: "privacy",
    label: "I agree that PerfX (a product of Digimuse Private Ltd) may store the details in this form to contact me about PerfX, as set out in the Privacy and data page.",
    showOn: ["early_access", "backtest", "loi"],
    required: true,
  },
  {
    key: "authorised",
    label: "I am authorised to act for this brand on this form.",
    showOn: ["backtest", "loi"],
    required: true,
  },
  {
    key: "ad_data",
    label: "We opt in to share our past ad results (no customer personal data) with PerfX, used only for our back-test and to measure PerfX's accuracy. We can withdraw at any time by emailing contact@digimuse.in.",
    showOn: ["backtest"],
    required: true,
  },
  {
    key: "updates",
    label: "Optional: send me occasional PerfX product updates. Unsubscribe anytime.",
    showOn: ["early_access", "backtest", "loi"],
    required: false,
  },
  {
    key: "esign",
    label: "I agree that typing my name below is my electronic signature on this letter of intent.",
    showOn: ["loi"],
    required: true,
  },
];

export type LoiFields = { legal_name: string; company: string; name: string; title: string; email: string };

/** The full LOI text, built from the form. The same function renders the preview and the stored snapshot. */
export function loiText(f: LoiFields, date: string): string {
  const brand = f.legal_name || f.company || "[Brand]";
  return [
    `Letter of Intent — PerfX (synthetic ads simulator) — ${f.company || "[Brand]"}`,
    `Date: ${date}`,
    `To: PerfX (a product of Digimuse Private Ltd), B-502, Vaswani Exquisite, ITPL Main Road, near Zuri Hotel, Bengaluru, Karnataka 560048. Attn: Srishiv Patro, Founder.`,
    ``,
    `1. Interest. ${brand} is interested in piloting PerfX, which shows ad options to a simulated population of Indian consumers and predicts which will perform best before media is spent.`,
    `2. Scope. To be agreed together, starting with a back-test on our past ads.`,
    `3. Commercials. Pricing will be discussed separately. Nothing in this letter commits either party to any fee.`,
    `4. Data and confidentiality. Any data we share is opt-in, kept confidential and used only for our predictions and PerfX's accuracy, in line with the Digital Personal Data Protection Act, 2023. No customer personal data is needed. We can withdraw at any time.`,
    `5. Non-binding. This letter only shows our interest in PerfX. It is not binding on either party and creates no obligation to buy or pay.`,
    ``,
    `Signed for ${brand} by ${f.name || "[Name]"}, ${f.title || "[Title]"} (${f.email || "[email]"}).`,
  ].join("\n");
}

export const todayIST = () => new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
