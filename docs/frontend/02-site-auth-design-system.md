# PerfX UI inventory: public and auth pages

I read every file you listed. Labels below are copied from the JSX. There is no tailwind config file and no postcss config: the project uses Tailwind v4, and all design tokens live in `/Users/user/Desktop/perfx-jagan/src/app/globals.css` (`@import "tailwindcss"` plus `@theme inline`). Animation uses GSAP 3.

---

## Root layout: `src/app/layout.tsx`
- **Metadata:** title "PerfX", description "Predict which ads will win for your brand before you spend."
- `<html lang="en" data-theme="dark">`, so the app is **always dark**.
- Fonts: Geist Sans and Geist Mono (package `geist`), exposed as `--font-geist-sans` and `--font-geist-mono`.
- Classes: `h-full antialiased`. Body is `min-h-full font-sans`.

## Marketing layout: `src/app/(site)/layout.tsx`
This wraps `/`, `/about`, `/contact`, `/early-access`, `/pricing` and `/privacy`.
- Wrapper: `data-theme="dark"`, `bg-[#05060a]`, `text-fg`. Every h1, h2 and h3 is `text-balance`; every p is `text-pretty`.
- A fixed `.aurora` layer (radial glows) sits behind the page content.
- `<SiteHeader signedIn={!!user}/>` sits above `<main>`, with `<SiteFooter/>` below it.
- `<Reveal/>` (GSAP) runs two animations, and only when reduced motion is not requested:
  - `[data-hero]` elements fade up (y 22, 0.9s, power3.out, stagger 0.08).
  - `[data-reveal]` elements fade up when they scroll into view (y 26, 0.8s, start "top 88%", once).

### Site header (`src/components/site/site-chrome.tsx` → `SiteHeader`)
- **Shell:** sticky, `h-16`, `max-w-6xl`, `border-b border-line`, `bg-[#05060a]/80 backdrop-blur-xl`.
- **Logo:** `Wordmark`, a link to "/" with aria-label "PerfX home". It renders `PerfXWordmark` at height 40.
- **Desktop nav** (md and up, 14px, muted, hover turns fg):
  - "Engine" → `/#how`
  - "Audience intelligence" → `/#india`
  - "Pricing" → `/pricing`
  - "About" → `/about`
  - "Contact" → `/contact`
- **Right side:**
  - "Early access" pill → `/early-access`. It has a lime dot `#b6f36a`, `rounded-full border-[#a99cff]/50`, text `#c9c1ff`, and is shown from sm up.
  - If signed in: "Open PerfX" → `/home` (btn-primary, rounded-xl).
  - If not signed in:
    - "Log in" → `/login` (ghost style, hidden below sm)
    - "Request access" → `/signup` (btn-primary, rounded-xl, px-4 py-2, 14px semibold)
- **Mobile:** a `<details>` with the summary "Menu" (bordered, rounded-xl). It opens a glass dropdown (w-56, rounded-2xl) containing the same 5 nav links, then "Early access" (text `#c9c1ff`), then "Log in" if not signed in.

### Site footer (`SiteFooter`)
- **Grid:** `md:grid-cols-[1.4fr_repeat(4,1fr)]`, py-14.
- **Column 1:** the Wordmark, plus the blurb "Know which ad wins before you spend. Tested on a simulated Indian audience, checked against real results."
- **Link columns** (each title uses `.eyebrow`):
  - **Product:** "Engine" `/#how`, "Audience intelligence" `/#india`, "Accuracy" `/#proof`, "Budget" `/#savings`
  - **Company:** "About" `/about`, "Pricing" `/pricing`, "Contact" `/contact`
  - **Resources:** "Privacy and data" `/privacy`
  - **Get started:** "Early access" `/early-access`, "Request access" `/signup`, "Log in" `/login`, "Book a demo" `/contact`
- **Bottom bar** (12px, faint):
  - "© {year} PerfX"
  - "Invite-only early access. Predictions are estimates, shown with their confidence."
  - "Privacy" → `/privacy`, pushed right with ml-auto

### `Section` helper (also in site-chrome)
- Shell: `max-w-6xl px-5 py-20 scroll-mt-20`.
- Eyebrow: mono, 11.5px, uppercase, tracking 0.14em, colour `#3ddcff`.
- h2: `text-3xl md:text-[40px]`, semibold, leading 1.1, tracking -0.025em.
- Lede: 16px, muted. The text block is capped at `max-w-2xl`, and children sit `mt-10` below it.

---

## `/`: Landing (`src/app/(site)/page.tsx`)
**Metadata:** title "PerfX · Predict ad performance before you spend". Description: "Synthetic Indian consumers built from India's own data. Test creatives, offers and language on your exact buyer. Fund only the winners."

Sections, top to bottom:

### 1. Hero
- **Background:** a `.grid-bg` grid, plus a violet radial glow (900×520, `rgba(123,104,245,0.28)`).
- **Layout:** two columns, `lg:grid-cols-[1.05fr_0.95fr]`.
- **Pill:** lime dot + "Audience simulation engine · India". Mono, 11px, uppercase, rounded-full, border-line, `bg-white/[0.03]`.
- **H1** (44px, 64px from md, leading 1.0, tracking -0.025em): "Predict ad performance **before you spend.**"
  - The last phrase uses a gradient: `from-[#a99cff] via-[#3ddcff] to-[#b6f36a]`, applied with bg-clip-text.
- **Subhead** (17px, muted): "Synthetic Indian consumers, built from India's own data and checked against real results. Test creatives, offers and language on your exact buyer, then fund only the winners."
- **CTAs:**
  - "Request access" → `/signup` (btn-primary, rounded-lg, px-6 py-3, 14.5px semibold)
  - "Book a technical demo →" → `/contact` (outline `border-line-strong`, hover `bg-white/[0.04]`)
- **Right column:** `PeopleGlobe`, a canvas globe of dots with a max width of 580px and the label "Simulated shoppers · sample".
  - The globe shows 22 named sample people (e.g. "Ananya, 27, Pune, clicked") with pop-up reaction cards.
  - Reaction colours: stopped = `#3ddcff`, clicked = `#8b7bff`, would buy = `#b6f36a`.

### 2. SpecStrip
A 4-column stat strip with `border-y`. Each number is 34px semibold; each caption is mono uppercase.
- "8" / "public India datasets"
- "48" / "attributes per agent"
- "400" / "agents per test"
- "1:1" / "agent per model call"

