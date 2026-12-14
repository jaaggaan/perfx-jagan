# PerfX: what's on localhost right now (one-page map)

Full detail, with every label quoted from the code: `02-site-auth-design-system.md` and `03-logged-in-app.md`.

## Public site (dark, aurora glow, globe of dots)
- **Header:** Engine · Audience intelligence · Pricing · About · Contact | "Early access" pill | "Log in" | "Request access" (or "Open PerfX" when signed in). Mobile: "Menu".
- **`/` landing:**
  - Hero "Predict ad performance before you spend." with buttons "Request access" and "Book a technical demo →", next to an animated globe of shoppers.
  - Stat strip: 8 datasets · 48 attributes · 400 agents · 1:1.
  - Backed by Digimuse, with a logo marquee.
  - Sample output console.
  - 5-stage engine pipeline.
  - Segment heatmap with Stop / Click / Would buy toggles.
  - Accuracy chart.
  - Budget calculator slider.
  - Trust strip.
  - Final CTA.
- **`/about`:** Today vs With PerfX, four rules, roadmap, "Talk to us".
- **`/pricing`:** Pilot / Growth ("Most brands") / Agency, all priced "Custom", plus an FAQ.
- **`/contact`:** form (name, email, company, role, topic, ad spend, message) with a "Send" button.
- **`/early-access`:** letter-of-intent form.
  - Brand / agency / freelancer, an email OTP "Send code" button, an optional back-test, and consent checkboxes.
  - A typed signature, then the "Sign up for early access" button.
- **`/privacy`:** seven plain-English cards.
- **Footer:** Product / Company / Resources / Get started columns.

## Auth
- **`/login`:** "Email me a code" → 6-digit code → "Log in". Optional "Continue with Google". Also "Send a new code" and "← Use a different email".
- **`/signup`:** request-access form (invite only).
- **`/welcome`:** "I'm a brand" / "I'm an agency" (/ "PerfX master" for admins), brand name, then "Continue".
- **`/share/[token]`:** public read-only result with a "Download PDF" button.

## Logged-in app
- **Sidebar:** Home · Discovery · Simulations · Ad Creative · Deploy · Reports · Ledger · Brand · Settings · (Admin console). Agencies also get a brand switcher. A user card at the bottom has a sign-out button.
- **Top bar:** page title on the left, "+ New simulation" on the right.

**Home**
- Hero with "Test new ads" and either "Watch “run” · x%" or "See who you sell to".
- Stat cards: Running now / Waiting for review / Live micro-tests / Prediction accuracy.
- Live run card or "Start a simulation", and a "Finish setup" checklist.
- Recent simulations table.

**Simulations**
- List of runs.
- New-simulation wizard, 6 steps:
  1. Goal
  2. Ads
  3. Audience: campaign type, age, gender, location, sector, interests
  4. Placement and timing
  5. Auto / Quick / Deep
  6. Ready to run
- **Run page while running:**
  - Stage pills, the persona swarm with counters, and the "What people are saying" feed.
  - Progress card.
  - Live leaderboard (after the blind pick).
  - Pause / Resume / Stop and see results / Cancel run.
- **Blind pick:** "Lock my pick" or "Skip".
- **Run page when done:**
  - Header buttons: Brief from winner · Plan micro-test · Run again · Detailed report · Download PDF · Rename.
  - Report tiles, key takeaways, and the funnel table.
  - Your pick vs the audience's pick, stage winners, and the ranked grid.
  - Detailed table, "Ask the audience", and the share link.
- Detailed report page and creative brief page.

**Other pages**
- **Ad Creative:** library, upload modal (drag and drop), creative detail page, and Studio (new ads from the winner).
- **Deploy:** micro-test plans and detail.
- **Discovery:** past performance, by creative type, ideas to test, category benchmarks.
- **Ledger:** predictions vs real results.
- **Reports:** list of reports.
- **Brand** tabs: Profile · Ideal customer · Competitors · Data & connections · Consent & data rights.
- **Settings:** team, roles, API keys.
- **Admin console** (team only): Overview, Accuracy, Run monitor, Back-test, Population, Versions, Access, Demo brand, Website requests, Letters of intent.

## Look and feel
- Dark only. Geist Sans / Mono. Glass cards. Violet primary button.
- Colours carry meaning: cyan = stopped, violet = clicked, lime = would buy.
- Gradient text on one key phrase per headline. GSAP fade-ups. Print-friendly results.
