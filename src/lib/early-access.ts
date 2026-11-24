/**
 * /early-access: ONE form, ONE action (founder, 22 Nov 2026). Signing up for early access = signing a
 * non-binding letter of intent. The only extra question: "Also back-test our previous ads?" (yes/no).
 * No dropdown of options, no pilot, no pricing. Wording lives here so the page shows exactly what the server
 * stores. Change any consent or LOI wording → bump CONSENT_VERSION.
 */
export const CONSENT_VERSION = "ea-4.2 (24 Nov 2026)";

export const SPEND = ["Under ₹1 lakh / month", "₹1–5 lakh / month", "₹5–20 lakh / month", "₹20 lakh+ / month", "Not running ads yet"];
export const SIGNUP_AS = [
  ["brand", "A brand"],
  ["agency", "An agency (we run ads for brands)"],
  ["freelancer", "An independent consultant / freelancer (I run ads for brands)"],
] as const;
export type SignupAs = (typeof SIGNUP_AS)[number][0];
/** Agencies and freelancers run ads for many brands: they get the accounts-managed questions. */
export const managesMany = (a: SignupAs) => a !== "brand";
export const AGENCY_ACCOUNTS = ["1–5", "6–15", "16–50", "51–100", "100+"];
export const PER_ACCOUNT_SPEND = ["Under ₹1 lakh / month", "₹1–5 lakh / month", "₹5–20 lakh / month", "₹20 lakh+ / month"];
export const CATEGORIES = ["Beauty & personal care", "Fashion & footwear", "Food & beverage", "Health & wellness", "Home & electronics", "Fintech / BFSI", "Edtech", "Real estate", "Other"];
export const DATA_ACCESS = [
  ["meta_read", "Read-only access to our Meta ad account"],
  ["export", "An export of past ad results"],
  ["later", "Decide on a call"],
] as const;

/** Every checkbox. `backtestOnly` = shown only when they ask for a back-test. */
export const CONSENTS: { key: string; label: string; required: boolean; backtestOnly?: boolean }[] = [
  {
    key: "privacy",
    label: "I agree that PerfX (a product of Digimuse Private Ltd) may store the details in this form to contact me about PerfX, as set out in the Privacy and data page.",
    required: true,
  },
  { key: "authorised", label: "I am authorised to act for this brand on this form.", required: true },
  {
    key: "ad_data",
    label: "We opt in to share our past ad results (no customer personal data) with PerfX, used only for our back-test and to measure PerfX's accuracy. We can withdraw at any time by emailing contact@digimuse.in.",
    required: true,
    backtestOnly: true,
  },
  { key: "updates", label: "Optional: send me occasional PerfX product updates. Unsubscribe anytime.", required: false },
  { key: "esign", label: "I agree that typing my name below is my electronic signature on this letter of intent.", required: true },
];

export type LoiFields = { legal_name: string; company: string; name: string; title: string; email: string; backtest: boolean; as?: SignupAs; accounts?: string };

/** The full LOI text, built from the form. The same function renders the preview and the stored snapshot. */
export function loiText(f: LoiFields, date: string): string {
  const brand = f.legal_name || f.company || (f.as === "freelancer" ? f.name : "") || "[Brand]";
  const many = f.accounts ? `${f.accounts} brands / ad accounts` : "several brands";
  return [
    `Letter of Intent — PerfX early access — ${f.company || "[Brand]"}`,
    `Date: ${date}`,
    `To: PerfX (a product of Digimuse Private Ltd), B-502, Vaswani Exquisite, ITPL Main Road, near Zuri Hotel, Bengaluru, Karnataka 560048. Attn: Srishiv Patro, Founder.`,
    ``,
    f.as === "agency"
      ? `1. Interest. ${brand}, an agency managing ${many}, is interested in early access to PerfX for its client brands. PerfX shows ad options to a simulated population of Indian consumers and predicts which will perform best before media is spent.`
      : f.as === "freelancer"
        ? `1. Interest. ${brand}, an independent consultant managing ${many}, is interested in early access to PerfX for the brands they work with. This letter is signed in their own capacity, not on behalf of those brands. PerfX shows ad options to a simulated population of Indian consumers and predicts which will perform best before media is spent.`
        : `1. Interest. ${brand} is interested in early access to PerfX, which shows ad options to a simulated population of Indian consumers and predicts which will perform best before media is spent.`,
    `2. Scope. ${f.backtest ? f.as && f.as !== "brand" ? "We would like to start with a back-test on previous ads we have run." : "We would like to start with a back-test on our previous ads." : "To be agreed together."}`,
    `3. Commercials. Pricing will be discussed separately. Nothing in this letter commits either party to any fee.`,
    `4. Data and confidentiality. Any data we share is opt-in, kept confidential and used only for our predictions and PerfX's accuracy, in line with the Digital Personal Data Protection Act, 2023. No customer personal data is needed. We can withdraw at any time.`,
    `5. Non-binding. This letter only shows our interest in PerfX. It is not binding on either party and creates no obligation to buy or pay.`,
    ``,
    `Signed for ${brand} by ${f.name || "[Name]"}, ${f.title || "[Title]"} (${f.email || "[email]"}).`,
  ].join("\n");
}

export const todayIST = () => new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