### 3. Backed by Digimuse (`backed-by.tsx`, `#backed-by`)
- **Eyebrow:** "Backed by" (lime, mono, tracking 0.16em).
- **Logo:** the Digimuse logo `/brand/digimuse-logo-white.svg`, linking to https://www.digimuse.in in a new tab.
- **Copy:** "Brand experience of Digimuse across 100+ brands in India and globally."
- **Marquee:** two rows of logo tiles scrolling in opposite directions.
  - Tiles are h-20 w-48, rounded-xl, border-line, `bg-white/[0.03]`. Logos are forced to white with `brightness-0 invert`.
  - Animation: `marquee` over 60s, linear, pausing on hover. The edges fade out via mask.
- **22 logos:** Amazon, Godrej, Schneider Electric, Emaar, MuscleBlaze, Sattva, Rapido, Casagrand, City Centre, Migrate World, The Haus, Sneha Fresh Chicken, DLF, Purplle, Wint Wealth, Renee, BlazeMaster, Umego, Wellme Pipes, Soulbite, Wellness Chaupaal, AMS BridgeBlue.

### 4. Section `#output`
- **Eyebrow:** "The output"
- **Title:** "A ranked answer, not a hunch."
- **Lede:** "Every ad scored on your exact buyer, with how sure we are."
- **Visual:** `HeroConsole`, a fake app window.
  - **Window frame:** `bg-[#090a10]`, border-line-strong, a large violet shadow, and macOS traffic-light dots (`#ff5f57`, `#febc2e`, `#28c840`). Title "perfx / prediction", with a tag "Sample output".
  - **Segment toggle buttons:** "All buyers", "Tier 2 · women 25–34", "Metro · men 18–34". The active one is `border-[#7b68f5] bg-[#7b68f5]/15`.
  - **Table columns:** "#", "Variant", "Pred. CTR · 80% band", "Conf".
  - **Rows:** e.g. "V3 Reel · free gift", "V1 Static · 20% off", "V4 Reel · founder", "V2 Carousel · premium".
    - Each row has a range bar; the winner's bar uses a gradient from `#7b68f5` to `#3ddcff`, the others are `#5d6170`.
    - Confidence colours: High = `#b6f36a`, Med = `#3ddcff`, Low = `#ff8a8a`.
  - **Footnote:** "n={n} agents · winner beats #2 in {86|91|74}% of draws"
  - **Side panel:** "Population", showing a mini globe and the rows tier mix: national, age·gender: ad platform, income: national, work: national.

### 5. Section `#how`
- **Eyebrow:** "The engine"
- **Title:** "Five stages from raw data to a funding decision."
- **Lede:** "Built on India's own data. Anchored to real outcomes."
- **Visual:** `EnginePipeline`, five clickable stage tiles.
  - Tiles are 68px squares, rounded-2xl. Active and completed tiles are violet with a glow. A progress line runs `#7b68f5`→`#3ddcff`.
  - Stages advance automatically every 3.6s until the user clicks one.
  - The detail panel below shows "stage 0N", the stage title, and bullet specs (cyan square bullets).
  - Stage tiles:
    - "01 Data layer / India's public record"
    - "02 Population builder / Synthetic Indian buyers"
    - "03 Simulation / Agents meet your ads"
    - "04 Calibration / Learning from live pilots"
    - "05 Decision / What to fund"
  - Spec bullets (full text in `engine-visuals.tsx` lines 145–151), e.g. "National population data · 100+ cities", "48-attribute profile per agent", "Near-duplicates rejected (cosine > 0.93)", "Ranked variants with confidence bands", "Risk flags before spend".

### 6. Section `#india`
- **Eyebrow:** "Audience intelligence"
- **Title:** "Know which ad wins, and for whom."
- **Lede:** "One creative rarely wins everywhere. See every segment's response before a rupee goes live."
- **Visual:** `SegmentHeatmap`.
  - **Metric toggles:** "Stop %", "Click %", "Would buy %". The default is Would buy. There is a "Sample output" tag.
  - **Rows:** Metro · M 18–24, Metro · F 25–34, Tier 2 · F 25–34, Tier 2 · M 25–34, Tier 3 · M 18–34, Rural · M 18–34.
  - **Columns:** V1 Static · 20% off, V2 Carousel · premium, V3 Reel · free gift, V4 Reel · founder.
  - **Cells:** h-12, background `rgba(123,104,245, 0.08–0.83)`. The best cell in each row gets a lime dot; hover adds a `#3ddcff` ring.
  - **Caption** on hover: "{variant} → {segment}: X% {metric}". It also shows "● best variant per segment".

### 7. Accuracy section `#proof` (custom layout, `lg:grid-cols-[0.8fr_1.2fr]`)
- **Eyebrow:** "Accuracy" (`#3ddcff`)
- **H2** (3xl, 42px from md): "Every prediction carries a band. Every band gets checked."
- **Numbered list** (mono, 13px, numbers in cyan):
  - "01 Logged before launch, with confidence"
  - "02 Compared with real Meta results"
  - "03 Misses recalibrate the model"
- **Visual:** `AccuracyChart`, an SVG scatter titled "Predicted vs actual CTR %" with the tag "Illustrative".
  - Bands are violet `#7b68f5` (a hit) or `#ff8a8a` (a miss). Dots are `#3ddcff` or `#ff8a8a`.
  - Legend: "actual inside band", "miss, logged and learned from". The axis label is "predicted".

### 8. Section `#savings`
- **Eyebrow:** "Budget"
- **Title:** "Stop paying Meta to learn what you could know first."
- **Visual:** `BudgetCalculator`.
  - **Range slider:** "Your monthly Meta spend", 1–100 (₹ lakh), default 10, shown as "₹{n} L", accent `#7b68f5`.
  - **Stat box:** "26%" with "of ad budgets is lost on ads that don't work, marketers admit".
  - **Output panel** (`bg-[#090a10]`):
    - Label "Lost on bad ads".
    - A 44px figure with a gradient from `#a99cff` to `#3ddcff`.
    - "per month · {X} a year".
    - "Benchmark: global survey of 1,000 marketers."

### 9. Trust strip
A 4-cell bordered grid, rounded-2xl. Titles are mono, uppercase, lime `#b6f36a`.
- "DPDP-aligned" / "Consent recorded per brand"
- "Encrypted" / "In transit and at rest"
- "Isolated" / "Workspaces walled off in the database"
- "Yours" / "Never sold, never used to train public models"

