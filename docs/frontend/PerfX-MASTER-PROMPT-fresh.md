# MASTER PROMPT: design and build the PerfX front end from scratch

You are a senior product designer and front-end engineer. Design and build a **completely fresh** front end for **PerfX**: the public website, login and onboarding, the logged-in app and the admin console. Choose your own visual identity: colours, typography, layout, components, illustration and motion. Nothing about the current look is given on purpose; don't try to imitate an existing style.

What follows the prompt is the **functional spec**: every page, section, button, form field (with all its options), table, state and permission rule the product has today. Your version must include all of it, with the same behaviour. You may reorganise layouts, merge or split screens, rename labels for clarity and improve flows. Do not drop a feature or invent backend features. List every rename or merge in your notes.

## What PerfX is
PerfX predicts which Meta (Instagram / Facebook) ad will win **before** a brand spends money.
- It builds an audience of simulated Indian shoppers ("persona twins") that match the brand's target customer.
- Each simulated person sees each ad in their feed. They react (stop scrolling → keep watching → click → add to cart → buy) and say why in their own words.
- PerfX ranks the ads with confidence ranges, explains why the winner won, and suggests what to fix.
- A small real-money "micro-test" then confirms the winner, and a ledger tracks predictions against real results to prove accuracy over time.

## Who uses it
- **Brands:** Founder / CMO, Performance marketer, Creative / brand lead.
- **Agencies:** Agency strategist, running many client brands from one workspace.
- **PerfX team:** internal admins, who get an Admin console and some team-only details.

Permissions differ by role (see the spec). Hide actions a person can't take.

## The core journey (design around this)
1. Set up the brand: profile, ideal customer, competitors, data consent, optional past ad results.
2. Upload ads (images and posters now; video too).
3. Start a simulation using the 6-step wizard: goal, ads, audience, placement and timing, depth (Auto / Quick / Deep, with the cost shown), then review and run.
4. **Watch it live.** Build this as the signature screen of the product:
   - The audience appears, and people react to the ads in real time.
   - Live counters show how many reacted, stopped, clicked and would buy.
   - A quote feed shows what people are saying.
   - A live leaderboard of the ads appears once the user has made a blind pick.
   - The user can Pause, Resume, Stop and see results, or Cancel the run.
5. **Blind pick.** Before seeing any score, the user picks the ad they think will win, or skips. This is PerfX's core proof that it beats gut instinct, so make it feel deliberate, not like a hurdle.
6. **Results.**
   - Show:
     - Key takeaways and the funnel per ad (saw → stopped → watched → clicked → cart → buy).
     - "Your pick vs the audience's pick" and the stage winners (best hook, hold, click, converter).
     - The ranked ads: score, range, "wins X% of re-runs", confidence, and "Too close to call" when relevant.
     - Detailed numbers, and "Ask the audience" (up to 5 follow-up questions).
   - Let the user: share a read-only link, download a PDF, rename the run, run it again, get a creative brief from the winner, plan a micro-test, and open the detailed report.
7. **Act.** Use Studio to make new ads from the winner's brief. Use Deploy to plan micro-tests. Track accuracy in the Ledger, see Reports, and use Discovery to learn who buys.

## Principles
- **Honesty is a feature.** Every score shows its range and how sure PerfX is. "Too close to call", "Too early to call" and "simulated predictions, not live results" must be clear, never buried.
- **Indian context:** ₹ and lakh, Tier 1/2/3 cities, Hinglish in quotes, mid-range Android phones.
- **Plain English.** Short sentences, no jargon on user-facing screens. Admin screens can be denser.
- **Accessible:** WCAG AA, fully usable by keyboard, respects reduced motion, and meaning never carried by colour alone.
- **Responsive:** desktop first for the app. The public site, the live run screen and results must work well on mobile.
- **Print:** results and reports must print cleanly to PDF.
- Every screen designed with its empty, loading, error, running or paused, success and permission-limited states.

## Tech (if you write code)
- Next.js App Router with React, Tailwind CSS, TypeScript.
- Data comes from an existing Supabase backend and existing server actions. Build the UI against the props, fields and actions described in the spec, and mock data where needed.

## Deliverables
1. The core journey restated in 5 lines, then a short design rationale (1 page).
2. Your design system: tokens, type scale, spacing, and components with all their states.
3. Screens, in this priority order:
   1. Live run
   2. Blind pick and results
   3. New simulation wizard
   4. App home
   5. Public home page (landing)
   6. Creative library, upload and Studio
   7. Brand
   8. Simulations list, report and brief
   9. Deploy, Discovery, Ledger, Reports, Settings
   10. Auth and onboarding
   11. Rest of the public site
   12. Admin console
4. Notes: everything you renamed, merged or moved, plus suggestions for anything confusing or redundant in the spec.

---

# FUNCTIONAL SPEC (everything the product has today)
# PerfX functional spec

What every screen in PerfX does, for a designer starting a new front end. It lists routes, sections in order, copy, buttons, fields, options, states and permissions. It says nothing about how anything looks.

Conventions:
- Quoted text is the exact copy in the product today.
- `{x}` is a dynamic value.
- "→" means "goes to" (for links) or "does" (for actions).
- "Shown if …" gives the condition for an element to appear.
- A "pending label" is the text a button shows while its action is running. While pending, the button is locked.

---

## A. Global

### A1. Product in one line
PerfX shows a brand's ad options to a simulated audience of Indian consumers ("people" or "shoppers"). Each person scrolls a feed and stops, watches, clicks or says they would buy. PerfX then ranks the ads, says how sure it is, and explains why. Predictions are later checked against real Meta results in an accuracy ledger.

### A2. Workspaces and brands
- **Workspace kinds:**
  - **Brand**: one brand.
  - **Agency**: many client brands.
  - **Master**: PerfX admins only. It holds real brands and the demo brand together.
- A workspace holds one or more **brands**. The logged-in app always works on one selected brand.
- Every user has a **role** in their workspace. Separately, a user can be a **PerfX admin** (internal team).

### A3. Roles and permissions
Roles: "Founder / CMO", "Performance marketer", "Creative / brand lead", "Agency strategist".

PerfX admins pass every permission check, so they see every role-gated button.

| Permission (what it unlocks) | Founder / CMO | Performance marketer | Creative / brand lead | Agency strategist |
|---|---|---|---|---|
| manage_team (invite, change roles, remove members) | yes | – | – | – |
| consent (give or withdraw data consent) | yes | – | – | – |
| delete_data (delete past-ad data, delete brand) | yes | – | – | – |
| api_keys (Score API; currently hidden) | yes | – | – | yes |
| edit_brand (brand profile, ideal customer, competitors) | yes | yes | – | yes |
| upload_past_ads (import CSV or pull from Meta) | yes | yes | – | yes |
| run_simulations (start, rename, pause, resume, stop, cancel, run again) | yes | yes | – | yes |
| approve (approve ads after a simulation) | yes | yes | – | yes |
| deploy (Meta connect, test plans, build or launch, enter results) | yes | yes | – | yes |
| ledger_edit (edit ledger entries) | yes | yes | – | yes |
| ask_audience (follow-up questions) | yes | yes | – | yes |
| share_results (create or revoke share links) | yes | yes | – | yes |
| creatives (upload and manage creatives) | yes | yes | yes | yes |
| blind_pick (make or skip the blind pick) | yes | yes | yes | yes |
| studio (variations, Studio briefs) | yes | yes | yes | yes |

### A4. Redirects and access rules
| Situation | Result |
|---|---|
| Signed-in user opens `/login` or `/signup` | → `/home` |
| Signed-in user with no workspace opens any app page | → `/welcome` |
| User who already has a workspace opens `/welcome` | → `/home` |
| App page that needs a brand, but the workspace has no brand | → `/brand?new=1` |
| Non-admin opens `/admin` or `/admin/backtest/{id}` | → `/home` |
| `/simulations/{id}/report` when the run isn't finished, has no blind pick, or has no results | → `/simulations/{id}` |
| `/simulations/{id}/brief` with no blind pick made | → back to the simulation |
| `/share/{token}` with an invalid token, an unfinished simulation, or an expired link | 404 |
| After login | → the `?next=` value if given, else `/home` |

### A5. Simulation statuses (internal → what users see)
Internal statuses:
- **preparing**, **running**, **aggregating**, **diagnosing**: grouped as "running".
- **paused**
- **done**, **capped**: grouped as "finished". Capped means it stopped at the cost cap with partial results.
- **failed**
- **cancelled**

**Status badge in lists** (first match wins):

| Badge | When |
|---|---|
| "Running" | preparing / running / aggregating / diagnosing |
| "Your pick needed" | finished, blind pick not made yet |
| "Approve ads" | finished, blind pick made, not approved yet (Home list only) |
| "Stopped" | failed |
| "Cancelled" | cancelled (Simulations list) |
| "Paused" | paused (Simulations list) |
| "Ready" | anything else (finished and reviewed) |

On the simulation page itself, the header badge shows the raw status. Its meaning differs for done, capped, failed and everything else.

### A6. Goals
| Goal | Description | Notes |
|---|---|---|
| "Pick the winner" | "Rank your ads and find the one to back with budget." | default |
| "Test an angle" | "Which message or hook pulls the most attention." | default when started from an idea |
| "Test an offer" | "% off vs free gift vs COD: which makes people buy." | |
| "Get leads (Lead Ads)" | "For Meta Lead Ads (instant form): which ad gets people to share their name and phone number." | tagged "New"; for this goal, "Would buy" is renamed "Would sign up" and "Buy intent" becomes "Form fill" |
| "Back-test (admin)" | internal only | |

### A7. Presets (run size, "Depth")
| Preset | Description |
|---|---|
| "Auto" (default) | "Starts with 200 people and adds more until the winner is clear (up to 1,000). Recommended." |
| "Quick" | "A fast first look at how your customers react." |
| "Deep" | "Each person reacts twice and we average, for a steadier ranking. Takes longer." |

Time estimates:
- Deep: "About 10–15 minutes"
- Others: "About 5–8 minutes"

### A8. Campaign types (audience step and back-test)
| Type | Description |
|---|---|
| "Prospecting" (default) | "New customers who haven't engaged with the brand." |
| "Retargeting" | "Site visitors, cart drops, video viewers, page engagers." |
| "Retention / repeat purchase" | "Past buyers, plus some engaged people." |
| "Advantage+ sales" | "Meta mixes new and existing people on its own." |
| "Launch / awareness" | "Brand-new product or brand; everyone is new." |

### A9. Reaction states (one per simulated person per ad)
- **waiting**: not reached yet
- **scrolled past**
- **stopped**: stopped scrolling
- **clicked**
- **would buy**: "would sign up" for the leads goal

Funnel stages used in scores: Stop, Hold (or Watch), Click, Cart, Buy (Buy intent, or Form fill for leads).

### A10. Confidence and win-chance terms
| Term | Meaning |
|---|---|
| "Win chance" / "wins {x}% of re-runs" | The share of 400 re-draws of the audience in which the ad comes first. |
| "Too close to call" | The winner comes first in fewer than 80% of the 400 re-draws. |
| Confidence | "high", "medium" or "low", based on how tight the score range is. |
| "How sure" (Reports) | "clear" at 95% or more; "likely" at 80% or more; "close race" below that; "not enough" when there's too little signal. |
| "No clear winner" | Too few people stopped for any ad. |

### A11. Creative statuses
"draft", "simulated", "live", "winner", "competitor". A competitor creative is shown as "Competitor · {brand}".

### A12. Formats used everywhere
- Percentages look like "12.3%". Empty values show "–".
- Rupees use Indian grouping: "₹1,23,456".
- Dates look like "9 Dec 2026".
- Scores are 0–100. Below 20 they show one decimal.

### A13. Shared UI patterns (functional only)
- **Demo banner** (on demo-brand simulations): "Simulated predictions, still being checked against live results. Use them to shortlist ads, then confirm the winner with a small live test."
- **Inline banners** come in three meanings:
  - success
  - warning, usually with a bold first sentence
  - error
- **Empty states** have a title, a line of text and an optional action button.
- **Tabs** are links: each tab has its own URL and can show a count.
- **"Detailed report" button**: goes to `/simulations/{id}/report`. It comes in small and medium sizes.
- **"Download PDF" button**: opens the browser print dialog. The print layout hides sharing, approval and other interactive panels.

---

## B. Public website

Covers `/`, `/about`, `/pricing`, `/contact`, `/early-access` and `/privacy`. The site title is "PerfX", with the description "Predict which ads will win for your brand before you spend."

Sections and key elements fade in as you scroll. Animations are off when the user has reduced motion turned on.

### B1. Site header (every public page)
- **Logo** → `/` (accessible label "PerfX home").
- **Nav links:**
  - "Engine" → `/#how`
  - "Audience intelligence" → `/#india`
  - "Pricing" → `/pricing`
  - "About" → `/about`
  - "Contact" → `/contact`
- **Right side:**
  - "Early access" pill (with a live-dot marker) → `/early-access`.
  - If signed in: "Open PerfX" → `/home`.
  - If not signed in: "Log in" → `/login`, and "Request access" (primary) → `/signup`.
- **Mobile:** a "Menu" button opens a dropdown with the 5 nav links, then "Early access", then "Log in" (if not signed in).
- The header stays at the top of the page while scrolling.

### B2. Site footer
- **Column 1:** logo and the blurb "Know which ad wins before you spend. Tested on a simulated Indian audience, checked against real results."
- **Product:**
  - "Engine" → `/#how`
  - "Audience intelligence" → `/#india`
  - "Accuracy" → `/#proof`
  - "Budget" → `/#savings`
- **Company:**
  - "About" → `/about`
  - "Pricing" → `/pricing`
  - "Contact" → `/contact`
- **Resources:** "Privacy and data" → `/privacy`
- **Get started:**
  - "Early access" → `/early-access`
  - "Request access" → `/signup`
  - "Log in" → `/login`
  - "Book a demo" → `/contact`
- **Bottom bar:**
  - "© {year} PerfX"
  - "Invite-only early access. Predictions are estimates, shown with their confidence."
  - "Privacy" → `/privacy`

Public section pattern: an eyebrow label, a title and a lede, then the content.

---

### B3. `/` — Landing page (public home)
- **Page title:** "PerfX · Predict ad performance before you spend"
- **Meta description:** "Synthetic Indian consumers built from India's own data. Test creatives, offers and language on your exact buyer. Fund only the winners."

Sections, top to bottom:

#### 1. Hero
- **Pill:** "Audience simulation engine · India" (with a live-dot marker)
- **H1:** "Predict ad performance **before you spend.**" The last phrase is emphasised.
- **Subhead:** "Synthetic Indian consumers, built from India's own data and checked against real results. Test creatives, offers and language on your exact buyer, then fund only the winners."
- **Buttons:**
  - "Request access" (primary) → `/signup`
  - "Book a technical demo →" (secondary) → `/contact`
- **Visual: "people globe"**. A rotating globe of dots representing simulated shoppers, captioned "Simulated shoppers · sample".
  - Reaction cards pop up for named sample people in the form "{Name}, {age}, {city}, {reaction}". Reactions are stopped, clicked or would buy; each type is visually distinct.
  - The 22 sample people:

| Name | Age | City | Reaction |
|---|---|---|---|
| Ananya | 27 | Pune | clicked |
| Rohit | 31 | Mumbai | stopped |
| Sneha | 24 | Indore | would buy |
| Imran | 29 | Lucknow | clicked |
| Kavya | 34 | Hubballi | stopped |
| Manoj | 26 | Bhilwara | would buy |
| Pooja | 22 | Nashik | stopped |
| Ravi | 38 | Patna | clicked |
| Meera | 30 | Kochi | would buy |
| Arjun | 25 | Jaipur | stopped |
| Fatima | 28 | Hyderabad | clicked |
| Vikram | 41 | Ludhiana | would buy |
| Divya | 23 | Coimbatore | clicked |
| Karan | 33 | Surat | stopped |
| Ishita | 26 | Kolkata | would buy |
| Suresh | 45 | Madurai | stopped |
| Neha | 29 | Bhopal | clicked |
| Aman | 21 | Ranchi | would buy |
| Lakshmi | 36 | Vizag | clicked |
| Tanvir | 27 | Guwahati | stopped |
| Riya | 24 | Chandigarh | would buy |
| Gopal | 39 | Raipur | clicked |

  - The globe pauses when off screen and shows one still frame under reduced motion.