### 10. Final CTA card
- **Card:** rounded-3xl, border-line-strong, `bg-[#090a10]`. It has a grid background, a faded globe on the right, and a violet top glow.
- **H2** (4xl, 52px from md): "Fund the winners. Skip the rest."
- **Sub** (mono, 13px, faint): "Invite-only · onboarding Indian brands and agencies"
- **Buttons:**
  - "Request access" → `/signup` (btn-primary)
  - "Book a technical demo →" → `/contact` (outline)

---

## `/about` (`src/app/(site)/about/page.tsx`)
**Metadata:** "About · PerfX". Description: "We're building the most accurate model of the Indian consumer, starting with ads."

1. **Centred hero**
   - Eyebrow "About PerfX" (cyan, mono).
   - H1 (42px, 64px from md): "The most accurate model of the **Indian consumer.**" The last phrase uses the gradient.
   - Sub (18px): "Starting with one question: which ad will win?"
2. **Comparison card**
   - Card: rounded-[28px], `bg-[#07080c]`, two columns, violet blur glow, faint globe.
   - Left: label "Today" (faint, uppercase), statement "Guess, then pay Meta to learn."
   - Right: label "With PerfX" (lime), statement "Test first. Fund only winners."
3. **Section**
   - Eyebrow "What we believe", title "Four rules."
   - Four cards (rounded-2xl, `bg-panel/60`, numbers cyan mono):
     - "01 Show the score / Wins and misses, logged."
     - "02 India first / Built from India's own data."
     - "03 Your data is yours / Consent first. Never sold."
     - "04 Honest confidence / Every answer says how sure."
4. **Section**
   - Eyebrow "Where we're going", title "Ads first. Then all of India."
   - Three roadmap cards (rounded-3xl, `bg-panel`, 6px gradient top bar):
     - "01 · Now / Meta ads", bar `#7b68f5`→`#3ddcff`
     - "02 · Next / Google · YouTube · pricing tests", bar `#0ea5c6`→`#65a30d`
     - "03 · Later / Consumer research on India", bar `#65a30d`→`#ff8a5b`
   - Below the cards: button "Talk to us" → `/contact` (btn-primary, rounded-xl), next to the mono text "Built in Bengaluru".

---

## `/contact` (`contact/page.tsx` + `contact-form.tsx`)
**Metadata:** "Contact · PerfX". Description: "Book a demo, apply for a pilot or ask us anything."

The page reads `?topic=` to preselect the dropdown. Layout is two columns, `lg:grid-cols-[0.9fr_1.1fr]`.

**Left column**
- Eyebrow: "Contact"
- H1 (40px, 50px from md): "Test your **next ads.**" (gradient on the last phrase)
- Sub: "Demo, pilot or a question. A real person replies."
- Three glass list items (rounded-2xl):
  - "**Technical demo** · your ads, tested live"
  - "**Pilot** · real campaigns, real results"
  - "**Agencies** · all your brands, one place"

**Right column: form** (glass, rounded-3xl, p-7, two-column field grid). It submits to the server action `submitContact`.

| Label | Name | Type | Required | Notes |
|---|---|---|---|---|
| "Your name" | name | text | yes | max 120 |
| "Work email" | email | email | yes | placeholder "you@brand.com" |
| "Company or brand" | company | text | no | |
| "Your role" | role | text | no | placeholder "Founder, growth lead, agency…" |
| "What can we help with?" | topic | select | default "demo" | see options below |
| "Monthly Meta ad spend" | ad_spend | select | no | see options below |
| "Anything we should know? (optional)" | message | textarea, 4 rows | no | |
| (hidden honeypot) | website | text | no | |

- **"What can we help with?" options:** "Book a demo"(demo), "Request access"(access), "Apply for a pilot"(pilot), "Growth plan"(growth), "Agency plan"(agency), "Something else"(other).
- **"Monthly Meta ad spend" options:** "Choose one" (blank), "Under ₹1 lakh / month", "₹1–5 lakh / month", "₹5–20 lakh / month", "₹20 lakh+ / month", "Not running ads yet".
- **Submit button:** "Send", showing "Sending…" while pending (btn-primary, h-12, rounded-xl).
- **Footnote:** "We use these details only to reply to you. See Privacy and data." This is plain text, not a link.
- **Error:** red text.
- **Success state:** a glass card with "Thanks, we've got it." and "A person from our team will reply to your email soon."

---

## `/early-access` (`early-access/page.tsx` + `early-access-form.tsx`)
**Metadata:** "Early access · PerfX". Description: "Sign up for PerfX early access with a short, non-binding letter of intent. Optionally back-test your previous ads."

The query `?backtest=1` (or the older `?interest=backtest|pilot` / `?type=pilot`) presets the back-test question to "yes". Layout is two columns, `lg:grid-cols-[0.85fr_1.15fr]`.

**Left column**
- Eyebrow: "Early access"
- H1: "Be one of our **first brands.**" (gradient on the last phrase)
- Sub: "We're onboarding a small group of Indian brands and agencies. One short sign-up. Add a back-test on your previous ads if you like."
- Ordered glass steps (number in mono, faint):
  - "01 **Sign up** – Early access with a short, non-binding letter of intent."
  - "02 **Back-test (optional)** – We rank your previous ads without seeing results, then compare with what really happened."
  - "03 **Proof** – You get every result, misses included, in one accuracy report."
- Small print (13px, faint): "Your data stays yours. Shared only if you opt in, used only for your predictions and our accuracy, never shown to other brands. Withdraw anytime."

**Right column: form** (glass, rounded-3xl). Constants come from `src/lib/early-access.ts`.
- **Heading:** "Early access / letter of intent"
- **Intro:** "Sign up for early access with a short, non-binding letter of intent. No pricing, no commitment."

Fields, in order:
1. "I'm signing up as" (select `signup_as`, required, spans both columns). Options:
   - "A brand"
   - "An agency (we run ads for brands)"
   - "An independent consultant / freelancer (I run ads for brands)"
2. "Your full name" (name, required).
3. "Work email" (email, required, placeholder "you@brand.com"), with an inline button beside it:
   - Label "Send code", then "Resend" once a code has been sent, and "Sending…" while sending.
   - Style: outline `border-[#a99cff]/60`, text `#c9c1ff`. Disabled until the email contains "@".
   - It emails a 6-digit code.
4. Name field whose label depends on the signup type: brand → "Brand name"; agency → "Agency name"; freelancer → "Your business name (or your own name)". Field name `company`, required.
5. "Your role" (title, required, placeholder "Founder, growth lead, agency…").
6. "6-digit code (press Send code next to your email)" (code, required, numeric, pattern `[0-9]{6}`, placeholder "123456", letter-spaced).
   - Status line under the field: success in lime, e.g. "Code sent to {email}. Check your inbox (and spam)."; errors in red-400.
   - If the email changes after sending, an amber line reads "You changed your email. Press Send code again."
7. Legal name field (`legal_name`):
   - Label: "Registered (legal) company name"; for freelancers, "Registered company name (optional; leave blank if you work under your own name)".
   - Required except for freelancers.
   - Placeholder: "e.g. Brand Name Private Limited", "e.g. Agency Name Private Limited", or "Leave blank to use your own name" (freelancers).
8. "Category" (agencies see "Main category you serve"), select, required. Options: "Choose one" (disabled), "Beauty & personal care", "Fashion & footwear", "Food & beverage", "Health & wellness", "Home & electronics", "Fintech / BFSI", "Edtech", "Real estate", "Other".
9. Spend questions, which depend on the signup type:
   - **Agency or freelancer:** two selects.
     - "Brands / ad accounts you manage" (`agency_accounts`, required): 1–5, 6–15, 16–50, 51–100, 100+.
     - "Average monthly ad spend per account" (`agency_avg_spend`, required): Under ₹1 lakh / month, ₹1–5 lakh / month, ₹5–20 lakh / month, ₹20 lakh+ / month.
   - **Brand:** "Monthly Meta ad spend" (`ad_spend`, required), with the same 5 spend options as the contact form.
10. "Website or Instagram" (website, required, placeholder "brand.com").
11. "Phone" (tel, required, placeholder "+91 98xxx xxxxx").
12. Back-test question (select `backtest`):
    - Label: "Also run a back-test on our previous ads?"; agencies see "…on previous ads you ran?".
    - Options: "No, just early access" / "Yes, back-test our previous ads".
13. Only if back-test is yes: "How you'd share past ad data" (`data_access`, required). Options:
    - "Read-only access to our Meta ad account" (default)
    - "An export of past ad results"
    - "Decide on a call"
14. "Anything we should know? (optional)" (textarea, 3 rows).
15. "Your letter of intent (non-binding; pricing is discussed separately)": a live, read-only `<pre>` preview of the letter.
    - Styling: max-h-60, rounded-2xl, `bg-black/30`, 13px.
    - It starts "Letter of Intent — PerfX early access — {company}" and has 5 numbered clauses.
16. Consent checkboxes (accent `#a99cff`):
    - privacy (required): "I agree that PerfX (a product of Digimuse Private Ltd) may store the details in this form to contact me about PerfX, as set out in the Privacy and data page." followed by a link "Read it" → `/privacy` (new tab).
    - authorised (required), worded by signup type:
      - brand: "I am authorised to act for this brand on this form."
      - agency: "I am authorised to act for this agency on this form, and will share a client's ad data only with that client's permission."
      - freelancer: "I am signing in my own capacity, and will share a brand's ad data only with that brand's permission."
    - ad_data (required, shown only with back-test): "We opt in to share our past ad results (no customer personal data) with PerfX, used only for our back-test and to measure PerfX's accuracy. We can withdraw at any time by emailing contact@digimuse.in."
    - updates (optional): "Optional: send me occasional PerfX product updates. Unsubscribe anytime."
    - esign (required): "I agree that typing my name below is my electronic signature on this letter of intent."
17. "Type your full name to sign" (`signature_name`, required).
    - Styling: h-12, **serif italic 18px**, as a signature look.
    - Placeholder: the typed name, or "Your full name".
18. Honeypot field `url_confirm` (hidden).
19. **Submit:** "Sign up for early access", showing "Sending…" while pending (btn-primary, h-12).

**Success state**
- Heading: "You're in. Thank you."
- Body: "Your email is confirmed and your letter of intent is signed." followed by one of:
  - "We'll reply soon to set up the back-test on your previous ads." (with back-test), or "We'll be in touch."
  - Plus " A copy of your letter is in your inbox." if the email was sent.
- Link: "← Back to the site" → `/` (`#a99cff`).

---

## `/pricing` (`pricing/page.tsx`)
**Metadata:** "Pricing · PerfX". Description: "Early-access plans for Indian brands and agencies."

1. **Centred hero**
   - Eyebrow "Pricing".
   - H1 (40px, 54px from md): "Pay for **winners.**" (gradient)
   - Sub: "Invite-only early access. We set each plan up with you."
2. **Three plan cards** (glass, rounded-3xl, p-7). Every price reads "Custom", with the sub-line "Connect with us for a quote". Feature ticks are "✓" in `text-lime-ink`.
   - **Pilot**
     - Tagline: "Try it on real campaigns"
     - Features: "Live ad tests", "Ranked reports + why", "Checked vs real results", "Set up with our team"
     - CTA: "Apply for a pilot" → `/early-access?backtest=1` (outline button)
   - **Growth** (highlighted)
     - Card has `ring-2 ring-indigo-400` and the badge "Most brands" (`bg-indigo-50`, `text-violet-ink`, rounded-full).
     - Tagline: "New ads every week"
     - Features: "Everything in Pilot", "Monthly test runs", "Winning ads made for you", "Your accuracy record"
     - CTA: "Get a quote" → `/contact?topic=growth` (btn-primary)
   - **Agency**
     - Tagline: "Run many brands"
     - Features: "Many brands, one place", "Team seats", "Client-ready reports", "Priority support"
     - CTA: "Get a quote" → `/contact?topic=agency` (outline)
3. **Section** with eyebrow "Pricing FAQ" and title "Before you ask."
   - Accordion of glass `<details>`; a "+" icon rotates 45° when open.
   - "Why no prices?" → "Every brand is different. Tell us your ad spend and goals, and we will send a quote."
   - "Can I sign up myself?" → "Invite-only for now. Request access." (plain text, not a link)
   - "Do I need to connect Meta?" → "Optional. It lets us learn from your past ads."

---

## `/privacy` (`privacy/page.tsx`)
**Metadata:** "Privacy and data · PerfX". Description: "What PerfX collects, why, and how it is protected."