#### 2. Spec strip (four stats)
| Number | Caption |
|---|---|
| "8" | "public India datasets" |
| "48" | "attributes per agent" |
| "400" | "agents per test" |
| "1:1" | "agent per model call" |

#### 3. Backed by Digimuse (`#backed-by`)
- Eyebrow: "Backed by"
- Digimuse logo → https://www.digimuse.in (new tab)
- Copy: "Brand experience of Digimuse across 100+ brands in India and globally."
- **Logo marquee:** two rows scrolling in opposite directions. They pause on hover.
- The 22 logos: Amazon, Godrej, Schneider Electric, Emaar, MuscleBlaze, Sattva, Rapido, Casagrand, City Centre, Migrate World, The Haus, Sneha Fresh Chicken, DLF, Purplle, Wint Wealth, Renee, BlazeMaster, Umego, Wellme Pipes, Soulbite, Wellness Chaupaal, AMS BridgeBlue.

#### 4. The output (`#output`)
- **Eyebrow:** "The output"
- **Title:** "A ranked answer, not a hunch."
- **Lede:** "Every ad scored on your exact buyer, with how sure we are."
- **Interactive sample: a mock app window** titled "perfx / prediction", tagged "Sample output".
  - **Segment toggles** (one active at a time): "All buyers" (default), "Tier 2 · women 25–34", "Metro · men 18–34".
  - **Table columns:** "#", "Variant", "Pred. CTR · 80% band", "Conf".
  - Each row shows a range bar from the low to the high CTR on a 0–3.5% axis. The #1 row is highlighted as the winner.
  - Confidence values are High, Med or Low, each visually distinct.

  All buyers (n=400; "winner beats #2 in 86% of draws"):

  | # | Variant | Band | Conf |
  |---|---|---|---|
  | 1 | V3 Reel · free gift | 1.9–2.6 | High |
  | 2 | V1 Static · 20% off | 1.4–2.0 | Med |
  | 3 | V4 Reel · founder | 1.1–1.7 | Med |
  | 4 | V2 Carousel · premium | 0.6–1.1 | High |

  Tier 2 · women 25–34 (n=120; 91%):

  | # | Variant | Band | Conf |
  |---|---|---|---|
  | 1 | V3 Reel · free gift | 2.4–3.3 | High |
  | 2 | V1 Static · 20% off | 1.6–2.3 | Med |
  | 3 | V2 Carousel · premium | 0.5–0.9 | Med |
  | 4 | V4 Reel · founder | 0.4–0.9 | Low |

  Metro · men 18–34 (n=140; 74%):

  | # | Variant | Band | Conf |
  |---|---|---|---|
  | 1 | V4 Reel · founder | 1.8–2.5 | Med |
  | 2 | V2 Carousel · premium | 1.3–1.9 | Med |
  | 3 | V3 Reel · free gift | 1.2–1.7 | High |
  | 4 | V1 Static · 20% off | 0.7–1.2 | High |

  - **Footnote:** "n={n} agents · winner beats #2 in {86|91|74}% of draws"
  - **Side panel "Population":** a mini globe plus these rows:

    | Row | Value |
    |---|---|
    | tier mix | national |
    | age·gender | ad platform |
    | income | national |
    | work | national |

#### 5. The engine (`#how`)
- **Eyebrow:** "The engine"
- **Title:** "Five stages from raw data to a funding decision."
- **Lede:** "Built on India's own data. Anchored to real outcomes."
- **Interactive pipeline:** five clickable stage tiles with a progress line between them.
  - Stages advance automatically every few seconds until the user clicks one.
  - A detail panel shows "stage 0N", the stage title and its bullet specs.

| Stage | Subtitle | Specs |
|---|---|---|
| 01 Data layer | India's public record | National population data · 100+ cities; City tiers, towns and villages; Internet adoption by region; Income, work and price statistics; Ad-platform audience mix |
| 02 Population builder | Synthetic Indian buyers | Hard facts sampled from real distributions; 48-attribute profile per agent; Consistency checks on every agent; Near-duplicates rejected (cosine > 0.93); Segment-balanced to the real mix |
| 03 Simulation | Agents meet your ads | Feed exposure per agent; Scroll · stop · click · would-buy; Stated reason for every reaction; Each agent judged independently; Your exact buyer, not 'India' |
| 04 Calibration | Learning from live pilots | Simulated scores + ad features; Joined with real Meta results; Per-brand and category priors; Learns from every closed campaign |
| 05 Decision | What to fund | Ranked variants with confidence bands; Winner by segment; Why it wins, why others lose; Risk flags before spend |

#### 6. Audience intelligence (`#india`)
- **Eyebrow:** "Audience intelligence"
- **Title:** "Know which ad wins, and for whom."
- **Lede:** "One creative rarely wins everywhere. See every segment's response before a rupee goes live."
- **Interactive heatmap**, tagged "Sample output".
  - **Metric toggles:** "Stop %", "Click %", "Would buy %". Default is Would buy.
  - Cell intensity follows the value. The best cell in each row is marked.
  - Hover caption: "{variant} → {segment}: X% {metric}". Default hover is Tier 2 · F 25–34 × V3. Legend: "● best variant per segment".

  Columns: V1 Static · 20% off | V2 Carousel · premium | V3 Reel · free gift | V4 Reel · founder

  | Segment | Stop % | Click % | Would buy % |
  |---|---|---|---|
  | Metro · M 18–24 | 34 / 41 / 38 / 46 | 7 / 10 / 9 / 13 | 2.1 / 3.4 / 2.9 / 3.8 |
  | Metro · F 25–34 | 29 / 44 / 47 / 39 | 6 / 11 / 13 / 9 | 1.8 / 3.9 / 4.6 / 2.7 |
  | Tier 2 · F 25–34 | 36 / 22 / 58 / 25 | 9 / 4 / 17 / 5 | 3.0 / 1.1 / 6.2 / 1.2 |
  | Tier 2 · M 25–34 | 41 / 24 / 49 / 31 | 10 / 5 / 12 / 7 | 3.4 / 1.4 / 4.1 / 1.9 |
  | Tier 3 · M 18–34 | 45 / 18 / 52 / 27 | 12 / 3 / 13 / 6 | 4.2 / 0.7 / 4.4 / 1.5 |
  | Rural · M 18–34 | 48 / 14 / 44 / 21 | 13 / 2 / 10 / 4 | 4.6 / 0.4 / 3.1 / 0.9 |

#### 7. Accuracy (`#proof`)
- **Eyebrow:** "Accuracy"
- **H2:** "Every prediction carries a band. Every band gets checked."
- **Numbered list:**
  - "01 Logged before launch, with confidence"
  - "02 Compared with real Meta results"
  - "03 Misses recalibrate the model"
- **Chart:** a scatter titled "Predicted vs actual CTR %", tagged "Illustrative". Each point is a predicted band plus the actual value, and hits are distinguished from misses.
  - Legend: "actual inside band", "miss, logged and learned from". Axis label: "predicted".
  - Data (predicted, band, actual): 1.6 (1.2–2.0) 1.75; 2.3 (1.8–2.8) 2.05; 0.9 (0.6–1.2) 0.82; 3.1 (2.5–3.7) 3.4; **1.2 (0.9–1.6) 1.9 = miss**; 2.7 (2.2–3.2) 2.6; 1.9 (1.5–2.4) 2.1; 0.7 (0.4–1.0) 0.66.

#### 8. Budget (`#savings`)
- **Eyebrow:** "Budget"
- **Title:** "Stop paying Meta to learn what you could know first."
- **Interactive calculator:**
  - **Slider:** "Your monthly Meta spend", ₹1–100 lakh, default 10, shown as "₹{n} L".
  - **Stat:** "26%" with "of ad budgets is lost on ads that don't work, marketers admit".
  - **Output:**
    - Label "Lost on bad ads"
    - Big figure = spend × 26% per month. Formatted as ₹x.x L, ₹x.xx Cr, or plain ₹ when under a lakh. The default shows ₹2.6 L.
    - "per month · {yearly figure} a year"
    - "Benchmark: global survey of 1,000 marketers."

#### 9. Trust strip (four cells)
| Title | Text |
|---|---|
| "DPDP-aligned" | "Consent recorded per brand" |
| "Encrypted" | "In transit and at rest" |
| "Isolated" | "Workspaces walled off in the database" |
| "Yours" | "Never sold, never used to train public models" |

#### 10. Final call to action
- **H2:** "Fund the winners. Skip the rest."
- **Sub:** "Invite-only · onboarding Indian brands and agencies"
- **Buttons:**
  - "Request access" (primary) → `/signup`
  - "Book a technical demo →" → `/contact`

---

### B4. `/about`
- **Page title:** "About · PerfX"
- **Description:** "We're building the most accurate model of the Indian consumer, starting with ads."

1. **Hero**
   - Eyebrow "About PerfX"
   - H1 "The most accurate model of the **Indian consumer.**"
   - Sub "Starting with one question: which ad will win?"
2. **Comparison card**
   - Left: "Today" / "Guess, then pay Meta to learn."
   - Right: "With PerfX" / "Test first. Fund only winners."
3. **"What we believe" / "Four rules."** (four cards)
   - "01 Show the score" / "Wins and misses, logged."
   - "02 India first" / "Built from India's own data."
   - "03 Your data is yours" / "Consent first. Never sold."
   - "04 Honest confidence" / "Every answer says how sure."
4. **"Where we're going" / "Ads first. Then all of India."** (three roadmap cards)
   - "01 · Now" / "Meta ads"
   - "02 · Next" / "Google · YouTube · pricing tests"
   - "03 · Later" / "Consumer research on India"
   - Then the button "Talk to us" → `/contact`, next to the text "Built in Bengaluru".

---

### B5. `/pricing`
- **Page title:** "Pricing · PerfX"
- **Description:** "Early-access plans for Indian brands and agencies."

1. **Hero**
   - Eyebrow "Pricing"
   - H1 "Pay for **winners.**"
   - Sub "Invite-only early access. We set each plan up with you."
2. **Three plan cards.** Every price reads "Custom", with the sub-line "Connect with us for a quote". Features are a ticked list.

| Plan | Tagline | Features | Button |
|---|---|---|---|
| Pilot | "Try it on real campaigns" | "Live ad tests", "Ranked reports + why", "Checked vs real results", "Set up with our team" | "Apply for a pilot" → `/early-access?backtest=1` |
| Growth (highlighted, badge "Most brands") | "New ads every week" | "Everything in Pilot", "Monthly test runs", "Winning ads made for you", "Your accuracy record" | "Get a quote" (primary) → `/contact?topic=growth` |
| Agency | "Run many brands" | "Many brands, one place", "Team seats", "Client-ready reports", "Priority support" | "Get a quote" → `/contact?topic=agency` |

3. **"Pricing FAQ" / "Before you ask."** An accordion; each item expands and collapses.
   - "Why no prices?" → "Every brand is different. Tell us your ad spend and goals, and we will send a quote."
   - "Can I sign up myself?" → "Invite-only for now. Request access." (plain text, not a link)
   - "Do I need to connect Meta?" → "Optional. It lets us learn from your past ads."

---

### B6. `/contact`
- **Page title:** "Contact · PerfX"
- **Description:** "Book a demo, apply for a pilot or ask us anything."
- `?topic=` preselects the topic dropdown.

**Left column**
- Eyebrow "Contact"
- H1 "Test your **next ads.**"
- Sub "Demo, pilot or a question. A real person replies."
- Three items:
  - "**Technical demo** · your ads, tested live"
  - "**Pilot** · real campaigns, real results"
  - "**Agencies** · all your brands, one place"

**Right column: form**

| Label | Type | Required | Placeholder / default |
|---|---|---|---|
| "Your name" | text, max 120 | yes | |
| "Work email" | email | yes | "you@brand.com" |
| "Company or brand" | text | no | |
| "Your role" | text | no | "Founder, growth lead, agency…" |
| "What can we help with?" | select | yes | default "Book a demo", or the `?topic` value |
| "Monthly Meta ad spend" | select | no | "Choose one" |
| "Anything we should know? (optional)" | textarea (4 rows) | no | |
| hidden spam trap | — | — | invisible to people |

- **Topic options:** "Book a demo" (demo), "Request access" (access), "Apply for a pilot" (pilot), "Growth plan" (growth), "Agency plan" (agency), "Something else" (other).
- **Spend options:** "Choose one" (blank), "Under ₹1 lakh / month", "₹1–5 lakh / month", "₹5–20 lakh / month", "₹20 lakh+ / month", "Not running ads yet".
- **Button:** "Send" (pending label "Sending…").
- **Footnote:** "We use these details only to reply to you. See Privacy and data." (not a link)
- **Error:** an inline error message.
- **Success:** the form is replaced by "Thanks, we've got it." / "A person from our team will reply to your email soon."

---

### B7. `/early-access`
- **Page title:** "Early access · PerfX"
- **Description:** "Sign up for PerfX early access with a short, non-binding letter of intent. Optionally back-test your previous ads."
- `?backtest=1` presets the back-test question to "yes". The older `?interest=backtest|pilot` and `?type=pilot` do the same.

**Left column**
- Eyebrow "Early access"
- H1 "Be one of our **first brands.**"
- Sub: "We're onboarding a small group of Indian brands and agencies. One short sign-up. Add a back-test on your previous ads if you like."
- Numbered steps:
  - "01 **Sign up** – Early access with a short, non-binding letter of intent."
  - "02 **Back-test (optional)** – We rank your previous ads without seeing results, then compare with what really happened."
  - "03 **Proof** – You get every result, misses included, in one accuracy report."
- Small print: "Your data stays yours. Shared only if you opt in, used only for your predictions and our accuracy, never shown to other brands. Withdraw anytime."

**Right column: form**
- **Heading:** "Early access / letter of intent"
- **Intro:** "Sign up for early access with a short, non-binding letter of intent. No pricing, no commitment."

Fields, in order:

| # | Label | Type / options | Required | Notes |
|---|---|---|---|---|
| 1 | "I'm signing up as" | select: "A brand" / "An agency (we run ads for brands)" / "An independent consultant / freelancer (I run ads for brands)" | yes | Changes later labels and fields |
| 2 | "Your full name" | text | yes | |
| 3 | "Work email" | email, placeholder "you@brand.com" | yes | Inline button: "Send code", then "Resend" once sent, "Sending…" while sending. Disabled until the email contains "@". Emails a 6-digit code. |
| 4 | Brand: "Brand name" / Agency: "Agency name" / Freelancer: "Your business name (or your own name)" | text | yes | |
| 5 | "Your role" | text, placeholder "Founder, growth lead, agency…" | yes | |
| 6 | "6-digit code (press Send code next to your email)" | numeric, exactly 6 digits, placeholder "123456" | yes | Status line under the field: "Code sent to {email}. Check your inbox (and spam)." or an error. If the email is changed after sending: warning "You changed your email. Press Send code again." |
| 7 | "Registered (legal) company name". Freelancer: "Registered company name (optional; leave blank if you work under your own name)" | text. Placeholder: brand "e.g. Brand Name Private Limited" / agency "e.g. Agency Name Private Limited" / freelancer "Leave blank to use your own name" | yes, except freelancer | |
| 8 | "Category" (agency: "Main category you serve") | select: "Choose one" (disabled), "Beauty & personal care", "Fashion & footwear", "Food & beverage", "Health & wellness", "Home & electronics", "Fintech / BFSI", "Edtech", "Real estate", "Other" | yes | |
| 9a | Agency or freelancer: "Brands / ad accounts you manage" | select: 1–5, 6–15, 16–50, 51–100, 100+ | yes | |
| 9b | Agency or freelancer: "Average monthly ad spend per account" | select: Under ₹1 lakh / month, ₹1–5 lakh / month, ₹5–20 lakh / month, ₹20 lakh+ / month | yes | |
| 9c | Brand: "Monthly Meta ad spend" | select: the 5 spend options from the contact form | yes | |
| 10 | "Website or Instagram" | text, placeholder "brand.com" | yes | |
| 11 | "Phone" | tel, placeholder "+91 98xxx xxxxx" | yes | |
| 12 | "Also run a back-test on our previous ads?" (agency/freelancer: "…on previous ads you ran?") | select: "No, just early access" / "Yes, back-test our previous ads" | | Preset by query |
| 13 | Only if back-test = yes: "How you'd share past ad data" | select: "Read-only access to our Meta ad account" (default) / "An export of past ad results" / "Decide on a call" | yes | |
| 14 | "Anything we should know? (optional)" | textarea, 3 rows | no | |
| 15 | "Your letter of intent (non-binding; pricing is discussed separately)" | read-only live preview of the letter | — | Updates as the user types |
| 16 | Consent checkboxes | see below | | |
| 17 | "Type your full name to sign" | text, placeholder = the typed name or "Your full name" | yes | Acts as an e-signature |
| — | hidden spam trap | | | |