- **Layout:** `max-w-3xl`.
- **Eyebrow:** "Privacy and data"
- **H1:** "Your data, **your rules.**" (gradient)
- **Intro:** "A plain summary of how PerfX handles data today. We follow India's Digital Personal Data Protection Act: we collect only what the product needs, use it only for the reason we gave, and never sell it."
- **Seven glass cards** (title 16px semibold, body 14px muted):
  - "Your account": "Your name, work email and company, so you can sign in and we can set up your workspace. Sign-in uses a one-time code sent to your email; we never store a password."
  - "Your brand and ads": "The brand details, ideal customer and ad creatives you add. They are used only to run simulations and reports for your brand, and only people in your workspace can see them."
  - "Meta connection (optional)": "If you connect your Meta ad account, we read your past ads and their results to learn what works for you. The access token is encrypted before it is stored, and you can disconnect at any time."
  - "Simulated shoppers": "The shoppers in a simulation are synthetic. They are built from public, aggregated Indian statistics, not from real individuals."
  - "AI processing": "Simulations call a large language model provider to generate shoppers' reactions. Your ads are sent only for that purpose; we do not let your data be used to train public models."
  - "Consent": "Before we use a brand's data, someone from the brand agrees to how it will be used. The agreement is recorded with its date and can be withdrawn."
  - "Contact form": "If you write to us, we keep what you send so we can reply. We don't add you to marketing lists without asking."
- **Security box** (`bg-panel`): "**Security.** All traffic is encrypted in transit and the database is encrypted at rest. Every workspace's data is walled off at the database level, so one brand can never read another's. To see, export or delete your data, use the contact page and we'll handle it." There is no link here.
- **Last line:** "Last updated 15 November 2026." (en-IN format)

---

## Auth shell (`src/components/site/auth-shell.tsx`), used by `/login` and `/signup`
- **Layout:** a flex-wrap split.
- **Left panel** (`flex-[1_1_560px]`, min-h 380px, `bg-[#07080c]`, forced dark):
  - Radial glows: violet `rgba(139,123,255,0.22)` and cyan `rgba(61,220,255,0.16)`.
  - A full-size `PeopleGlobe` with person cards.
  - Bottom-left text:
    - Eyebrow "Know before you spend" (`text-cyan-ink`, 13px, uppercase).
    - Statement (3xl, 40px from md): "Test your ads on a simulated Indian audience before a rupee goes live."
- **Right panel** (`flex-[1_1_480px]`, `bg-sidebar` with backdrop-blur-2xl, border-l):
  - Column max width 400px.
  - Wordmark at the top (links to "/").
  - The form, vertically centred.
  - Bottom link: "← Back to the site" → `/`.

## `/login` (`src/app/login/page.tsx` → `AuthForm mode="login"`)
- Signed-in users are redirected to `/home`. Metadata title: "Log in · PerfX".
- Sign-in is a passwordless email OTP through Supabase. `?email=` prefills the field and `?next=` sets the redirect.

**Step 1: details**
- H2 (28px): "Log in to PerfX"
- Sub: "Use the work email you were invited with. We'll email you a one-time code, no password."
- Field "Work email" (email, required, placeholder "you@brand.com", h-12).
- Button: "Email me a code", showing "Sending…" while pending (btn-primary, h-12).
- Only when `NEXT_PUBLIC_GOOGLE_AUTH=on`:
  - An "or" divider.
  - "Continue with Google" (h-12, border-line-strong, `bg-stone-50`).
- Footer line: "PerfX is invite-only. No access yet? [Request access](/signup) or [book a demo](/contact)" (links in `text-violet-ink`).
- Legal line: "By continuing you agree to how we handle data under India's DPDP Act. See [Privacy and data](/privacy)."
- Error states:
  - Email not found: amber box "This email doesn't have access to PerfX yet. [Request access](/signup?email=…)."
  - Google account not found: "That Google account doesn't have access to PerfX yet. Use the Google account with the email you were approved with, or [request access](/signup)."
  - Other errors (red):
    - "Too many codes asked for. Wait a minute, then try again."
    - "That code is wrong or has expired. Check the newest email, or send a new code."
    - "Something went wrong. Check the email address and try again."
    - "Sign-in didn't finish. Please try again."
    - "Google sign-in isn't available right now. Use your email instead."

**Step 2: code**
- H2: "Check your email"
- Body: "We sent a one-time code to **{email}**. Enter it below. It expires in a few minutes."
- Field "Code":
  - Input mode numeric, max length 10, placeholder "123456".
  - Styling: h-14, centred, mono, 24px, tracking 0.35em.
- Button: "Log in", showing "Checking…" while pending. Disabled until 6 digits are entered.
- Success notice in emerald: "New code sent. Use the code in the newest email."
- Line: "Didn't get it? Check spam." with a text button on the right: "Send a new code", which shows "Send a new code in {n}s" during a 45-second cooldown.
- Text button: "← Use a different email" (returns to step 1).
- **Link-mode variant** (when `NEXT_PUBLIC_LOGIN_CODE=off`):
  - Body: "We sent a sign-in link to {email}. Open the email and click the link: you'll land back here, signed in. It expires in an hour."
  - Extra line: "Open it in this browser, on this device."
  - The code form collapses under "Got a code instead? Enter it here".
- After verification the user goes to `?next` or `/home`.

**Signup mode of `AuthForm`** (exists in the component, but no route uses it now)
- Title "Create your PerfX account", sub "Just your work email. We'll send a code, no password to remember."
- Extra fields: "Your name" and "Company or brand".
- The verify button reads "Create account"; the footer reads "Already have an account? Log in". It redirects to `/welcome`.

## `/signup` (`src/app/signup/page.tsx` → `RequestAccess`)
- Signed-in users are redirected to `/home`. Metadata title: "Request access · PerfX".
- This page is a **request form**, not account creation.
- H2: "Request access"
- Sub: "PerfX is invite-only while we work closely with each brand. Tell us who you are and we'll set you up."
- Form (submits to `submitContact` with hidden `topic=access`). Labels sit above the inputs (13px, `stone-600`):
  - "Your name" (required)
  - "Work email" (email, required, placeholder "you@brand.com")
  - "Company or brand" (required)
  - "Monthly Meta ad spend" (select, optional): "Choose one" plus the 5 spend options from the contact form
  - Honeypot `website`
- Button: "Request access", showing "Sending…" while pending (btn-primary, h-12).
- Footer: "Already have access? [Log in](/login)"
- Success state:
  - H2 "Request received"
  - "Thanks. We'll review it and email you when your access is ready. Then you just log in with your work email."
  - Link "← Back to the site" → `/`