**Letter of intent preview.** The text is generated live from the form:
- "Letter of Intent — PerfX early access — {company}"
- "Date: {today, IST}"
- "To: PerfX (a product of Digimuse Private Ltd), B-502, Vaswani Exquisite, ITPL Main Road, near Zuri Hotel, Bengaluru, Karnataka 560048. Attn: Srishiv Patro, Founder."
- "1. Interest." The wording depends on the signup type:
  - Brand: "{brand} is interested in early access to PerfX, which shows ad options to a simulated population of Indian consumers and predicts which will perform best before media is spent."
  - Agency: "…an agency managing {n brands / ad accounts}, is interested in early access to PerfX for its client brands…"
  - Freelancer: "…an independent consultant managing {n}, … This letter is signed in their own capacity, not on behalf of those brands…"
- "2. Scope." With back-test: "We would like to start with a back-test on our previous ads." (agency/freelancer: "…on previous ads we have run."). Without: "To be agreed together."
- "3. Commercials. Pricing will be discussed separately. Nothing in this letter commits either party to any fee."
- "4. Data and confidentiality. Any data we share is opt-in, kept confidential and used only for our predictions and PerfX's accuracy, in line with the Digital Personal Data Protection Act, 2023. No customer personal data is needed. We can withdraw at any time."
- "5. Non-binding. This letter only shows our interest in PerfX. It is not binding on either party and creates no obligation to buy or pay."
- "Signed for {brand} by {name}, {title} ({email})."

The {brand} in the letter is the legal name if given, else the company name, else (freelancer) their own name.

**Consent checkboxes**

| Key | Text | Required |
|---|---|---|
| privacy | "I agree that PerfX (a product of Digimuse Private Ltd) may store the details in this form to contact me about PerfX, as set out in the Privacy and data page." + link "Read it" → `/privacy` (new tab) | yes |
| authorised | Brand: "I am authorised to act for this brand on this form." / Agency: "I am authorised to act for this agency on this form, and will share a client's ad data only with that client's permission." / Freelancer: "I am signing in my own capacity, and will share a brand's ad data only with that brand's permission." | yes |
| ad_data (only with back-test) | "We opt in to share our past ad results (no customer personal data) with PerfX, used only for our back-test and to measure PerfX's accuracy. We can withdraw at any time by emailing contact@digimuse.in." | yes |
| updates | "Optional: send me occasional PerfX product updates. Unsubscribe anytime." | no |
| esign | "I agree that typing my name below is my electronic signature on this letter of intent." | yes |

- **Submit:** "Sign up for early access" (pending label "Sending…").
- **Success:**
  - "You're in. Thank you."
  - "Your email is confirmed and your letter of intent is signed." followed by "We'll reply soon to set up the back-test on your previous ads." (with back-test) or "We'll be in touch."
  - Plus " A copy of your letter is in your inbox." if the copy was emailed.
  - Link "← Back to the site" → `/`.

---

### B8. `/privacy`
- **Page title:** "Privacy and data · PerfX"
- **Description:** "What PerfX collects, why, and how it is protected."
- **Eyebrow:** "Privacy and data"
- **H1:** "Your data, **your rules.**"
- **Intro:** "A plain summary of how PerfX handles data today. We follow India's Digital Personal Data Protection Act: we collect only what the product needs, use it only for the reason we gave, and never sell it."
- **Seven cards:**
  - "Your account": "Your name, work email and company, so you can sign in and we can set up your workspace. Sign-in uses a one-time code sent to your email; we never store a password."
  - "Your brand and ads": "The brand details, ideal customer and ad creatives you add. They are used only to run simulations and reports for your brand, and only people in your workspace can see them."
  - "Meta connection (optional)": "If you connect your Meta ad account, we read your past ads and their results to learn what works for you. The access token is encrypted before it is stored, and you can disconnect at any time."
  - "Simulated shoppers": "The shoppers in a simulation are synthetic. They are built from public, aggregated Indian statistics, not from real individuals."
  - "AI processing": "Simulations call a large language model provider to generate shoppers' reactions. Your ads are sent only for that purpose; we do not let your data be used to train public models."
  - "Consent": "Before we use a brand's data, someone from the brand agrees to how it will be used. The agreement is recorded with its date and can be withdrawn."
  - "Contact form": "If you write to us, we keep what you send so we can reply. We don't add you to marketing lists without asking."
- **Security box:** "**Security.** All traffic is encrypted in transit and the database is encrypted at rest. Every workspace's data is walled off at the database level, so one brand can never read another's. To see, export or delete your data, use the contact page and we'll handle it." (no link)
- **Last line:** "Last updated 15 November 2026."

---

## C. Auth, onboarding and the share page

### C1. Auth layout (used by `/login` and `/signup`)
- **Left panel:** an animated people globe with person reaction cards.
  - Eyebrow "Know before you spend"
  - Statement "Test your ads on a simulated Indian audience before a rupee goes live."
- **Right panel:**
  - Logo (→ `/`) at the top
  - The form
  - At the bottom: "← Back to the site" → `/`

### C2. `/login`
- **Page title:** "Log in · PerfX". Signed-in users are redirected to `/home`.
- Login is passwordless with an email one-time code.
- `?email=` prefills the email field. `?next=` sets where to go after login (default `/home`).

**Step 1: email**
- H2 "Log in to PerfX"
- Sub "Use the work email you were invited with. We'll email you a one-time code, no password."
- Field "Work email" (email, required, placeholder "you@brand.com")
- Button "Email me a code" (pending label "Sending…")
- **Only when Google login is switched on:** an "or" divider and the button "Continue with Google".
- "PerfX is invite-only. No access yet? Request access (→ `/signup`) or book a demo (→ `/contact`)"
- "By continuing you agree to how we handle data under India's DPDP Act. See Privacy and data (→ `/privacy`)."

**Step 2: code**
- H2 "Check your email"
- "We sent a one-time code to **{email}**. Enter it below. It expires in a few minutes."
- Field "Code": numeric, max 10 characters, placeholder "123456".
- Button "Log in" (pending label "Checking…"). Disabled until 6 digits are entered.
- "Didn't get it? Check spam." with a text button "Send a new code".
  - It has a 45-second cooldown, shown as "Send a new code in {n}s".
  - After resending, a success notice: "New code sent. Use the code in the newest email."
- Text button "← Use a different email" returns to step 1.

**Link mode (when code login is switched off)**
- Text: "We sent a sign-in link to {email}. Open the email and click the link: you'll land back here, signed in. It expires in an hour."
- Then "Open it in this browser, on this device."
- The code entry is tucked behind "Got a code instead? Enter it here".

**Errors**

| Case | Message |
|---|---|
| Email has no access (warning) | "This email doesn't have access to PerfX yet. Request access." (link → `/signup?email={email}`) |
| Google account has no access | "That Google account doesn't have access to PerfX yet. Use the Google account with the email you were approved with, or request access." (→ `/signup`) |
| Rate limit | "Too many codes asked for. Wait a minute, then try again." |
| Bad code | "That code is wrong or has expired. Check the newest email, or send a new code." |
| Generic | "Something went wrong. Check the email address and try again." |
| Callback failed | "Sign-in didn't finish. Please try again." |
| Google unavailable | "Google sign-in isn't available right now. Use your email instead." |

**Unused "create account" mode** (built, but no route uses it)
- Title "Create your PerfX account", sub "Just your work email. We'll send a code, no password to remember."
- Extra fields "Your name" and "Company or brand".
- Verify button "Create account". Footer "Already have an account? Log in". Goes to `/welcome` afterwards.

### C3. `/signup` — Request access
- **Page title:** "Request access · PerfX". Signed-in users are redirected to `/home`.
- This is a request form; it does not create an account.
- H2 "Request access"
- Sub "PerfX is invite-only while we work closely with each brand. Tell us who you are and we'll set you up."
- **Fields:**
  - "Your name" (required)
  - "Work email" (email, required, placeholder "you@brand.com"; prefilled from `?email=`)
  - "Company or brand" (required)
  - "Monthly Meta ad spend" (select, optional: "Choose one" plus the 5 spend options)
  - Hidden spam trap
  - The request is filed with topic "access".
- **Button:** "Request access" (pending label "Sending…").
- **Footer:** "Already have access? Log in" → `/login`.
- **Success:**
  - H2 "Request received"
  - "Thanks. We'll review it and email you when your access is ready. Then you just log in with your work email."
  - Link "← Back to the site" → `/`.

### C4. `/welcome` — First-time onboarding (create workspace)
- Users who already have a workspace are redirected to `/home`.
- **H1:** "Welcome, {FirstName}. Let's set you up". The greeting only appears if the name is known.
- **Sub:** "Tell us who you are. You can add your team later."
- **Workspace type** (radio cards):

| Option | Description | Shown to |
|---|---|---|
| "PerfX master" (listed first) | "Your own space: real brands and the demo brand together." | admins only |
| "I'm a brand" (default) | "One brand, one simple view." | everyone |
| "I'm an agency" | "Run many client brands in one place." | everyone |

- **Field:** "Brand or agency name" (required, placeholder "e.g. Acme Foods"). Prefilled from the company given at signup; admins get "Srishiv · master".
- The creator's role is set to Founder / CMO automatically.
- **Button:** "Continue" (shows a spinner while pending). It creates the workspace and goes to the app.
- **Footnote:** "Joining a colleague? Ask them to add your email in Settings → Team, and you'll join automatically."

### C5. `/share/{token}` — Public read-only result
- **Page title:** "PerfX result". Not indexed by search engines.
- **Access:** the token must be 20–40 URL-safe characters, the simulation must be finished (done or capped), and the link must not have expired. Otherwise the page returns 404. No login is needed.
- **Top bar** (hidden in print):
  - Logo (not a link)
  - Pill "Shared report · read only"
  - "Link expires {date}"
- **Header:**
  - Eyebrow "{Brand} · simulated audience test"
  - H1: the simulation name
  - Meta line "{Goal label} · {n} ads · {date}"
  - Button "Download PDF" (print)
- **Demo banner** if the simulation is a demo.
- **Body blocks, in order:**
  1. **Audience summary:** "Campaign type", "Target", "Mix", "Audience". Audience-quality states: "Ready audience" / "Topped up" / "New audience · directional".
  2. **Pick comparison:** "Your blind pick" vs "The audience's pick", or "No clear winner".
  3. **Stage winners:** "Stage winners", with cards "Best hook", "Best hold", "Best click", "Best converter".
  4. **Scoring note:** "How to read this."
  5. **Ranked grid:** one card per ad, with markers "Winner", "Too close to call", "your pick", and "Overall score (0–100)".
  6. **Detail table:** "Detailed numbers", with columns Option, Score (range), Stop, Watch, Click (range), Cart, Buy.
  7. If follow-up questions exist: "Follow-up questions to the audience", with each question's "All answers".
  - These blocks work the same as on the simulation results page (see E4).
  - Persona profiles are not shown.
- **Footer:** "Simulated predictions, not live campaign results. Made with PerfX."

---

## D. Logged-in app shell

Wraps every logged-in page. Users without a workspace are sent to `/welcome`.

### D1. Sidebar (top to bottom)
1. **Logo** → `/home` (accessible label "PerfX home").
2. **Brand context.** Depends on the workspace kind:
   - **Brand workspace:** the label "Brand" and the brand name. Read-only.
   - **Agency or master workspace:**
     - A label with the workspace name: "Agency · {name}" or "Master · {name}".
     - A **brand switcher** (dropdown labelled "Brand", for screen readers). It lists every brand in the workspace, plus "+ Add a brand" (agency/master only; → `/brand?new=1`).
     - Choosing a brand switches the active brand immediately (no save button).
3. **Main navigation.** An item is active on an exact match or any child path.
   - "Home" → `/home`
   - "Discovery" → `/discovery`
   - "Simulations" → `/simulations`
   - "Ad Creative" → `/creative`
   - "Deploy" → `/deploy`
   - "Reports" → `/reports`
   - "Ledger" → `/ledger`
   - "Brand" → `/brand`
   - Pinned to the bottom: "Settings" → `/settings`
   - **Admin only:** "Admin console" → `/admin`, with the tag "team".
4. **User card:**
   - Avatar initial (first letter of the email)
   - Email
   - Role label
   - Icon button "Sign out" (accessible label and tooltip "Sign out"). It signs the user out.
- The sidebar is hidden in print.

### D2. Top bar
- **Left: page title**, chosen by path (first match wins):

| Path | Title |
|---|---|
| `/simulations/new` | "New simulation" |
| `/simulations…` | "Simulations" |
| `/creative/studio…` | "Studio" |
| `/creative…` | "Ad Creative" |
| `/discovery` | "Discovery" |
| `/deploy` | "Deploy" |
| `/reports` | "Reports" |
| `/ledger` | "Ledger" |
| `/brand` | "Brand" |
| `/settings` | "Settings" |
| `/admin` | "Admin console" |
| `/home` | "Home" |
| anything else | "PerfX" |

- **Right:** "+ New simulation" → `/simulations/new`. Shown if the user can run simulations and the current page is not `/simulations/new`.

### D3. Page loading state
- An animated globe of people with the pulsing text "Gathering your audience…".

---

## E. App pages

### E1. `/home` — Brand dashboard
**Purpose:** what's running, what needs review, setup progress and recent tests for the selected brand.

**No brand yet**
- Header: eyebrow "Welcome", title "Let's set up your first brand", subtitle "It takes about two minutes: name, category, who you sell to."
- Button "Add a brand" → `/brand?new=1`.

**Normal view, top to bottom**

**1. Page header**
- Eyebrow: today's date in IST, e.g. "Tuesday, 9 December".
- Title: the brand name.
- Subtitle: the non-zero parts of "{n} simulation(s) running", "{n} report(s) waiting for review" and "{n} live test(s)", joined with " · ".
- If all are zero: "Nothing waiting on you. Test a new set of ads when you're ready."

**2. Hero panel**
- Eyebrow: "{brand} · simulated Indian audience"
- Heading: "Know which ad wins **before you spend.**"
- Text: "Simulated shoppers scroll a real-looking feed, stop, watch, click and tell you why. You get a ranked report in minutes." (Some versions use "{N} simulated shoppers…".)
- **Buttons:**
  - "Test new ads" (primary) → `/simulations/new`. Shown if the user can run simulations.
  - If a run is live: "Watch “{live run name}” · {pct}%" (with a live indicator) → `/simulations/{id}`.
  - Otherwise: "See who you sell to" → `/discovery`.
- **Legend:** "Stopped scrolling", "Clicked", "Would buy".
- **Visual:** an ambient animated swarm of simulated people.

**3. Four stat cards**

| Label | Value | Sub-text |
|---|---|---|
| "Running now" | count of running sims | "{pct}% through “{name}”", or "No runs in progress" |
| "Waiting for review" | count | "Make your blind pick, then approve" |
| "Live micro-tests" | count | "Small real-money checks" |
| "Prediction accuracy" | "{x}%" once 10+ real predictions are checked; otherwise "Collecting" | "{n} predictions checked" / "Shown after 10 predictions are checked against real results" |

A fifth card, "Reports ready", exists in code but is switched off.

**4. Two-column row**
- **Left, when a run is live:** a large clickable card → `/simulations/{id}`.
  - Live indicator and label "Live"; on the right "{n} people" or "Building audience".
  - The run name and a progress bar.
  - Footer "Watch the audience react →" with "{pct}%".
- **Left, otherwise:** the card "Next step" with "Pick 2–30 ads and see which one your audience would stop, click and buy for." and the button "Start a simulation" → `/simulations/new` (if the user can run simulations).
- **Right: "Finish setup" checklist**
  - A counter "{done}/4" and a progress bar.
  - Done items show a tick and struck-through text; undone items are links:
    - "Give data consent" → `/brand`
    - "Import past ad results (CSV)" → `/brand`
    - "Upload your ads" → `/creative`
    - "Run your first simulation" → `/simulations/new`

**5. "Recent simulations"**
- Link "View all" → `/simulations`. Shows the latest 6; back-tests are excluded.
- **Columns:** "Name" (link → `/simulations/{id}`), "Status", "Audience's pick", "Win chance", "Date", plus an unlabelled action column.
- **Status:**
  - "Running"
  - "Approve ads": finished, pick made
  - "Your pick needed": finished, no pick yet
  - "Stopped"
  - "Ready"