## `/welcome`: onboarding (`src/app/welcome/page.tsx`)
- Users who already have a workspace are redirected to `/home`.
- **Layout:** centred, full-screen. There is no aurora wrapper here; the background is the body ground colour.
- **Card:** glass, max-w-md, rounded-2xl, p-8. It submits to the server action `createWorkspace`.
- **H1** (xl): "Welcome, {FirstName}. Let's set you up" (the greeting only appears when the user's name is known).
- **Sub:** "Tell us who you are. You can add your team later."
- **Radio cards** (`kind`):
  - Cards are rounded-xl with border-line. When checked: `border-indigo-400`, `bg-indigo-50/40`. Radio accent is indigo-600.
  - Options:
    - "I'm a brand" / "One brand, one simple view." (default)
    - "I'm an agency" / "Run many client brands in one place."
    - Admins only, listed first: "PerfX master" / "Your own space: real brands and the demo brand together."
- **Field:** "Brand or agency name" (`name`, required, placeholder "e.g. Acme Foods"). It prefills from the signup company, or "Srishiv · master" for admins.
- **Hidden field:** `role=founder_cmo`.
- **Button:** "Continue" (PendingButton, btn-primary, h-11, full width, spinner while pending).
- **Footnote:** "Joining a colleague? Ask them to add your email in Settings → Team, and you'll join automatically."

## `/share/[token]`: public shared result (`src/app/share/[token]/page.tsx`)
- **Metadata:** "PerfX result", set to noindex and nofollow.
- **Access:** the token must match `^[A-Za-z0-9_-]{20,40}$`, the simulation must be done or capped, and the link must not be expired. Otherwise the page returns 404.
- **Top bar** (h-16, border-b, hidden in print):
  - `PerfXWordmark` (height 34). This is not a link.
  - Pill: "Shared report · read only" (border, rounded-full, xs).
  - Right side: "Link expires {date}"
- **Header block:**
  - Eyebrow: "{Brand} · simulated audience test"
  - H1 (4xl, tracking -0.035em): the simulation name
  - Meta line: "{Goal label} · {n} ads · {date}". Goal labels: "Pick the winner", "Test an angle", "Test an offer", "Get leads (Lead Ads)", "Back-test (admin)".
  - `PrintButton`: "Download PDF", which calls `window.print()`. Styling: bordered, `bg-white` (which maps to the surface token), h-10, rounded-xl.
- **Demo banner:** `DemoBanner` appears if the simulation is a demo. Sky-blue dot and border, with the text "Simulated predictions, still being checked against live results. Use them to shortlist ads, then confirm the winner with a small live test."
- **Body blocks:** these components come from `src/components/results-view.tsx`; I did not inventory them in depth.
  - Glass card with `AudienceSummary`. Labels: "Campaign type", "Target", "Mix", "Audience". Audience-quality states: "Ready audience" / "Topped up" / "New audience · directional".
  - `PickComparison`: "Your blind pick" vs "The audience's pick", or "No clear winner".
  - `StageWinners`: "Stage winners", with cards "Best hook", "Best hold", "Best click", "Best converter".
  - `ScoringNote` ("How to read this.").
  - `RankedGrid` (badges "Winner", "Too close to call", "your pick", plus "Overall score (0–100)").
  - `DetailTable` ("Detailed numbers"; columns Option, Score (range), Stop, Watch, Click (range), Cart, Buy).
  - If there are follow-up questions: "Follow-up questions to the audience" with `QuestionList` ("All answers").
- **Footer:** "Simulated predictions, not live campaign results. Made with PerfX."

---

## Shared components

### `home-hero.tsx` (`HomeHero`, used in the app's `/home`, not on the public site)
- **Panel:** forced dark, rounded-3xl, `bg-[#07080c]`, shadow `0_30px_80px_-40px_rgba(60,40,160,0.6)`.
- **Floating orbs** (GSAP, blur-2xl): violet `rgba(139,123,255,0.35)`, cyan `rgba(61,220,255,0.22)`, lime `rgba(182,243,106,0.14)`.
- **Eyebrow** (cyan-ink): "{brand} · simulated Indian audience"
- **H2** (4xl, 44px from md): "Know which ad wins **before you spend.**" (gradient)
- **Body:** "{N} simulated shoppers scroll a real-looking feed, stop, watch, click and tell you why. You get a ranked report in minutes."
- **Buttons:**
  - "Test new ads" → `/simulations/new` (btn-primary, h-11; only shown if the user can run tests)
  - Then one of:
    - "Watch “{name}” · {pct}%" → `/simulations/{id}`, with a pulsing cyan dot, when a test is live
    - "See who you sell to" → `/discovery`, otherwise
- **Legend dots:** `var(--s-stop)` "Stopped scrolling", `var(--s-click)` "Clicked", `var(--s-buy)` "Would buy".
- **Right side:** `PersonaSwarm` (ambient, 420).

### `wordmark.tsx` (`PerfXWordmark`)
- An inline SVG, default height 28, viewBox `4 -208 562 254`, skewed -11°.
- "perf" is drawn in Jost Light paths using `currentColor`.
- The "Rise X" uses two bars in `var(--logo-x)` (`#a99cff` in dark, `#6d5ae6` in light) plus a rising stroke with a gradient from `--logo-x` to `#3DDCFF`.
- Static logo assets are in `/Users/user/Desktop/perfx-jagan/public/brand/` (perfx-logo*.svg, perfx-icon-dark/light.svg, perfx-mark.svg, digimuse-logo-white.svg).

---

## Design system

### Theme mechanism
- Tailwind v4 with `@theme inline`. Every colour utility maps to a CSS variable, and `[data-theme="dark"]` overrides the `:root` light values.
- `@custom-variant dark` targets `[data-theme="dark"]`.
- **The app is dark-only in practice.** The marketing pages hard-code `#05060a` as their ground colour, darker than `--c-ground`.

### Fonts
- `--font-sans`: Geist Sans. `--font-mono`: Geist Mono.
- Mono is used heavily for eyebrows, tags, data and stats.
- Serif italic (the browser default serif) appears only in the LOI signature field.

### Core tokens (dark values first; light values in brackets)
| Token | Dark | Light |
|---|---|---|
| `--c-ground` (bg-ground) | #06070a | #f6f6f9 |
| `--c-panel` (bg-panel) | #0d0f15 | #ffffff |
| `--c-sidebar` | rgb(8 9 13 / .75) | rgb(255 255 255 / .78) |
| `--c-surface` (= Tailwind `white`) | rgb(255 255 255 / .035) | #ffffff |
| `--c-line` | rgb(255 255 255 / .07) | rgb(20 20 40 / .08) |
| `--c-line-strong` | rgb(255 255 255 / .14) | rgb(20 20 40 / .16) |
| `--c-fg` | #edeff4 | #14141f |
| `--c-muted` | #a1a9b8 | #5d6170 |
| `--c-faint` | #8f98a8 | #696d7c |
| `--c-ink` | #0b0820 | #ffffff |
| `--c-cyan` | #3ddcff | #0ea5c6 |
| `--c-violet` | #8b7bff | #6d5ae6 |
| `--c-lime` | #b6f36a | #65a30d |
| `--c-cyan-ink` | #7fe7ff | #0e7490 |
| `--c-violet-ink` | #b4a9ff | #5b47d6 |
| `--c-lime-ink` | #cff79a | #4d7c0f |
| `--logo-x` | #a99cff | #6d5ae6 |

**Remapped Tailwind scales (dark values)**
- **Stone:** 50 / 100 / 200 / 300 are white at .03, .055, .085 and .14 alpha. 400 #8f98a8, 500 #a1a9b8, 600 #c2c9d4, 700 #d5dae3, 800 #e6e9ef, 900 #edeff4.
- **Indigo:** 50 / 100 / 200 are violet `rgb(139 123 255)` at .12, .18 and .3. 300 #c4bbff, 400 #a99cff, 500 and 600 #8b7bff, 700 #b4a9ff, 900 #d4ccff.
- **Emerald:** 50 = `rgb(74 222 128 / .1)`, 300 = same colour at .35, 500 and 600 #4ade80, 700 and 800 #a7f3b5, 900 #c8f8d2.
- **Amber:** 50 = `rgb(251 191 36 / .1)`, 100 = .18, 300 = .35, 700 and 800 #fbd38d, 900 #fde6b0.
- **Red:** 50 = `rgb(248 113 113 / .1)`, 200 = .3, 400 #f87171, 600 and 700 #fca5a5, 800 #fecaca.

**Simulation dot colours ("swarm")**
| Token | Dark | Light | Meaning |
|---|---|---|---|
| `--s-wait` | #232836 | #dcdde6 | not yet reached |
| `--s-past` | #4b5468 | #a9adbb | scrolled past |
| `--s-stop` | #3ddcff | #0ea5c6 | stopped (cyan) |
| `--s-click` | #8b7bff | #6d5ae6 | clicked (violet) |
| `--s-buy` | #b6f36a | #65a30d | would buy (lime) |

**Hard-coded marketing colours**
- Page ground #05060a.
- Card and console grounds #07080c and #090a10.
- Brand gradient text: `linear-gradient(to right, #a99cff, #3ddcff, #b6f36a)` with bg-clip-text, used on the key phrase of every h1.
- Primary violet #7b68f5 (active toggles, bars).
- Light violet text #c9c1ff.
- Miss/low red #ff8a8a; orange accent #ff8a5b.

### Effects and classes
- **`.aurora`** (fixed, full screen):
  - `radial-gradient(900px 520px at 88% -12%, var(--aurora-a), transparent 62%)`
  - `radial-gradient(700px 420px at 12% 108%, var(--aurora-b), transparent 60%)`
  - Dark values: aurora-a `rgb(139 123 255/.2)`, aurora-b `rgb(61 220 255/.09)`.
- **`.glass`** (panels, no blur):
  - Background: `--glass-bg`. Dark: `linear-gradient(180deg, rgb(255 255 255/.045), rgb(255 255 255/.012))`. Light: #fff.
  - Border: 1px `--glass-border`. Dark: `rgb(255 255 255/.08)`.
  - Shadow: `--glass-shadow`. Dark: none. Light: `0 1px 2px rgb(20 20 40/.04), 0 12px 32px -18px rgb(60 40 160/.18)`.
- **`.glass.lift`:**
  - A 2px top line, `linear-gradient(90deg, cyan, violet, lime)` at opacity .8.
  - On hover: translateY(-2px) and shadow `0 18px 40px -22px rgb(60 40 160/.45)`, with a 0.25s transition.
- **`.btn-primary`:**
  - Background `linear-gradient(180deg, var(--primary-a), var(--primary-b))`. Dark: #a99cff → #7b68f5, text #0b0820. Light: #8a78ff → #6550e8, text #fff.
  - Shadow `0 0 0 1px rgb(123 104 245/.3), 0 10px 28px -12px rgb(123 104 245/.75)`.
  - Hover: brightness(1.06).
- **`.btn-go`:** `linear-gradient(180deg, #a3e05a, #6fbf2a)`, text #0b1a05, shadow `0 10px 28px -12px rgb(101 163 13/.7)`.
- **`.eyebrow`:** 11px, tracking .08em, uppercase, `--c-faint`, weight 500. The marketing pages instead use a mono variant: 11.5px, tracking .14em, `#3ddcff`.
- **`.input`:**
  - `w-full rounded-xl border border-line-strong bg-panel px-3 py-2.5 text-sm text-fg`, placeholder in faint.
  - Focus: `border-indigo-500` with `ring-2 ring-indigo-200`.
  - Fixed-height inputs (h-11, h-12, h-14) drop the vertical padding.
  - `select.input` uses a custom chevron SVG (stroke #9a9aa6) and padding-right 2.25rem.
- **`.label`:** `mb-1.5 block text-xs font-medium text-stone-600`.
- **`.table`:** headers are xs, faint, with a border-b line; cells are px-3 py-3; row hover uses `--c-stone-50`.
- **Checkboxes and radios:** `accent-color: var(--c-violet)`.
- **`::selection`:** `rgb(123 104 245/.3)`.
- **`.grid-bg`:** a 56px line grid in `--c-line`, masked with `radial-gradient(ellipse 70% 60% at 50% 30%, black 30%, transparent 75%)`.
- **Keyframes:** `marquee` (translateX 0 → -50%) and `grow` (width 0 → 100%).
- **Print:** colours are forced exact and the aurora is hidden.

### Radii and sizing in use
- **Buttons:** rounded-xl (12px) is the standard. Hero CTAs use rounded-lg (8px). Pills are rounded-full.
- **Cards:** rounded-2xl (16px) for list cards and FAQ; rounded-3xl (24px) for forms, plan cards and CTA cards; 28px for the About comparison card.
- **Button heights:**
  - h-10: the `Button` component and LinkButton
  - h-11: compact forms and welcome
  - h-12: auth and marketing form submits
  - h-14: the OTP input
- **Container:** `max-w-6xl px-5`. The privacy page uses max-w-3xl. Auth form columns are max-w-[400px].
- **Type scale:**
  - Hero h1: 64px desktop / 44px mobile, leading 1.0, tracking -0.025em, semibold.
  - Section h2: 40px.
  - CTA h2: 52px.
  - Auth h2: 28px.
  - Body: 17px for hero subheads, 14–15px elsewhere.

### Buttons: `button-styles.ts`, `button.tsx`, `ui.tsx`
- **`buttonStyles` variants:**
  - `primary`: `btn-primary font-semibold`
  - `secondary`: `border border-line-strong bg-stone-50 text-stone-900 hover:bg-stone-100`
  - `danger`: `border border-red-200 bg-transparent text-red-600 hover:bg-red-50`
  - `report`: `bg-gradient-to-r from-emerald-500 to-teal-500 font-semibold text-[#fff] shadow-[0_6px_20px_-6px_rgb(16_185_129/0.6)] hover:brightness-110`
  - `ghost`: `text-stone-600 hover:bg-stone-100 hover:text-stone-900`
- **`Button`:** base `inline-flex h-10 items-center gap-2 rounded-xl px-4 text-sm transition disabled:opacity-50`. It locks while its form is pending and shows a 14px spinning ring (`border-2 border-current border-t-transparent`).
- **`PendingButton`:** takes a custom className and shows the same spinner.
- **`LinkButton`:** same base (h-10, rounded-xl, px-4, text-sm) as a link.
- **`ReportButton`:** "Detailed report" with a bar-chart icon. Sizes: sm is h-8 px-3 text-xs; md is h-10 px-4 text-sm.
- **`Badge`:** `h-[22px] rounded-full px-2.5 text-xs font-medium`. Tones:
  - gray: `bg-stone-200 text-stone-600`
  - green: `bg-emerald-50 text-emerald-700`
  - amber: `bg-amber-50 text-amber-700`
  - red: `bg-red-50 text-red-600`
  - indigo: `bg-indigo-50 text-indigo-700`
- **`Card`:** `glass rounded-2xl`. Optional header row (px-5 pt-5, 15px semibold title, actions on the right) and body p-5.
- **`Stat`:** `glass lift rounded-2xl p-5`, with an eyebrow label, a 3xl semibold tabular value, and an xs hint.
- **`PageHeader`:** optional eyebrow, h1 (3xl, tracking -0.03em), 15px subtitle, actions on the right.
- **`Field`:** `.label` above the control, with an optional xs `stone-400` hint.
- **`DemoBanner`:** `rounded-2xl border-sky-400/30 bg-sky-400/5` with a sky dot.
- **`EmptyState`:** dashed `border-line-strong`, `bg-stone-50`, py-12, with a PersonaSwarm illustration.
- **`Tabs`:**
  - Container: `rounded-xl border bg-stone-50 p-1`.
  - Tabs are h-9 rounded-lg, 13px.
  - Active tab: `bg-white` (surface) with `ring-1 ring-line shadow-sm`.
  - Optional count in mono, 11px.
- **`BarList`:** 1.5px-high rounded bars. The first bar runs violet→lime; the others run cyan→violet.
- **Marketing `Tag`** (engine-visuals): `rounded border border-line px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.08em] text-faint`.

### Motion
- GSAP fade-ups on `data-hero` and `data-reveal`, gated by `prefers-reduced-motion`.
- The PeopleGlobe canvas pauses when off screen and draws a single still frame under reduced motion.
- Marquee logos; the pipeline auto-advances every 3.6s; the HeroConsole bands scale in from the left; accuracy dots pop in with back-ease.

## Key file paths (all absolute)
- /Users/user/Desktop/perfx-jagan/src/app/layout.tsx
- /Users/user/Desktop/perfx-jagan/src/app/(site)/layout.tsx
- /Users/user/Desktop/perfx-jagan/src/app/(site)/page.tsx
- /Users/user/Desktop/perfx-jagan/src/app/(site)/about/page.tsx
- /Users/user/Desktop/perfx-jagan/src/app/(site)/contact/page.tsx
- /Users/user/Desktop/perfx-jagan/src/app/(site)/contact/contact-form.tsx
- /Users/user/Desktop/perfx-jagan/src/app/(site)/early-access/page.tsx
- /Users/user/Desktop/perfx-jagan/src/app/(site)/early-access/early-access-form.tsx
- /Users/user/Desktop/perfx-jagan/src/lib/early-access.ts (select options, consent wording, LOI text)
- /Users/user/Desktop/perfx-jagan/src/app/(site)/pricing/page.tsx
- /Users/user/Desktop/perfx-jagan/src/app/(site)/privacy/page.tsx
- /Users/user/Desktop/perfx-jagan/src/app/login/page.tsx
- /Users/user/Desktop/perfx-jagan/src/app/signup/page.tsx
- /Users/user/Desktop/perfx-jagan/src/app/welcome/page.tsx
- /Users/user/Desktop/perfx-jagan/src/app/share/[token]/page.tsx
- /Users/user/Desktop/perfx-jagan/src/components/site/site-chrome.tsx
- /Users/user/Desktop/perfx-jagan/src/components/site/auth-shell.tsx
- /Users/user/Desktop/perfx-jagan/src/components/site/auth-form.tsx
- /Users/user/Desktop/perfx-jagan/src/components/site/request-access.tsx
- /Users/user/Desktop/perfx-jagan/src/components/site/engine-visuals.tsx
- /Users/user/Desktop/perfx-jagan/src/components/site/people-globe.tsx
- /Users/user/Desktop/perfx-jagan/src/components/site/backed-by.tsx
- /Users/user/Desktop/perfx-jagan/src/components/site/reveal.tsx
- /Users/user/Desktop/perfx-jagan/src/components/home-hero.tsx
- /Users/user/Desktop/perfx-jagan/src/components/wordmark.tsx
- /Users/user/Desktop/perfx-jagan/src/components/ui.tsx
- /Users/user/Desktop/perfx-jagan/src/components/button.tsx
- /Users/user/Desktop/perfx-jagan/src/components/button-styles.ts
- /Users/user/Desktop/perfx-jagan/src/components/share-tools.tsx
- /Users/user/Desktop/perfx-jagan/src/components/results-view.tsx (body of the share page)
- /Users/user/Desktop/perfx-jagan/src/app/globals.css