- **Audience's pick:** "Hidden until you pick" / "No clear winner" / the winner's label / "–".
- **Win chance:** "{x}%" or "–".
- **Action column:** button "Report" → detailed report. Shown when the run is finished and the pick is made.
- **Empty:** "No simulations yet."

---

### E2. `/simulations` — All simulations
- **Header:**
  - Eyebrow: brand name
  - Title "Simulations"
  - Subtitle "Every test you've run and what the audience picked."
- **Tabs (with counts):**
  - "All" → `/simulations`
  - "Running" → `?f=running`
  - "Needs review" → `?f=review` (needs a pick, or finished with no approval)
  - "Ready" → `?f=ready`
- **Table columns:** "Simulation", "Goal", "Status", "Audience's pick", "Win chance", "People", "Date", "Report".
  - Simulation: the name (link → `/simulations/{id}`) with a sub-line "{n} ads · {preset}".
  - Goal: the goal label.
  - Status: "Running", "Your pick needed", "Stopped", "Cancelled", "Paused" or "Ready".
  - Audience's pick: "Hidden until you pick" / "No clear winner" / the label.
  - Report: button "Detailed report" when finished and the pick is made; else "–".
- Back-tests are excluded.
- **Empty, "All" tab:** "No simulations yet" / "Upload your ads first, then pick 2 to 30 to compare." with the button "Start one" → `/simulations/new` (if the user can run simulations).
- **Empty, other tabs:** "Nothing here" / "Try another filter."

---

### E3. `/simulations/new` — New simulation wizard
**Purpose:** a six-step wizard that starts a simulation. All six steps are one form; values from steps you skipped still submit.

**URL parameters**
- `?set={id}` preselects an ad set.
- `?hypothesis={id}` starts from a saved idea. It prefills the name and goal and changes the subtitle.
- `?error=` shows an error banner.

**Page frame**
- **Header:**
  - Eyebrow "Simulations", title "New simulation"
  - Subtitle "Testing the idea: {hypothesis}" (from an idea), else "Six quick steps. Your audience reacts in a few minutes."
- **Demo banner** (default text).
- **Error banner:** "**Couldn't start.** {error}"

**Layout:** step navigation, then the step panel, then a live summary.

**Step navigation**
- "Goal", "Ads", "Audience", "Context", "Run size", "Review".
- Each step shows whether it is current, done (✓) or upcoming. The user can jump to any step.

#### Step 1 — "What do you want to find out?"
- Sub: "This changes how we score: an offer test leans on buying, an angle test leans on attention."
- **"Name this test":** text, placeholder "e.g. Diwali creative test". Default "Test: {hypothesis}" when started from an idea.
- **Goal:** choose one card. Options and descriptions are in A6, with "New" on Get leads. Default "Pick the winner"; "Test an angle" when started from an idea.

#### Step 2 — "Which ads should compete?"
- Sub: "Pick 2–30 ads: whole sets, single ads, or both."
- **"Ad sets":** toggle chips "{set name} · {count}". `?set=` preselects one.
- **"Single ads":** a grid of selectable ad cards (thumbnail and name).
  - Marked "Not tagged yet" if the ad is untagged.
  - Selected cards show a ✓.
  - A selected competitor ad shows a "Competitor" chip.
  - **Under each selected card:**
    - If the ad was uploaded as a competitor's: "{Competitor}'s ad".
    - Otherwise: a checkbox "Competitor's ad", plus a select "Which competitor?" listing saved competitors (only if any exist).
  - Empty: "No ads yet. Upload them in Ad Creative first."
- **"Competitor benchmark" box** (shown when any selected ad is a competitor's):
  - "Brand for unlisted competitor ads": text, placeholder "e.g. Mamaearth".
    - If no competitors are saved, a link "Save competitors on the Brand page" → `/brand?tab=competitors`.
  - Checkbox, on by default: "**Fair comparison** (recommended): everyone is new to both brands, so your ads don't get a head start from people who already know you. Untick to keep your warm and past-buyer viewers."
  - Note: "Each competitor ad is shown as that brand's ad. The report adds “You vs them”."
- **Counter:** "{n} selected". If outside 2–30, it adds the warning " · pick between 2 and 30".

#### Step 3 — "Who should see them?"
- Sub: "Set it up like a Meta ad set. We draw matching people from the simulated Indian population."
- **"Campaign type":** choose one card. Options are in A8; default "Prospecting".
- **"Audience mix (%)":** three numbers, each 0–100. They reset to the campaign type's defaults whenever the type changes.
  - "Cold (never engaged)"
  - "Warm (visited / watched / carted)"
  - "Past buyers"
  - Helper text:
    - If the total isn't 100 (warning): "Adds up to {n}%; it will be scaled to 100%."
    - Always: "Repeat views for {type}: {a}% see the ad for the first time, {b}% for the 2nd, {c}% for the 3rd+ (fatigue applied). Starting guesses, to be replaced by your Meta numbers."
- **"Who you're selling to"**: the target fields. The same block appears on Brand → Ideal customer. It is prefilled from the brand's ideal customer.
  - Note: "Filled from your Brand page. Change it for this run only if needed."

| Field | Type | Options / limits |
|---|---|---|
| Customer type | two-way choice | "Consumers (B2C)" / "Businesses (B2B)" |
| "Age from" | number | 13–80, placeholder 18 |
| "Age to" | number | 13–90, placeholder 65 |
| "Gender" | checkboxes | "Women", "Men" |
| "City tier" | checkboxes | "T1", "T2", "T3", "Rural" |
| "Audience pool" (B2C only) | select | "General consumers" / "Real estate: people in the market for property" |
| "Sector (general pool: most people shop in this sector)" (B2C only) | select | "Auto: from your brand's category" (default), "No sector: the whole target", "Fashion & apparel", "Beauty & personal care", "FMCG & grocery", "Food & beverage", "Electronics & gadgets", "Home & kitchen", "Health & fitness", "Education & learning", "Finance & insurance", "Travel", "Auto & two-wheelers" |
| "Where they live (Meta location; comma-separated, blank = all India)" | text | placeholder "e.g. Jharkhand, Bengaluru, UAE, NRI" |
| "Role (any of)" (B2B only) | checkboxes | "Founder / owner", "Marketing head / CMO", "Performance marketing manager", "Brand manager", "Business head", "E-commerce / D2C manager", "Sales head" |
| "Company size by turnover (any of)" (B2B only) | checkboxes | "Micro (turnover up to ₹10 Cr)", "Small (₹10–100 Cr)", "Medium (₹100–500 Cr)", "Large (over ₹500 Cr)" |
| "Industry (any of)" (B2B only) | checkboxes | "D2C / consumer brand", "retail", "real estate", "fintech / NBFC", "education", "healthcare", "hospitality / F&B", "manufacturing", "SaaS / tech", "professional services" |
| "Interests (Meta categories; any of)" (B2C only) | checkboxes | "Business and industry", "Entertainment", "Family and relationships", "Fitness and wellness", "Food and drink", "Hobbies and activities", "Shopping and fashion", "Sports and outdoors", "Technology" |
| "Languages (comma-separated, any of)" (B2C only) | text | placeholder "e.g. Hindi, Tamil" |
| "Min household income (₹/month)" (B2C only) | number, step 5,000 | placeholder "e.g. 50000" |

- Footer: "PerfX builds an audience of people like your customer from Indian population data and shows them your ads in a simulated feed."

#### Step 4 — "Where and when will it run?"
- Sub: "Context changes behaviour: a Diwali feed is not a normal week."

| Field | Options | Default |
|---|---|---|
| "Placement" | "All placements (recommended)", "Instagram Reels", "Instagram Feed", "Instagram Stories", "Facebook Feed" | All placements |
| "Season" | "Normal week", "Festive (Diwali / Navratri)", "Big sale event", "Wedding season", "Salary week" | Normal week |
| "Brand familiarity" | "From brand profile", "New / little-known", "Known" | From brand profile |
| "Competing ads in the feed (optional)" | text, placeholder "e.g. Mamaearth, Minimalist" | |

#### Step 5 — "How sure do you need to be?"
- Sub: "More people means tighter ranges and higher confidence."
- Choose one preset card: "Auto" (default), "Quick" or "Deep". Descriptions are in A7.
- An admin field "Team only · AI cost cap for this run (₹)" exists in code but is switched off.

#### Step 6 — "Ready to run"
- Sub: "You'll make a blind pick on the next screen before you see the audience's ranking."
- **Four review tiles:**
  - "Test": the name, or "Untitled test"
  - "Goal"
  - "Ads": "{n} selected"
  - "Depth"
- **Blocked (error box)**, one of:
  - "Your role can view simulations but not start them."
  - "Give data consent on the Brand page before running simulations."
- **Wrong ad count (warning):** "Pick between 2 and 30 ads to run (you have {n}). Go to Ads". "Go to Ads" jumps to step 2.

**Panel footer**
- "Back": disabled on step 1.
- "Continue": steps 1–5.
- "Run simulation": last step only.
  - It is the special "go" action.
  - Disabled if the user can't run simulations or the ad count is invalid.
  - Shows a spinner while starting. When the run starts, the user lands on `/simulations/{id}`.

**Summary panel (live)**
- "Summary": "Goal", "Ads", "Depth".
- "Time": "About 10–15 minutes" (Deep) or "About 5–8 minutes", then "Runs in the background. Come back any time."
- "Expected AI cost" (once ads are selected):
  - "≈ ₹x" or "₹low–₹high"
  - Then "Stops at ₹{cap} ({n} ads × ₹40, min ₹500, max ₹2,000) and reports what it has. Estimate."
  - Open question: this shows AI cost to brand users, but the rest of the product hides cost from brands.

---

### E4. `/simulations/{id}` — One simulation
**Purpose:** a single run. It moves through these views:
1. A live view while running.
2. A blind-pick gate.
3. Results, follow-up questions, sharing and approval.

**Results are visible** only when the run is finished (done or capped) **and** the blind pick has been made or skipped.

#### Header
- Eyebrow link "← Simulations".
- Title: the run name.
- Subtitle: "{Goal} · {n} options · {preset} · {people} people · {date}", plus a status badge (raw status).
- **"Rename"** (if the user can run simulations): expands an inline form.
  - Name field, max 120 characters.
  - Button "Save name".

**Header actions when finished**
| Button | Does | Shown if |
|---|---|---|
| "Brief from winner" | → `/creative/studio?from={id}` | always when finished |
| "Plan micro-test" | → `/deploy?sim={id}` | always when finished |
| "Run again" | Starts a new run with the same ads, audience and settings. Tooltip: "Same ads, same audience, same settings. Compare the two to see how steady the result is." | can run simulations, and the run was started in the app (not a back-test) |
| "Detailed report" | → `/simulations/{id}/report` | results visible |
| "Download PDF" | print | results visible |

**Header actions when running or paused** (only if the user can run simulations)
| Button | Does | Shown if | Tooltip |
|---|---|---|---|
| "Resume" (primary) | Continues the run | paused | |
| "Pause" | Pauses the run | status is preparing or running | "Stops using AI credits. Resume any time; nothing is lost." |
| "Stop and see results" | Ranks the reactions collected so far and finishes the run | not preparing, at least one reaction collected, not in the final scoring/diagnosing phase | "Ranks the reactions collected so far and skips the rest, so the remaining credits aren't used." |
| "Cancel run" (destructive) | Throws the run away | not in the final scoring/diagnosing phase | "Throws the run away. Use this if it was started by mistake." |

#### Body, top to bottom (all states)

**1. Demo banner** if the brand is the demo brand.

**2. Audience summary**, four parts:
- "Campaign type"
- "Target": the description
- "Mix": "{x}% cold · {y}% warm · {z}% past buyers"
- "Audience": "Your customer", with a "Details" disclosure. It reads "Simulated people built from Indian population data to match your target.", then "{n} people".
  - When a sector applies, it adds: "{relevant} of {total} are {sector} shoppers; the rest are from your wider target, as Meta also shows ads outside the category."
- **Admin only:** the audience-quality label with a note ("Ready audience", "Topped up" or "New audience · directional"), plus " · {generated} built during this run · {matched} matched before".

**3. Admin-only warning** when most of the audience was newly built: "**Team only · pool too thin.** Fewer than half the people this run needed were already in the pool, so most were built during the run. The nightly agent now builds this segment first."

**4. Run error banner** (warning), with the message made friendly:
- Cost-cap stop: "This run stopped early to stay within its budget. Results use the reactions collected so far."
- API, token, model or rate errors: "This run hit a problem and stopped early. Our team has been notified."
- Anything else: the raw message.

**5. Paused state.** Card "Paused": "Nothing is running and no AI credits are being used. {done} of {total} reactions are collected so far. **Resume** carries on where it stopped, **Stop and see results** ranks what's collected now, and **Cancel run** throws it away."

**6. Running state (live view)**
- The page itself keeps the run moving and refreshes live data every few seconds.
- **Stage tracker** (each stage is done ✓, current with a spinner, or upcoming):
  1. "Building your audience"
  2. "People reacting to ads"
  3. "Finding why + fixes"
  4. "Report"
- **Main live panel:**
  - Title "People like your customer are seeing your ads". Before anyone reacts, it is "Building an audience like your customer".
  - Sub "each sees every ad in a feed, sound off", and "{pct}%".
  - **Swarm visual:** one dot per simulated person, showing that person's reaction state.
  - **Legend:** "Waiting", "Scrolled past", "Stopped", "Clicked", "Would buy" ("Would sign up" for leads).
  - **Four live counters:** "Reacted", "Stopped", "Clicked", "Would buy" (or "Would sign up").
- **"What people are saying" feed** (newest first; older items fade):
  - Each item shows the person's initials avatar (by reaction state), "{who} · {would buy | clicked | stopped | scrolled past}" and their quote.
  - Empty: "Reactions will appear here as people see your ads."
- **Progress card:**
  - "Progress": {pct}% with a bar.
  - "You can leave": "The run keeps going in the background."
  - (An admin cost line "Team only · AI cost ₹x of ₹cap · a/b calls" exists but is switched off here.)
- **Live leaderboard** (only after the blind pick is made, and once rows exist):
  - "Live leaderboard", "Provisional · {n}+ people per ad so far".
  - A "Too early to call" flag while there are fewer than 30 people per ad.
  - **Ranked rows:** rank, thumbnail (or "▶" / "Ad"), label, rank movement ("▲n" up / "▼n" down), score, score bar, and micro-stats "Stop", "Hold", "Click", "Buy" (or "Form"), "{n} people".
  - Footer: "Order can still change. Final results add ranges and confidence."
- **If no pick is made yet:** "Make your blind pick below (or skip it) to watch the live leaderboard. We hide the ranking until then so we can honestly compare it with your own choice."
- **Live error:** the error text.

**7. Blind pick** (no pick yet; running or finished)
- Card: "Before you see the ranking: which ad would you run?"
- Text: "Pick blind. We hide the scores until you choose, so we can tell you honestly whether the audience agreed. You can skip."
- Choose one ad (required for Lock): a grid of options with thumbnail and label.
- **Buttons:**
  - "Lock my pick": saves the blind pick.
  - "Skip": records that the pick was skipped.
- Needs the blind_pick permission (all roles have it).

**8. Finished, no pick yet:** "Results are ready. Make or skip your pick to see them."

#### Results (when visible), top to bottom

**R1. No-signal warning** (when fewer than 10 people stopped for any ad): "**No clear winner.** Fewer than 10 people stopped for any ad (best: {x} of {n}). The gaps between ads are a few people, so a re-run can flip the order. Usually this means the audience isn't the one these ads are made for: check the target on the Audience step, or test ads closer to what this audience cares about."

**R2. Card "Report"** (header button "Open detailed report" → detailed report)
- **Tiles:**

| Label | Value | Hint |
|---|---|---|
| "People in the test" | count | "{n} reacted to each of {k} ads", or "{min}–{max} reacted per ad (some answers failed)" |
| "Reactions collected" | count | "one per person per ad" |
| "Firm yes to clicking (winner)" | "{x} of {n}" | the winner's label |
| "Sure of the winner" | "{x}%" or "Not enough" | "the winner wins this share of 400 re-runs" |

- **"Key takeaways":** bullets, each marked good, bad or info.
- **"How many people did what"** table:
  - Columns: "#", "Ad", "Saw the ad", "Stopped scrolling", "Watched / read", "Would click", "Would add to cart", "Would buy".
  - Cells show a count and a %. Cart and Buy show "too few ({n})" when under 3 everywhere.
  - Footer: "Counts of simulated people, not live results. Each later step only counts people who did the step before."

**R3. Pick comparison**
- "Your blind pick": the label, "Skipped" or "No pick", plus "Ranked #{r} of {n} · score {s}".
- → "The audience's pick": "No clear winner", "Too close to call: {A} or {B}", or the label, with "Overall score {s}/100 ({low}–{high}) · wins {x}% of re-runs".
- **Message:**
  - Same pick: "Same pick. Your instinct and the audience agree; the micro-test will confirm it with real money."
  - Different: "Different picks. Your choice came #{r}, {pts} points behind. A small live test settles it."
  - No pick: "Make a blind pick on your next run to compare your instinct with the audience."

**R4. "Stage winners"** (only with 2+ ads, a clear signal, and stage scores)
- Four cards: "Best hook", "Best hold", "Best click", "Best converter".
- Each card shows:
  - The winning label, or "Tie: A / B".
  - "{Stage} {a} vs {b}" plus one of " · clear lead", " · ranges overlap" or " · run again to confirm".
  - " · also the overall winner" when it applies.
  - An optional usage note, e.g. "Stops the scroll best. Strong for prospecting: cold audiences who don't know you yet."
- Footer: "The overall ranking is still the main answer. A stage winner is shown only when it clearly beats the #2 ad on that stage across 400 re-draws of the audience."

**R5. Card "Ranking · {n} ads"**
- **Scoring note:** "**How to read this.** Each ad gets four stage scores (0–100): Stop, Hold, Click and Buy intent. Buy intent comes from what each simulated viewer said, in their own words, about buying. The overall score combines the stages the way a real funnel does, tuned to this goal. Every ad is shown to the same people from your target audience, and everyone counts equally. Range shows how much the score moves if we re-draw the audience; confidence comes from how tight that range is (it tells you the result is steady, not that it will come true on Meta). If the top ad comes out first in fewer than 80% of 400 re-draws of the audience, we say it is too close to call. Stage scores are average chances (e.g. Click 9 = people put their chance of clicking at about 9 in 100), so they can be above zero even when nobody gave a firm yes. “First impression” is what simulated viewers say caught their eye first: a guide, not eye-tracking. These are simulated rankings, not live results."
- **Close-race warning** (win chance under 80%): "**Too close to call between #1 and #2.** #1 came out on top in fewer than 80% of re-draws of the audience, so a different group of people could flip the order. Test both live, or re-run with more people."
- **One card per ad, in rank order.** #1 is emphasised. Each card has:
  - **Header:** "#n"; "Winner" (or "Too close to call"); "your pick" if it was the blind pick; and "{high|medium|low} confidence" (a tooltip explains confidence).
  - **Thumbnail** with a score chip, then the label.
  - **Score:** a big score "/100 · range {lo}–{hi}"; "wins {x}% of re-runs"; a range bar.
  - **Stage bars:** "Stop", "Hold", "Click", "Buy intent" (or "Form fill" for leads).
    - Buy shows "too few to call" when under 1.
    - Optional warning notes about where the buy signal came from.
  - **First impression:** "First impression:" {text}, and "Got the message: {x}% of those who stopped".
  - **"Would they buy? (watchers)":** a five-level distribution from "Definitely not" to "Definitely".
  - **Disclosure "Why it scored this way + fix":**
    - The verdict.
    - "worked" list and "held it back" list.
    - A "Fix ({stage}): …" box.
    - If there is no diagnosis, one of: "No written note for this run." / "The note couldn't be written; here is what viewers said." / "Note is being written…", plus quoted reasons tagged "clicked" or "skipped".
    - Segment splits "Tier · click", "Gender · click", "Price sensitivity · click" (groups of 100+ people only).
- **Disclosure "Detailed numbers":**
  - Columns: "#", "Option", "Score (range)", "Cold / warm / past buyers · click", "Stop", "Watch", "Click (range)", "Cart", "Buy", "n".
  - Footer note explaining the rates.
  - An admin-only column "Meta-delivery (exp.)" exists but is switched off.

**R6. Card "You vs them"** (only if any option is a competitor's ad)
- **Intro:**
  - "Fair comparison: everyone in this test was new to both brands." or "Your warm and past-buyer viewers were kept…"
  - Then "Your ads placed #… of {n}. This compares how appealing the ads are…".
- **Per competitor brand:** heading "You vs {brand}".
  - **Verdict** (win / lose / close):
    - "Your best ad beats {brand}'s best by {x} points."
    - "{brand}'s best ad beats yours by {x} points."
    - "Too close to call: …"
  - **Stage table:** "Stage", "Your best · #r label", "{brand}'s best · #r", "Gap", plus an "Overall" row.
  - **Three boxes:**
    - "Why theirs works" (fallback "Not written for this run.")
    - "Where yours falls short" (fallback "Nothing clearly behind.")
    - "What to borrow" (fallback "Nothing to borrow: your ad leads on every stage.")

**R7. Card "Ask the audience"**
- Text: "Ask the same people one follow-up question about an ad. Answers are grouped into themes. Up to 5 questions per run."
- **Form.** Shown if the user can ask the audience, fewer than 5 questions have been asked, and the run's cost is under its cap. Hidden in print.
  - Question: text, required, 3–300 characters, placeholder "e.g. What would make you trust this brand enough to order?"
  - Ad: select "#{rank} {label}" (defaults to #1).
  - Button "Ask".
- **Question list.** For each question:
  - The quoted question and "About: {ad} · {n} answers".
  - A one-line summary.
  - Themes "{share}% **{theme}** — “{quote}”".
  - A disclosure "All answers".
- **Empty:** "No questions asked yet."

**R8. Card "Share with a client"** (hidden in print)
- **Link active:**
  - "Anyone with this link can view this result (read-only, no login) until {date}. Persona profiles are not shown."
  - The link `/share/{token}` in a read-only field with a "Copy" button (it changes to "Copied").
  - "Turn off link" (destructive): revokes the link. Shown if the user can share results.
- **No link, user can share:** "Create share link", followed by "or use Download PDF at the top."
- **User can't share:** "Your role can't create share links. Use Download PDF at the top."

**R9. Card "Approve ads to take forward"** (hidden in print)
- **If the user can approve:**
  - Checkboxes "#{rank} {label}", for the brand's own ads only (competitor ads can't be approved).
  - Defaults: the latest approval, else the top 3.
  - Note field, placeholder "Note (why these, what to change)".
  - Button "Approve" (first time) or "Save new version". This saves a new approval version and locks those predictions into the Ledger.
- **Otherwise:** "Your role can view approvals but not change them."
- **"Approval history (every change is kept)":** "v{n} · {date} · {k} options · “{note}”".

---

### E5. `/simulations/{id}/report` — Detailed report
**Purpose:** a long, printable report. Only reachable when the run is finished, the pick is made and results exist (otherwise → `/simulations/{id}`).

- **Header:**
  - Eyebrow link "← {sim name}"
  - Title "Detailed report"
  - Subtitle "{name} · {Goal} · {date}"
  - Actions: "All reports" → `/reports`; "Download PDF".
- Demo banner if demo.

Sections, in order:

**0. "The {n} ads tested, ranked"**
- A grid of ad thumbnails with markers: "#1 Winner" or "#n"; the competitor brand name for competitor ads; "your pick".
- Three mini-stats per ad:
  - "Stopped"
  - "Would click" (emphasised for the winner)
  - "Overall score", with the sub "out of 100" or "wins {x}% of re-runs".

**1. "Summary"**
- **Tiles:**
  - "People" (hint "{n} reactions")
  - "Ads tested"
  - "Winner"
  - "Firm yes to clicking (winner)"
  - "How sure" (hint "winner wins this share of 400 re-runs")
- Takeaway bullets.
- **"What people said"** (AI). Loading text: "Reading every answer people gave…".
  - "AI read {n} answers · shares counted from them · quotes are real answers".
  - Bullets: "{x}% of people who clicked/passed: **{reason}**" with a quote.
  - Hidden if the AI call fails.

**2. "What to do next"** (three columns)
- **"Run"** (or "Run (close race: test both live)"): each item has the button "Brief: 3 variations →" → `/simulations/{id}/brief?kind=variations&option={opt}`. Empty: "No ad of yours to run yet."
- **"Rework":** "{label}: {advice}" with "Brief: fixed version →" → `…/brief?kind=fix&option={opt}`. Empty: "Nothing to rework."
- **"Drop":** labels only. Empty: "Nothing to drop."
- A row: "**Try a new angle** · a brief built on what made people pass" with the button "Brief: new angles" → `…/brief?kind=new_angle`.
- Footnote: "Briefs are direction for your designer. You can also have our team make the ads from the brief page."

**3. "You vs competitor"** (only with competitor ads)
- **Table:** "Ad" ("Your best" or the competitor name), "Rank", "Stopped", "Would click", "Overall score", "Result" ("you win" / "they win").
- **Bullets,** e.g. "Your best ad beats {X}'s: a vs b would click. People who liked theirs talked most about …".
- **Footnote:** "The competitor's ad was shown as their brand's ad to the same people… never approved, run or added to your ledger."

**4. "Who saw the ads"**
- "Audience"
- "Campaign type"
- "Brand relationship mix": "{x}% new · {y}% know the brand · {z}% past buyers"
- "Placement / season", or "Not set"

**5. "How each ad did, step by step"**
- Table: "#", "Ad", "Format", "Language", "Saw", "Stopped", "Watched", "Clicked", "Cart", "Buy", "Overall score".
- Cells show "too few ({n})" where needed. A footnote explains the 90% range.

**6. "Who clicked: every group, every ad"**
- Intro: "Click rate for each group of people. Darker = more clicks. Groups under 25 people are faded: treat them as hints, not answers."
  - The intro describes the current shading; it can be reworded for a new design. The function is to show intensity by rate and to de-emphasise groups under 25 people.
- **One heat-map table per dimension:** "Group", "People", then one column per ad.
- **"Where a different ad wins":** "For **{segment}** ({n} people), **{ad}** gets {x}% clicks vs {y}% for the overall winner. Worth its own ad set if you target this group."
- Otherwise: "The winner leads in every group with 25+ people. One ad can serve this whole audience."

**7. "Why people clicked or scrolled past"**
- **AI theme tables.** Loading text: "Grouping every answer into reasons…".
  - Two tables, "Why people passed" and "Why people clicked", with columns "Reason", "All ads", then one per ad.
  - Footer: "From {n} answers read by AI ({p} who passed, {c} who clicked). An answer can give more than one reason."
- **Disclosure "Quick keyword view":** "Topics found by keywords in people's own words. A reason can touch more than one topic."
  - Table: "Topic", "Among people who clicked ({n})", "Among people who didn't ({n})".

**8. One card per ad:** "#{rank} · {label}", plus a quadrant badge (a category verdict)
- **Facts:** "Format", "Language", "Offer", "Headline".
- **"Where people dropped off":** funnel step bars with the worst step highlighted, then "Biggest leak: **{step}**."
- "**Next step:** {fix or advice}".
- The verdict paragraph.
- **"Why people clicked"** with quotes. Empty: "Few people clicked, so there's little to learn from."
- **"Why people passed"** with quotes. Empty: "No clear objections."
- **"Topics people raised":** chips "{topic}: {n} for · {m} against".

**9. "What this test says about your creative"**
- Generated bullets.
- Footer: "From one test only. A pattern counts once it repeats across tests: see Reports."

**10. "Competitors"**
- "Named in the brief: {list}. How often people brought them up unprompted:" then "**{name}**: {n} of {total} reactions" or "not mentioned", with quotes.
- Empty: "No competitors were named for this test."
- Footer: "This test compared your own ads. For a head-to-head, add a competitor's ad as one of the options next time…"

**11. "Follow-up questions to the audience"** (only if any were asked): the question list, as in E4 R7.

**12. "How to read this report"**
- "{n} simulated people from India's population data, matched to this audience. Every person saw every ad, so the ads are compared on the same crowd."
- "Counts are what these simulated people said they would do. They predict the ranking of ads; they are not live click or sales numbers."
- "\"How sure\" re-draws the audience 400 times and counts how often the winner stays first."
- "Groups under 25 people and differences of one or two people can flip on a re-run."
- "Topics are grouped from people's own words by keywords, so treat them as direction, not exact shares."

---

### E6. `/simulations/{id}/brief` — Creative brief
**Purpose:** an AI-written creative brief built from the test results.

**URL parameters**
- `?kind=variations|fix|new_angle`
- `?option={id}`
- `?requested=1` shows the "Request sent" banner.
- Redirects back if no blind pick has been made.

**Header**
- Eyebrow link "← Detailed report · {sim}" → `/simulations/{id}/report`.
- Title: "Creative brief: 3 variations of the winner", "Creative brief: A fixed version" or "Creative brief: New angles".
- Subtitle: "Based on “{label}” and what the audience said", or "Based on what the audience said about every ad".
- Action: "Download PDF".

**Banners**
- A production request already exists (warning): "You asked our team to make these ads. We'll reply by email with timelines and a quote."
- After requesting (success): "Request sent. Our team will reply by email with timelines and a quote."

**Brief body.** Loading text: "Writing the brief from your results…".
1. **Card with the brief title:**
   - "Objective"
   - "Who it's for"
   - "Keep" (list)
   - "Change" (list)
2. **Three concept cards** "Concept {i}: {name}", each with:
   - "Hook (first 3 seconds)"
   - "Visual"
   - "On-screen text"
   - "Caption"
   - "Call to action"
   - "Format · language"
3. **Card** with "Don't" (list) and "Why (from the test)".

Errors:
- "The brief came back incomplete. Refresh the page to try again."
- "The brief couldn't be written just now. Refresh the page to try again."

**Card "Who makes it?"** (hidden in print)
- **"Your designer":** "Share this page or download it as a PDF. Then upload the new ads and test them again."
  - Buttons: "Download PDF"; "Upload ads" → `/creative`.
- **"Get it made by our team":** "Our in-house production team makes these ads, ready to test. We'll reply with timelines and a quote."
  - Field: note (optional), placeholder "Anything we should know (optional)".
  - Button "Request production" (primary). It sends a production request to the PerfX team and reloads with the success banner. The brief then shows in Studio as "Quote requested".

---

### E7. `/creative` — Ad Creative library
**Purpose:** the creative library and grouped ad sets.

**Header**
- Eyebrow: brand name
- Title "Ad Creative"
- Subtitle "Every ad is tagged automatically: hook, format, offer, angle, language, faces."
- Actions:
  - "Studio" → `/creative/studio`.
  - "Upload creatives" (primary): opens the upload modal (E8).
    - `?competitor={id}` presets the modal to that competitor.
    - "+ Add new competitor" inside the modal only appears if the user can edit the brand.

**Tabs**
- "Library ({count})" → `/creative`
- "Ad sets ({count})" → `/creative?tab=sets`

**Library tab**
- **Status filter links:** "All", "Draft", "Simulated", "Live", "Winner", "Competitor" → `/creative?status={status}`.
- **Grid of creative cards** → `/creative/{id}`. Each card shows:
  - A thumbnail with a status badge: draft, simulated, live, winner, or "Competitor · {brand}".
  - The name.
  - A sub-line: "Not tagged yet" (warning), or "{language} · {angle} · {format}" (fallback "Tagged").
- **Empty:** "No creatives yet" / "Upload images or videos. They are tagged automatically (hook, offer, angle, language, faces)."

**Ad sets tab**
- **Card "New ad set"** (creates an ad set):

| Field | Type | Notes |
|---|---|---|
| "Set name" | text | placeholder "e.g. Diwali hooks test" |
| "Creatives" | scrolling checkbox list of all creatives | |
| "Headline variants (optional)" | textarea | hint "One per line. Each creative is combined with each variant." |
| "Offer variants (optional)" | textarea | hint "e.g. 20% off / Free gift" |
| "Language variants (optional)" | textarea | hint "e.g. Hindi / Hinglish / English" |

  - Note: "Each ad is combined with each variant. A simulation takes 2 to 30 ads."
  - Button "Create set".
- **One card per set:**
  - Title: the set name. Header action "Delete" deletes the set.
  - Body: "{n} ads" and a list of ad labels.
  - Button "Simulate this set" → `/simulations/new?set={id}`.
- **Empty:** "No ad sets yet" / "Group ads with headline, offer or language variants to test them together."

---

### E8. Upload creatives modal
Opened from "Upload creatives" (on Ad Creative and the admin back-test) or from "Upload their ads" (Brand → Competitors, locked to that competitor). It is a modal dialog over the page.

**Title:** "Upload creatives", or "Upload {Competitor}'s ads" when locked to a competitor.

**1. "Whose ads are these?"** (select; hidden when locked)
- "Our brand's ads"
- "Competitor: {name}" (one per saved competitor)
- "+ Add new competitor" (only if the user can edit the brand)

**2. New competitor (inline)**, shown when "+ Add new competitor" is chosen
- Text: "New competitor. You can set how well-known they are and edit details later in Brand → Competitors."
- Fields "Name *" (required), "Instagram", "Website".
- Buttons "Save competitor" (pending label "Saving…") and "Cancel".

**3. Competitor note** (when the ads are a competitor's): "Screenshot or download their ad from Meta's Ad Library, then upload it here. It is kept private and used only for testing."

**4. Drop zone**
- "Drag images or videos here, or Upload from computer". "Upload from computer" opens the file picker.
- "JPG, PNG, WEBP, MP4, MOV · up to 50 MB each · select several at once".
- Per-file errors:
  - "{file}: not a supported type (JPG, PNG, WEBP, MP4, MOV)"
  - "{file}: too big ({n} MB, max 50 MB)"
- **File list:** one row per file with:
  - a preview
  - an editable name (accessible label "Ad name"; defaults to the file name)
  - kind select "Image" / "Video" / "Carousel"
  - a remove "×"

**5. Hint** (own ads): "Name each file exactly like the ad name in Meta so past results link automatically."

**6. Own-brand detail fields** (apply to all files in this upload)
- "Offer": placeholder "e.g. 20% off, free gift"
- "What the ad shows (optional)": textarea, placeholder "Optional: the audience sees the image, or key frames of a video (0s, 0.5s, 1.5s, 3s, middle, end)."
- "Spoken words / voiceover (videos, optional)": placeholder "What is said in the video, if anything. Most people scroll with sound off."
- "Headline"
- "Caption / primary text"
- "Language": placeholder "Hinglish"

**7. Competitor fields**
- "Ad Library link (optional, for your records)": placeholder "https://www.facebook.com/ads/library/?id=…"
- "Offer"
- A collapsible "More details (optional)" containing the own-brand detail fields.

**8. Errors**
- "Add at least one file."
- "Every file needs a name."
- "Save or cancel the new competitor first."

**9. Footer**
- "Cancel": closes the modal.
- Primary button: "Upload", or "Upload {n} files" when there are several.
  - Disabled with no files.
  - While working it shows progress: "Reading key frames ({i}/{n})…" (videos) or "Uploading and tagging ({i}/{n})…".
  - Each creative is auto-tagged after upload.

---

### E9. `/creative/{id}` — One creative
**Purpose:** preview, edit details and tags, AI variations, and past results.

**Header**
- Eyebrow link "← Ad Creative" → `/creative`.
- Title: the creative name.
- Subtitle "Tags: " plus a badge: "not tagged yet", "checked by your team" or "auto-tagged".
- Actions:
  - "Re-run auto-tag": tags the creative again with AI.
  - "Delete" (destructive): deletes the creative.

**Auto-tag error banner** (warning): "**Auto-tag didn't work.** {error} Try again in a minute; if it keeps failing, add a short description under the tags and save, so the audience can still read the ad."

**Left: media**
- An image, or a video player.
- **Videos only:** "What the audience sees (key frames)".
  - A grid of frames captioned "{sec}s".
  - With no frames: "No key frames yet: the audience only reads the description."
  - Button "Read key frames", or "Re-read key frames" if frames exist (pending label "Reading frames…").

**Right: edit form** (one form, one Save)

**Card "Creative"**
- "Name (must match Meta ad name)"
- "Status": select "draft", "simulated", "live", "winner"
- "What the ad shows" (textarea)
- "Headline"
- "Offer"
- "Language"
- "Primary text"
- Videos only: "Spoken words / voiceover (optional)"

**Card "Tags (v1)"**
- Header note: "Editing marks tags as checked by your team".
- Each tag is a text field. Its placeholder lists the allowed values.

| Group | Fields |
|---|---|
| Hook | "Hook", "First frame shows", "Motion in first second", "Pattern break" |
| Visual | "Focal points", "Colour contrast", "Clutter", "Product visible by 1.5s", "People", "People's age band", "Setting" |
| Text | "On-screen text", "Headline words", "Readable on a small phone", "Captions" |
| Message | "Angle", "Offer", "Price shown", "Proof / trust" |
| Language | "Language", "Tone" |
| Format | "Format", "Length (sec)", "Aspect ratio", "Needs sound" |
| CTA | "CTA", "CTA position", "Urgency" |
| Brand | "Logo timing" |

- Button "Save": saves details and tags, and marks the tags as checked by the team.

**Card "Make variations"** (header note "Copy + concept for each variant")
- **If the user has the studio permission:**
  - "What should change?": multi-select toggle chips.
    - "Hook (first 3 seconds)" (on by default)
    - "Angle / message" (on by default)
    - "Offer"
    - "Language"
    - "Format"
    - "Audience"
  - "Variants per change": select 1 / 2 (default) / 3.
  - Button "Make variations" (pending label "Writing variations…").
- **Otherwise:** "Your role can view variations but not make new ones."
- **"Coming soon" tile:** "Image and video variations", "Resize to every placement, swap backgrounds and on-screen text, and generate new visuals from a winning ad."
- **One card per variation** (kept ones are marked):
  - The axis label, title and quoted hook.
  - Rows "On screen:", "Headline:", "Primary text:", "Visual:".
  - Collapsible "Script": lines in the form "{sec}s shot — “{text}”".
  - With the studio permission:
    - "Keep" / "Kept ✓": toggles kept.
    - "Open brief →" → `/creative/studio/{brief}` if a brief exists; otherwise "Send to Studio", which creates a Studio brief from the variation.

**Card "Past results for this ad"**
- Table: "Ad name", "Start", "Spend", "CTR", "ROAS".
- Empty: "No past results linked. Import a CSV on the Brand page with this exact ad name."

---

### E10. `/creative/studio` — Studio
**Purpose:** a board of creative briefs, plus new-brief creation.

`?from={simId}` prefills the new brief from that simulation's winner.

**Header**
- Eyebrow link "← Ad Creative"
- Title "Studio"
- Subtitle "Turn a winner's “why” into the next round of ads: a brief, AI hooks and copy, and a production request."

**Card "Briefs from your tests"**
- A grid of cards → `/simulations/{id}/brief?kind={kind}&option={opt}`. Each card shows:
  - The title and a status: "Quote requested" or "Ready to share".
  - "{kind} · from “{sim}”". Kinds: "3 variations of the winner", "Fixed version", "New angles".
  - "Asked our team {date}" or "Written {date}", then " · Open to share with your designer or get a quote →".
- **Empty:** "Open a test's Detailed report and use the brief buttons under “What to do next”. Every brief lands here, ready to share with your designer or to get made by our team."

**Three-column board** (each column shows a count)
| Column | Contains |
|---|---|
| "Briefs" | status draft |
| "In production" | any in-between status |
| "Ready to test" | delivered |

- Each item → `/creative/studio/{id}`: the title, "{angle} · {offer} · {language} · {format}" (or "No details yet"), and the date.
- Empty column: "Nothing here yet".

**Card "New brief"**
- Titled "New brief from the winner" when prefilled, with the badge "Pre-filled from your simulation".
- **Fields:**
  - "Title" (required)
  - "Angle" (placeholder "trust / price / quality…")
  - "Offer"
  - "Language" (placeholder "Hinglish")
  - "Format" (placeholder "Reel / static / carousel")
  - "Who it's for" (placeholder "e.g. Tier 2 women 25–34, COD buyers")
  - "Notes and fixes to apply" (textarea)
- Button "Create brief".

---

### E11. `/creative/studio/{id}` — One brief
**Header**
- Eyebrow link "← Studio"
- Title: the brief title
- Subtitle "{angle} · {offer} · {language} · {format} · {segment}"

The notes are shown if there are any.

**Card "AI copy and hooks"**
- Header action "Generate 5 more of each": AI writes 5 more lines in each column.
- Three columns: "Hooks (first 3 seconds)", "Headlines", "Primary texts".
- Each line has a keep toggle (accessible label "Keep this line" / "Remove from kept"). Kept lines are marked.
- **Empty:** "Generate hooks, headlines and primary texts from this brief. Kept lines go into the production request."

**Card "Production request to the team"**
- **Fields:**
  - "Deliverables" (placeholder "e.g. 3 Reels 9:16 + 2 statics 4:5 using kept hooks")
  - "Due date" (date)
- Button "Send request".
- **Requests table:** "Deliverables", "Due", "Requested", "Status".
  - The status cell has a status badge (delivered vs not), a select "requested" / "in production" / "delivered", and a text button "Update".
- **Footer:** "Delivered files are uploaded in Ad Creative and simulated before they ship."

---

### E12. `/deploy` — Live micro-tests
**Purpose:** plan small live tests. `?sim={id}` preselects a simulation.

**Header**
- Eyebrow: brand
- Title "Deploy"
- Subtitle "A small live test (₹500–2,000 per ad, 3–7 days) checks each prediction with real money before you scale."

**Three tiles**
| Label | Value | Text |
|---|---|---|
| "Live tests" | count | "Running in Meta Ads Manager" |
| "Approved, not yet tested" | count | "Plan a test to check the prediction" |
| "How launch works" | — | "Our media buyer launches each test in Meta Ads Manager and adds the results here. Direct launch from PerfX is coming soon." |

**"Test plans" list**
- Each item → `/deploy/{id}`.
- Shows the name, "{n} ads · ₹{budget} each · {days} days · {cities} · {date}", and a status (planned / live / done).
- **Empty:** "No test plans yet" / "Approve ads in a finished simulation, then plan a small live test here."

**Card "New test plan"**
- **Without the deploy permission:** "Your role can view test plans but not create them."
- **With no approved simulations:** "Approve ads in a finished simulation first."
- **Otherwise, a form:**

| Field | Type | Default / limits | Hint / placeholder |
|---|---|---|---|
| "From simulation (approved ads)" | select of simulations with approvals | `?sim`, else the first not yet planned | |
| "Plan name" | text | | "e.g. Diwali Reels · live check" |
| "Budget per ad (₹)" | number | default 1000, min 100 | "Guide: ₹500–2,000" |
| "Days" | number | default 5, 1–30 | "Guide: 3–7" |
| "Cities / audience" | text | | "e.g. Lucknow, Jaipur; women 22–40" |

- Button "Send to media buyer": creates the plan.

---

### E13. `/deploy/{id}` — One test plan
**Header**
- Eyebrow link "← Deploy"
- Title: the plan name
- Subtitle "{n} ads · ₹{x} per ad · {days} days · {cities}"
- **With the deploy permission:** a status control — the current status, a select "planned" / "live" / "done", and "Update". Otherwise only the status is shown.

**Three tiles**
- "Total budget"
- "Spent so far"
- "Ads with results": "{k} / {n}"

**Card "Launch on Meta"** (header note "Built paused · you press Go live")

Content depends on the state:
| State | Content |
|---|---|
| Meta login not switched on | "Direct launch to Meta is being switched on. Until then our media buyer launches this test in Ads Manager." |
| Not connected | "Connect Meta first: Brand → Data & connections" (link → `/brand?tab=data`) |
| No ad account or Page chosen | "Choose the ad account and Facebook Page to use: Brand → Data & connections" |
| Ready, user can deploy | build form (below) |
| Ready, user can't deploy | "Your role can view launches but not build them." |

**Build form**
| Field | Options / type | Default |
|---|---|---|
| "What should the test optimise for?" | "Link clicks (traffic)", "Leads (instant form)", "Purchases (needs a pixel)" | Link clicks |
| "Button" | "Shop now", "Learn more", "Sign up", "Order now", "Get offer" | Shop now |
| "Landing page (for clicks and purchases)" | URL, placeholder "https://" | the brand website |
| "Lead form (for leads)" | "Choose…" plus the Page's lead forms; "No lead forms on this Page" if none | |
| "Pixel (for purchases)" | "Choose…" plus pixels; "No pixel on this ad account" if none | |

- **Info:** "Builds in **{account}** as **{page}**: one campaign, one ad set per ad with a hard cap of ₹{x} each over {days} days, targeting India with the simulation's age, gender and interests. Everything is created **paused**."
- **Button:** "Build paused campaign in Meta" (pending label "Building in Meta…").

**Launches list**
- Each launch shows:
  - A status: "Built · paused", live, building, failed or stopped.
  - "{objective} · {n} ads · {date}".
  - A link "Review in Ads Manager ↗" (external).
  - Error text if any.
- **With the deploy permission:**
  - When paused: "Go live · spend up to ₹{x}" (pending label "Going live…"). It turns the Meta campaign on.
  - When live: "Pause everything" (pending label "Pausing…"). It pauses the campaign.

**Card "Results by ad"**
- Text: "Enter numbers from Ads Manager. CTR is worked out from clicks ÷ impressions and checked against the prediction in the Ledger."
- One row per ad:
  - Thumbnail and label.
  - "Audience rank #{r}".
  - "actual CTR {x}% · spend ₹{y}".
- **With the deploy permission:** a per-ad form with fields "Spend ₹", "Impressions", "Link clicks", "CPA ₹", "ROAS", and "Save". Saving records the result and updates the Ledger.

---

### E14. `/discovery` — Discovery
**Purpose:** audience summary, past ad performance with AI analysis, creative-type insights, ideas to test, and category benchmarks.

**Header**
- Eyebrow: brand
- Title "Discovery"
- Subtitle "Who you sell to, what has worked before, and ideas worth testing next."

**Audience strip**
- "Who you sell to" with chips for age, genders, tiers and languages.
- Empty: "Set your audience on the Brand page."
- Buttons:
  - "Edit audience" → `/brand`
  - "Test ads on this audience" (primary) → `/simulations/new`

**Tabs**
- "Past performance" → `/discovery`
- "By creative type" → `?tab=insights`
- "Ideas to test" → `?tab=hypotheses`
- "Category benchmarks" → `?tab=benchmarks`

#### Tab: Past performance
**Empty:** "No past ads yet" / "Pull them straight from Meta or drop any Ads Manager export on the Brand page. Then you see every campaign, ad set and ad here." with the button "Add past ads" → `/brand?tab=data`.

**Four stats**
| Label | Hint |
|---|---|
| "Spend" | "{from} → {to}" (date range) |
| "Total {result type}" or "Results (mixed types)" | |
| "Cost per result" | "Mixed result types: compare within a type" when mixed |
| "CTR (link)" | "{n} impressions" |

**Analysis panel** ("What your ads tell us")
- **Headline:** the AI's headline, or by default "Let PerfX read every campaign, ad set and ad and tell you what worked and why."
- "Analysed {date time}".
- **Errors:**
  - "Add past ads first."
  - "The analysis didn't finish. Please try again."
- **Button:** "Analyse my ads", or "Analyse again" after a run (pending label "Reading your ads…").
- **When an analysis exists:**
  - **Finding cards:** title, confidence, a big stat, detail.
  - **"Worked" and "Didn't work" lists.** Each item shows:
    - the name and "in {parent}"
    - ROAS "{x}×"
    - chips "₹x / result", "₹x spent", "CTR x%"
    - why it worked or didn't
  - **"Do next":** numbered recommendations.
  - **"Worth testing":** idea rows, each with a "+ Idea" button that saves it to Ideas to test.

**Two cards**
- "Cheapest {campaigns|ad sets|ads} per result"
- "Most expensive per result"
- Both are ranked bar lists. Empty: "Not enough spend per line yet (needs ₹2,000+)." / "Not enough spend per line yet."

**Level and sort controls**
- Level tabs: "Campaigns" / "Ad sets" / "Ads" (with counts).
- "Sort by": "Spend", "Results", "Cost / result", "CTR", "ROAS".

**Table** (up to 200 rows)
- Columns: "Campaign" / "Ad set" / "Ad" (by level), "Spend", "Impr.", "CTR", "Results", "₹ / result", "ROAS", "Dates".
- The Ads level shows thumbnails.
- Rows that spent under ₹2,000 are de-emphasised.
- Footer: "Showing 200 of {n}." and "Faded rows spent under ₹2,000: too little to judge."

#### Tab: By creative type
- **Intro:** "{n} past ads, {m} with tags and results. Bars show average CTR per group; groups with few ads are noisy."
- **Cards** "By angle", "By format", "By language", "By offer", "By faces": ranked bars of average CTR, each with a note "{n} ads". Empty card: "No tagged ads with results."
- **Cards** "Your best ads by CTR" and "Your weakest ads by CTR".
- **Empty tab:** "No past ads yet" / "Import a Meta CSV on the Brand page and upload the matching creatives to see which hooks, offers and languages won." with the button "Import past ads" → `/brand?tab=data`.

#### Tab: Ideas to test
**Card "New idea to test"**
- "Idea to test": textarea, required, placeholder "e.g. Face-to-camera trust angle in Hindi beats discount-led statics for Tier 2 women".
- "Segment" (text).
- "Angle" (text).
- Button "Save".

**List of ideas.** Each shows:
- The text.
- A status: open, simulated or dropped.
- "{segment} · {angle}".
- "Simulate this" → `/simulations/new?hypothesis={id}`.
- "Drop": marks the idea dropped. Hidden if already dropped.

**Empty:** "No ideas yet" / "Write down an angle, offer or audience you want to try. Then simulate it in one click."

#### Tab: Category benchmarks
| State | Content |
|---|---|
| No category set | "Set the brand category first", with the button "Edit brand" → `/brand` |
| Fewer than 3 brands in the category | "Not enough data yet" / "Benchmarks for “{category}” appear once at least 3 brands in this category have shared past ads (currently {n}). Only pooled, anonymised figures are shown." |
| Otherwise | cards "{category}: by angle", "…by format", "…by language", "…by offer", "…by faces" (ranked bars) |

---

### E15. `/ledger` — Accuracy ledger
The navigation label is "Ledger"; the page title is "Accuracy ledger".

**Header**
- Eyebrow: brand
- Title "Accuracy ledger"
- Subtitle "Every approved prediction is locked before launch and checked against real results. Entries are never edited silently: every change is kept."

**Four stats**
| Label | Value | Hint |
|---|---|---|
| "Tests checked" | count | "2+ ads with real results" |
| "Our #1 was the real #1" | "{h} of {n}" | "{x}% of tests", or "after your first live test" |
| "Ads in the right order" | "{x}%" | "{r} of {p} pairs · 50% = chance", or "pairs of ads compared" |
| "Demo entries" | count | "never count toward accuracy" |

**Card "Ranking check"**
- Intro paragraph ("Our main accuracy test for now: …").
- **Table:**
  - "Test": link → `/simulations/{id}`, with a "demo" marker for demo entries.
  - "Ads".
  - "Our #1".
  - "Real #1".
  - "Winner": "matched" or "missed".
  - "Right order": "{r} of {p}".
- **Empty:** "Enter the real CTR for 2+ ads from the same test below to see it here."

**Note (warning):** "Demo entries come from the test audience. They show how the ledger works and never count towards accuracy."

**Tabs (with counts)**
- "All"
- "Pending"
- "Hits"
- "Misses"
- Each goes to `?status=…`.

**Entries table**
- **Columns:**
  - "Locked" (date)
  - "Ad": label, simulation link, and "demo" marker
  - "Simulated click": "{x}% ({lo}–{hi})"
  - "Rank: ours → real": "#a → #b ✓/✗ of n", or "needs 2+ results"
  - "Range check": "Pending", "Hit", "Miss" or "Not enough data"
  - "Real CTR (%) · result". Admins see " · miss cause" appended to this header.
- **Edit form per row** (read-only without the ledger_edit permission):
  - Actual CTR: number, placeholder "e.g. 1.8", "%" suffix.
  - Status: select "pending", "hit", "miss", "not enough data".
  - **Admin only:** "Miss cause (team only)": select "–", "population", "simulation", "calibration", "external".
  - "{n} edits" (edit count; every edit is kept).
  - "Save" (only with ledger_edit).
- **Footer:** "The simulated click rate is a relative signal, not a CTR forecast. Compare rankings, not raw numbers."

**Empty:** "Ledger is empty" (or "Nothing here" on a filter) / "Approve ads in a finished simulation to lock their predictions here."

---

### E16. `/reports` — Reports
**Purpose:** every finished test, plus patterns across tests.

**No finished simulations**
- Header "Reports", subtitle "Every finished test, with clear numbers and takeaways."
- Empty state "No finished simulations yet" / "Reports appear here once a test finishes." with the button "Run a simulation" → `/simulations/new`.

**Normal view**
- **Header:**
  - Eyebrow: brand
  - Title "Reports"
  - Subtitle "Every finished test, with clear numbers and takeaways. These are simulated predictions, not live results."
- **Four tiles:**

| Label | Value | Hint |
|---|---|---|
| "Tests finished" | count | "{n} waiting for your pick" |
| "Ads tested" | count | |
| "Reactions collected" | count | "one per person per ad" |
| "Clear winners" | "{c} of {n}" | "winner first in 80%+ of re-draws" |

- **Card "What we're learning across tests":**
  - Generated bullets: stop and click averages, by language, blind-pick match rate, close races.
  - Footer: "Compare ads across tests only when the audience was the same. Different audiences give different numbers."
- **Card "All tests":**
  - Columns: "Test", "Goal", "People", "Winner", "Would click", "Lead vs #2", "How sure", "Your pick", "Date", "Report".
  - How sure: "clear" (95% or more), "likely" (80% or more), "close race", "not enough".
  - Your pick: "matched", "came #{r}" or "skipped".
  - Lead vs #2: "{x}×", or "tie" when under 1.05×.
  - Rows still waiting for a pick show one link across the whole row: "Make your pick to see the result" → `/simulations/{id}`.
  - Report: button "Detailed report".
- **Card "Top ads by clicks, all tests":** "Ad", "Test", "Stopped", "Would click", "Rank in its test".

---

### E17. `/brand` — Brand
**Purpose:** brand profile, ideal customer, competitors, data imports and Meta connection, and consent.

**URL parameters**
- `?tab=customer|competitors|data|consent`
- `?new=1`
- Flash-message parameters (see Banners).

**Header**
- **New brand** (`?new=1`, or no brand yet):
  - Eyebrow "Brand", title "Add a brand", subtitle "One form: what the simulated audience needs to know about the brand."
  - Only the profile form is shown, with no tabs.
- **Existing brand:**
  - The brand initial and name.
  - A line: "{category} · {Known brand | New brand} · {n}% COD" (fallback "Brand profile").
  - A **data-health badge**:
    - "Enough history to tune predictions to your brand" (30+ ad rows with results)
    - "Some history: your data plus category data" (10+)
    - "Little history: we start from category data"

**Banners (from URL parameters)**
| Parameter | Type | Message |
|---|---|---|
| saved | success | "Saved." With a website read in progress, it adds " Reading your website for products and prices in the background: refresh this page in about 30 seconds." |
| site_ok | success | "Read the website: found {site_total} products, added {site_ok} new ones below. Check the list and prices, then save." |
| site_error | warning | "**Couldn't read the website.** {error}" |
| imported | success | "Pulled from Meta: {n} rows ({levels})." or "Imported {n} rows ({levels})." With skipped rows, a warning line "Skipped: {…}". |

**Tabs**
- "Profile, products, goals" → `/brand`
- "Ideal customer" → `?tab=customer`
- "Competitors" → `?tab=competitors`
- "Data & connections" → `?tab=data`
- "Consent & data rights" → `?tab=consent`

#### Tab: Profile, products, goals — Card "Brand profile"
Without the edit_brand permission: "View only: your role cannot edit the brand profile." All fields are read-only.

| Field | Type | Placeholder / options |
|---|---|---|
| "Brand name *" | text, required | |
| "Website" (hint "We read it to learn your products and prices") | text | "https://" |
| "Category" | text | "e.g. Skincare, Snacks, Apparel" |
| "Brand stage" | select | "–", "New / little-known", "Known brand" |
| "Products and prices · one per line: Product name - price" | textarea (grows from 3 to 10 lines) | |
| "Average order value (₹)" | text | |
| "COD share of orders (%)" | text | |
| "Target cities" | text | "e.g. Pan-India, Lucknow, Jaipur" |
| "City tiers" | checkboxes | "Tier 1", "Tier 2", "Tier 3" |
| "Ad languages" (hint "Comma separated") | text | "Hindi, English, Hinglish" |
| "Age range" | text | "22-40" |
| "Gender focus" | text | "All / Women / Men" |
| "Primary KPI" | select | "–", "ROAS", "CPA", "CTR" |
| "KPI target" | text | |
| "Monthly Meta budget (₹)" | text | |

**Website button** (next to the products field; edit permission only)
- "Fetch from website", or "Refresh from website" when products already exist.
- Pending label: "Reading website… (up to 30s)".
- It saves the form and reads products and prices from the website.

**Website info box** (under products, when there is data)
- "From your website: {about}"
- "{n} products read · prices ₹{min}–₹{max}, most around ₹{median} · {date}. The simulated audience sees these products and prices."
- On failure (warning): "Last website read failed: {error}"

**Consent box** (shown unless consent is already given on an existing brand)
- Heading "Data consent (DPDP)".
- Consent text: "We (the brand) allow PerfX to store and use the ads, ad results and brand details we upload, only to run simulations and reports for us. Data is not shared with other brands; cross-brand learning uses only anonymised, pooled category figures. No personal data of our customers is sent to AI models. We can withdraw this consent at any time from Settings, and our data will be deleted on request." The current text also carries a draft note saying it will be replaced by lawyer-reviewed text.
- With the consent permission: checkbox "We agree to the above on behalf of the brand".
- Otherwise (warning): "Consent must be given by the workspace Founder / CMO."

**Submit:** "Create brand" (new) or "Save". Edit permission only.

#### Tab: Ideal customer
1. **Status message** (optional): the result of the last action.
2. **Summary panel "Your ideal customer"**
   - Source badge: "Set by you", "From your description", "From your website" or "From your Meta results". If nothing is set: "Not set yet".
   - The target description, then the user's free text in quotes (if any).
   - Warning when the customer is B2C and has no minimum income: "Add a minimum household income (price level) below. Without it your audience includes every income level in India, and most people can't afford a premium product."
   - Footer: "Every new simulation starts with this customer; you can change it for a single run. PerfX builds people like them from Indian population data."
3. **Three ways to fill it** (edit permission only)
   - **"Describe them":**
     - Textarea (4 rows), placeholder "e.g. Working women 25–35 in Tier 2 cities who buy ethnic wear for festivals and weddings; price-conscious, shop on Instagram and Myntra."
     - Button "Turn into a profile" (pending label "Reading…"). AI turns the text into a profile.
   - **"Infer from your website":**
     - "We read your site and suggest the customer groups most likely to buy."
     - Button "Suggest from website" (pending label "Reading your site…").
   - **"Pull from Meta":**
     - "Who actually responded to your ads over the last 12 months, by age and gender."
     - If Meta is connected: button "Pull from Meta" (pending label "Pulling…").
     - Otherwise: "Connect Meta on the Data & connections tab first."
4. **Suggestion cards** (when there are suggestions). Each shows:
   - The label and source.
   - The target description.
   - The "why" text.
   - "Use this" (edit permission only): applies the suggestion.
5. **Card "Set it yourself":** the same target fields as wizard step 3 (E3). Button "Save customer" (edit permission only).

#### Tab: Competitors
**Card "Competitors to benchmark against"**
- **Intro:** "Save the brands you compete with. Open their live ads in Meta's Ad Library, download or screenshot the ones you want, upload them in Ad Creative as that competitor's ad, then run a test with your ads and theirs on the same simulated people."
- **One row per competitor:**
  - The name, with "{n} ad(s) uploaded · {instagram} · {website}".
  - **Familiarity.** With edit permission: a select "Well-known" / "Somewhat known" / "New / little-known" plus "Save". Otherwise it is shown as plain text.
  - "Find their ads ↗": opens Meta Ad Library (India, searched by name) in a new tab.
  - "Upload their ads" (creatives permission): opens the upload modal locked to this competitor.
  - "Remove" (edit permission).
- **Empty:** "No competitors yet."
- **Add form** (edit permission):

| Field | Type | Notes |
|---|---|---|
| "Competitor name *" | text, required, max 80 | placeholder "e.g. Mamaearth" |
| "How well-known to your customers" | select | "Well-known" / "Somewhat known" (default) / "New / little-known" |
| "Instagram (optional)" | text | "@handle" |
| "Website (optional)" | text | "brand.com" |

  - Button "Add competitor".

**Card "How the benchmark stays fair"**
- "Everyone in a benchmark test is new to both brands, so your ads don't get a head start from people who already know you."
- "Each competitor is shown as its own brand, as well-known as you set it here."
- "We never see a competitor's real results, so this compares how appealing the ads are, not how they performed."
- "Competitor ads stay private to your workspace. Use them only for testing, never republish them."

#### Tab: Data & connections
**1. Three status tiles**
- **"Ads Manager CSV":**
  - Status "Imported · {date}" or "Not imported yet".
  - "Past ads with spend, CTR, CPA and ROAS, matched to your creatives by ad name."
- **"Meta":**
  - Status "Connected · {meta user}", "Not connected", or "Coming soon" (Meta login not switched on).
  - Text when connected: "PerfX can build paused test campaigns in {account}. Nothing spends until you press Go live."
  - Text otherwise: "Log in with Meta so PerfX can build your micro-tests in your ad account, paused until you approve."
  - Button "Log in with Meta" (primary). It starts the Meta login. Shown if Meta login is on, Meta is not connected, and the user can deploy.
- **"Shopify":**
  - Status "Coming soon".
  - "Orders, products and prices, summed by city, never per person."

**2. Banners**
| Parameter | Type | Message |
|---|---|---|
| import_error | warning | "**Import didn't work.** {error}" |
| meta=connected | success | "Meta connected. Now choose the ad account and Page to use." |
| meta=cancelled | warning | "Meta login was cancelled." |
| meta=expired | warning | "That login link expired. Try again." |
| meta=no_access | error | "Your role can't connect Meta for this brand." |
| meta=failed | error | "Meta didn't accept the login. Try again, or check the app is set up." |
| meta=not_configured | warning | "Meta login isn't switched on for PerfX yet." |

**3. Card "Meta account for tests"** (only when connected)
- Header action "Disconnect" (deploy permission): disconnects Meta.
- **Fields:**
  - "Ad account": select, "Choose…" plus "{name} ({currency})".
  - "Facebook Page (the ads run as this Page)": select, "Choose…" plus Pages.
- Button "Save".
- Footer: "Login valid until {date | Meta ends it}. Your Meta login is stored encrypted and is never shown in PerfX."

**4. Card "Past ads and results"**
- Without consent: "Give data consent on the Profile tab before adding past ads."
- Without the upload permission: "Your role can view but not add past-ad data."
- **Otherwise, two options:**
  - **"Pull from Meta automatically"** (tag "Easiest"): "Every ad with spend, its results, and the images of your top 40 ads. Nothing to export."
    - If an ad account is chosen:
      - "How far back": select "6 months", "12 months" (default), "24 months", "Everything (37 months)".
      - Button "Pull my ads" (pending label "Pulling from Meta…").
    - Otherwise: "Log in with Meta above and choose your ad account to switch this on." (or "Available once Meta login is switched on for PerfX.")
  - **"Or drop any export":** "Any Ads Manager export works: ad, ad set or campaign level, any columns, CSV or Excel. Add several files at once. We keep everything and use what we can."
    - File picker: .csv or .xlsx, several allowed, required.
    - "Keep rows from": select "Last 12 months", "Last 24 months" (default), "All of it".
    - Button "Import" (pending label "Importing…").
- **Footnote:** "Ad-level rows are matched to your uploaded ads by name and power back-tests. Ad-set and campaign rows are kept as context. Data is used only for this brand, with your consent."
- **Import history table:** "Source", "Rows", "Matched to ads", "Added".

**5. Card "Data health"**
- Header action "Re-match creatives": re-links rows to creatives by name. Shown when there are rows and the user can upload.
- **Stats:**
  - "Rows imported" (hint: counts per level)
  - "With results" (hint "rows with CTR, results or ROAS")
  - "Ads ready to back-test" (hint "{n} ad-level rows · matched to your ad files", or "needs ad-level rows (Meta pull or Ads-tab export)")
  - "Spend covered"
- The data-health verdict (same three states as the header badge).

#### Tab: Consent & data rights
**Card "Data consent (DPDP)"**
- The consent text.
- Status "Consent given" or "No consent yet".
- Without consent: "Give consent on the Profile tab (Founder / CMO only)."

**Card "Data rights"** (shown if the user can consent or delete)
- "Withdraw consent" (destructive): needs consent to exist and the consent permission.
- "Delete all past-ad data" (destructive): needs rows to exist and the delete_data permission.

**Card "Delete this brand"** (delete_data permission)
- "Permanently deletes **{name}** and everything under it: profile, consent, past ads, creatives and their files, simulations, results and ledger. This can't be undone."
- A delete error banner when set.
- Field: Type "{name}" to confirm. It must match the brand name.
- Button "Delete brand permanently" (destructive).

---

### E18. `/settings` — Settings
**Header**
- Eyebrow: workspace name
- Title "Settings"
- Subtitle "Team, usage and integrations."

**Tabs**
- "Team" → `/settings`
- "Usage" → `?tab=usage`
- "Consent log" → `?tab=consent`
- A "Score API" tab exists but is hidden.

**Team tab — Card "Team"**
- **Table:** "Person", "Role", and an unlabelled action column.
  - **Person:** name (or email), " (you)" for the current user, and the email underneath.
  - **Role:** with manage_team, a role select (the four roles) and "Save". Otherwise the plain role label.
  - **Action:** "Remove": removes the member. Not shown for yourself.
- **Pending invites:**
  - "{email}" with an "invited" marker, and the role.
  - "Cancel": cancels the invite.
- **Invite form** (manage_team):
  - "Invite by email" (email, required)
  - "Role" (select of the four roles)
  - Button "Invite"
  - The invited person joins automatically when they sign in.
- **Without manage_team:** "Only the Founder / CMO can invite people or change roles."

**Usage tab — Card "Usage"**
- Stats "Simulations this month" and "Simulations all time".
- An AI-cost stat exists but is switched off.

**Consent log tab — Card "Data consent log"**
- Table: "Brand", "Version", "Given", "Withdrawn".

**Hidden "Score API keys" card** (not reachable): "Label" input, "Create key", a key table, "Revoke".

---

## F. Admin console (PerfX admins only)

Non-admins are redirected to `/home`. It is reached from the sidebar item "Admin console" (tag "team").

### F1. `/admin`
**Header**
- Eyebrow "PerfX team only"
- Title "Admin console"
- Subtitle "Everything across every workspace: users, brands, tests, the audience pool, AI spend and accuracy. Nothing here is visible to brands."

**Tabs** (`?tab=` value in brackets)
- "Overview" (default)
- "Accuracy" (accuracy)
- "Run monitor" (runs)
- "Back-test" (backtest)
- "Population" (personas)
- "Versions" (versions)
- "Access" (access)
- "Demo brand" (demo)
- "Website requests" (leads)
- "Letters of intent" (signups)

#### Overview
**Section "People"**
- "Users with access" (hint "{n} removed")
- "Active last 7 days"
- "Active last 30 days" (hint "signed in")
- "Access requests waiting":
  - When above 0 it is highlighted and links to `?tab=leads`, with the hint "see Website requests".
  - Otherwise the hint is "none".

**Section "Brands and usage"**
- "Workspaces" (hint "{n} brand · {n} agency · {n} master")
- "Brands"
- "Tests run"
- "Ads tested"

**Section "Audience and results"**
- "Audience pool"
- "Reactions collected"
- "Clear winners"
- "Brand's pick = winner"

**Section "Spend and accuracy"**
- "AI spend, all time"
- "AI spend, this month"
- "Predictions checked live"
- "Live hit rate": shows "Collecting" until there are 10 checks (hint "shown after 10 checks").

**Cards**
- **"Runs, last 14 days":** a daily bar chart.
- **"Every brand":** "Brand", "Workspace" (with its kind), "People", "Tests", "Finished", "AI spend", "Last test", "Added".
- **"Users"** (action "Manage access →" → `?tab=access`): "Email", "Workspaces", "Last sign-in", "Status" ("removed", "active" or "quiet").
- **"Latest tests"** (action "Run monitor →"): "Test", "Brand", "Status", "People", "Win chance", "AI cost", "Date".

#### Accuracy
- **Intro:** "PerfX team only. Brands never see this page. The bar to beat: …"
- **Card "Matchups called right · all back-tests, all brands"**
  - Tiles: "PerfX", "Plain AI (no audience)", "Our #1 was the real #1", "Progress to proof".
  - A pass-bar footnote, and a warning line for cross-ad-set results.
  - Empty: "No scored matchups yet. Run a back-test from the Back-test tab."
- **Card "What PerfX misreads · all back-tests":** "Ads where…", "Matchups", "PerfX right", "Over-rated", "Under-rated", "Reads as".
- **Group "Back-tests (past ads, real results hidden from the simulation)":** tiles "Back-tests scored", "Picked the real winner", "Order matches real (avg)", "Our #1 lands in real top half".
- **Group "Pilot results (tested in PerfX, then run live)":** tiles "Pilot tests with live results", "Picked the live winner", "Our pick vs brand's own pick", "Live CTR inside our range".
- **Card "Does our confidence mean anything?":** rows "High (winner in 80%+ of re-draws)", "Medium (60–80%)", "Low (under 60%)".
- **Card "Every scored test":** a 12-column table. Back-test names link to `/admin/backtest/{id}`.

#### Run monitor
- Card "Last 100 runs · total cost ₹{x}".
- Table: "Run" (back-tests link to `/admin/backtest/{id}`), "Brand", "Source", "Status", "Calls", "Failed calls", "Cost", "Created".

#### Back-test
This tab works on the brand selected in the sidebar.

**No brand selected**
- Card "Back-test": "Create or pick a brand first (top bar)…"
- Link "+ New brand" → `/brand?new=1`.

**Banners**
- Start error: "Couldn't start."
- Import error.
- Import success, or a warning that none of the rows are single ads.

**Brand strip**
- "Back-testing" and the brand name.
- "Switch brand in the top bar to back-test another one · + New brand".
- Status chips:
  - "Data consent given", or "No data consent yet: give it on Brand → Consent" (→ `/brand?tab=consent`)
  - "{n} creatives"
  - "{n} ads with results · {m} matched"

**Guide** (disclosure "How to prepare a back-test (step by step)"; open when there is no data). Sections:
- "0 · Pick the right ads"
- "1 · Export the results from Meta Ads Manager"
- "Columns to add"
- "2 · Download the creatives"
- "3 · Import into PerfX (this page)"
- "If something looks wrong"

**Card "1 · Upload the creatives"**
- Explanation, plus the "Upload creatives" button (opens the upload modal, E8).

**Card "2 · Upload the results"**
- File picker: csv or xlsx, several allowed.
- Checkbox "Replace earlier uploads for this brand (otherwise the same ads count twice)", on by default.
- "Only ads that started in the last": "6 months", "12 months", "24 months" (default), "5 years".
- Button "Import results". Afterwards the user returns to this tab.
- Separate button "Re-match ad names to creatives".

**Card "3 · Check the data and run"**
- **Filters** (apply on "Apply"):
  - "Score on": "CTR (link click-through)" / "ROAS" / "CPA (cost per result)"
  - "Compare within": "Same ad set (strict)" / "Same campaign (cross-ad-set, weaker)"
- In campaign mode, a warning "Cross-ad-set mode." note.
- Explanatory text.
- Empty: "No results uploaded yet for {brand}."
- **One block per ad set:**
  - Include checkbox with the group name and "{ok} of {n} ads usable · {k} matchups max", or "· needs 2+".
  - "Brand's own pick (from the brief, before launch):" select "Not known" plus the ads.
  - Table: "Ad", "Creative" ("matched" / "missing"), "Impressions", "Clicks", "CTR", "Results", "ROAS", "CPA", "Counts?" ("yes" or "No: {reason}").
- **Run fields:**

| Field | Type | Default / limits |
|---|---|---|
| "Name" | text | placeholder "Back-test · {brand}" |
| "Audience size" | select | "Quick: 200 people × 1", "Deep: 300 people × 2" |
| "Campaign type (who saw the ads)" | select | the five campaign types (A8) |
| "Cost cap (₹)" | number | 100–2000, step 50, default 1000, hint "Max ₹2,000 per back-test" |

- **Summary line:** "{n} ad sets · {m} ads · up to {k} matchups · … Estimated cost ≈ …". It warns when there are more than 30 ads.
- **Button "Run back-test":** starts the back-test, which runs with real results hidden.

**Card "Back-tests on {brand}"** (action "All brands →" → `?tab=accuracy`)
- Columns: "Back-test" (link, with a "cross-ad-set" marker), "Status", "Matchups", "PerfX right", "Plain AI right", "Date".
- Empty: "None yet."

#### Population
**Card "Persona set {v} · {n} personas ({h} hand-written, {g} generated)"**
- Warning: "TEST ONLY: fictional personas for demoing the tool. Hidden from brands. Replaced by the synthetic Indian population (public data + our question set) in V0."
- Enrich button: "Fill question set for {n} personas" (pending label "Enriching…"; "All personas filled" when done), plus "₹{x} so far".
- Link "Download CSV (for the master sheet)": downloads the personas.
- A "Question set …" note.

**Card "Population builder data ({version})":** the list of data sources.

**Card "Generate test personas for a segment"**
- "How many (max 20)": default 10
- "Age from", "Age to"
- "Gender": checkboxes F / M
- "Tier": checkboxes Tier 1–3
- "Interests": checkboxes
- "Languages"
- Button "Generate"

**Card "Personas"**
- Scrolling table: "Code" (with a "generated" marker), "Person", "Place", "Income / month", "Feed interests", "Profile".
- Profile is an expandable summary, or "Question set not filled yet · …".

#### Versions
**Card "Engine settings in use"** (two columns: setting and value). Rows:
- "Engine version"
- "Reaction prompt"
- "Copy prompt"
- "Tagging prompt"
- "Enrich / generate prompts"
- "Question set"
- "Persona set"
- "Reaction model"
- "Copy model"
- "Tagging model"
- "Personas per call"
- "Presets"
- "Cost cap per run"
- "Daily cap per workspace"

Plus a footnote.

#### Access
**Card "Give someone access"**
- "PerfX is invite-only: public sign-up is off…"
- Fields:
  - "Work email" (required, placeholder "name@brand.com")
  - "Name (optional)"
  - "Company (optional)"
- Button "Give access" (pending label "Giving…"), then a result message. This creates a login for that email.

**Card "People with access · {n}"**
- Columns:
  - "Email"
  - "Name / company"
  - "Workspaces"
  - "Added" ("by {x}")
  - "Last log-in" ("Never" if not yet)
  - "Status": "access removed" or "active"
- Action per row: "Remove access", or "Restore" for removed users.

#### Demo brand
**Card "Demo brand (for showing PerfX to people)"**
- A description of "**Kesar & Clay (sample)**", plus a flash message after actions.
- **No demo yet:** button "Build demo brand". It creates the demo brand and starts its 3 simulations.
- **Demo exists:**
  - Table: "Simulation" (link), "Status", "Progress", "AI cost".
  - Buttons:
    - "Open demo brand" (primary): switches to the demo brand.
    - "Finish demo (ledger, micro-test, questions, analysis)". Disabled until all 3 simulations are done (tooltip "Waits for all 3 simulations to finish"). Once finished it is replaced by a "finished" marker.
    - "Delete demo" (destructive).
  - Footer: "Switch between the demo and your real brands from the brand picker in the sidebar."

#### Website requests
**Card "Website contact requests · {n}"**
- Columns:
  - "When"
  - "Name" (role underneath)
  - "Email" (mailto link)
  - "Company"
  - "Topic" (default "demo")
  - "Ad spend"
  - "Message"
  - "Access": "done", or a compact "Give access" button ("Giving…" → "Access given")
- Empty: "No requests yet. They arrive from the Contact page on the website."

#### Letters of intent
**Card title with counts:** "Letters of intent · {n} confirmed ({b} brands · {a} agencies · {f} freelancers) · {w} waiting · {x} accepted · {r} rejected · {t} want a back-test"

- Note: "Accept and Reject only record your decision. Only Give access (asks you to confirm) creates a PerfX login."
- Button "Download CSV": downloads every letter of intent.

**Table columns**
1. "#"
2. "Signed + confirmed (IST)"
3. "Name / role"
4. "Email"
5. "Phone"
6. "Brand / agency": with a type marker Agency / Freelancer / Brand
7. "Legal name"
8. "Website"
9. "Category"
10. "Ad spend"
11. "Back-test"
12. "Note"
13. "Consents"
14. "Letter": disclosure "View letter" showing the signed text
15. "Decision"

**Decision cell**
- Status text "✓ Accepted" or "✗ Rejected".
- Buttons "Accept" and "Reject". These only record the decision.
- "Give access": asks for confirmation, "Give {email} a PerfX login now?", with "Yes, give access" / "Cancel".
- "Remove": asks for confirmation, "Yes, remove" / "Cancel". Afterwards the cell shows "Removed".

**Empty:** "No letters yet. They arrive from perfx.digimuse.in/early-access."

---

### F2. `/admin/backtest/{id}` — One back-test scorecard
**Header**
- Eyebrow link "← Back-test" → `/admin?tab=backtest`
- Title: the back-test name
- Subtitle "{brand} · scored on {KPI} · {n} ad sets · {m} ads · predictions locked {date}"

**Banners**
- Demo personas: "This back-test ran on fictional test personas, so it checks the pipeline, not accuracy."
- Campaign grouping (warning): "**Cross-ad-set back-test.** …"

**While running:** the same live view as a simulation (E4, item 6).

**When done**
- **Verdict box:** "**Verdict:** {text}". Its tone reflects a good, neutral or weak result.
- **Stats:**

| Label | Hint |
|---|---|
| "PerfX: matchups called right" | "{r} of {n} · 95% range … · coin flip = 50%" |
| "Plain AI (no audience)" (or "running…") | difference in points, "(bar: +x)", or "failed: …" |
| "Our #1 was the real #1" | |
| "Could this be luck?" ("<0.1%" or a %) | "chance a coin flip does this well or better" |

- **Card "PerfX vs the baselines":**
  - Rows "PerfX", "Plain AI (no audience)", "Brand's own pick", "Random".
  - Columns "Who picks", "Matchups right", "95% range", "Our #1 = real #1", "Value captured".
  - A footnote.
  - Button "Run plain-AI baseline" (or "Run plain-AI baseline again"). It reruns the baseline in the background and shows "Running in the background; refresh in a minute."
- **One card per ad set** (header "PerfX {r}/{p} matchups · {t} too close"):
  - "Real rank"
  - "Ad"
  - "Real {KPI}"
  - "Impressions"
  - "PerfX rank", with a "pick" marker showing whether PerfX's pick was right
  - "PerfX score"
  - "Plain AI rank"
  - "Brand pick" ("their pick" marker)
- **Card "Where PerfX got it wrong · {n}":**
  - Columns "Ad set", "Real winner", "Beat", "PerfX scores", "Plain AI" ("got it" / "also wrong").
  - Empty: "No misses." / "Nothing scored yet."
  - A footnote.
- **Card "What PerfX misreads":** same columns as on the Accuracy tab.
- **Disclosure "Left out · {n} ads":** ad name, group and reason.
- **Footer:** "Cost ₹{x} · {n} people × {r} · engine {v}"

**Legacy (old-format) back-tests**
- Header "Back-test (old format) · …".
- Stats "Rank correlation (Spearman)", "Simulated #1 is real rank", "Random pick hits #1".
- A note.
- Card "Simulated vs real": "Sim rank", "Real rank", "Ad" (with a "sim pick" marker), "Sim click", "Score", "Real CTR".

---

### F3. Admin-only elements on regular pages
- **Sidebar:** "Admin console" item.
- **Simulation page:**
  - The audience-quality label and note, plus "· {g} built during this run · {m} matched before".
  - The "Team only · pool too thin." warning.
- **Ledger:** the " · miss cause" column suffix and the "Miss cause (team only)" select.
- **Welcome:** the "PerfX master" workspace option.
- **Everywhere:** admins pass every permission check.
- **Built but switched off** (don't design unless revived):
  - Wizard "Team only · AI cost cap for this run (₹)"
  - Live-run cost line "Team only · AI cost ₹x of ₹cap · a/b calls"
  - Scoring-weights line
  - "Meta-delivery (exp.)" column
  - Settings "Team only · AI cost this month"
  - The Score API tab
  - Home "Reports ready" card
