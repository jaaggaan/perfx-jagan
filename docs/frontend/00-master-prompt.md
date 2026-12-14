# MASTER PROMPT: PerfX front end

You are a senior product designer and front-end engineer. Redesign and rebuild the front end of **PerfX**, a B2B SaaS that predicts which Meta (Instagram/Facebook) ad will win before a brand spends money. It does this by showing the ads to hundreds of simulated Indian shoppers (AI "persona twins") and ranking the ads by how many would stop, watch, click and buy.

Attached are two inventories of the current product, read straight from the source code:
- `02-site-auth-design-system.md`: public website, login and onboarding, and the full design system (tokens, components, motion).
- `03-logged-in-app.md`: every logged-in page, section, button, form field, state and permission rule.

Treat the inventories as the **functional spec**. Every route, button, form field, state (empty, loading, running, paused, error, done) and permission rule in them must still exist in your version, with the same behaviour. You may improve layout, hierarchy, visuals, copy clarity and interaction design. Do not remove features or invent backend features.

## Product in one paragraph
A brand (or an agency running many brands) sets up a brand profile and ideal customer, uploads 2–30 ad creatives (posters first, video later), and starts a **simulation**. PerfX builds an audience that matches the target. Each simulated person sees each ad in a feed (sound off, mid-range Android) and reacts (stop, watch, click, add to cart, buy) with a short quote. While it runs, the user watches a live swarm of people reacting. Before seeing scores, the user makes a **blind pick** of which ad they think will win; this is the core proof metric. Then they see a ranked result with confidence ranges, stage winners (hook, hold, click, convert), takeaways, a detailed report, follow-up questions to the same audience, a creative brief from the winner, and a "micro-test" plan to confirm the winner with real money. A ledger tracks predictions against real results to prove accuracy over time.

## Users and roles
Founder / CMO, Performance marketer, Creative / brand lead, Agency strategist, plus internal PerfX admins (who see an "Admin console" and some team-only lines). Permissions are in section 0 of `03-logged-in-app.md`. Hide actions a role can't take; don't just disable them.

## Information architecture (keep it)
**Public site:** `/`, `/about`, `/pricing`, `/contact`, `/early-access` (letter of intent and OTP), `/privacy`.
**Auth:** `/login` (email OTP, optional Google), `/signup` (request access, invite-only), `/welcome` (create workspace: brand, agency, or admin master).
**App sidebar:** Home, Discovery, Simulations, Ad Creative, Deploy, Reports, Ledger, Brand, Settings (bottom), Admin console (admins only). There is a brand switcher for agency and master workspaces, and a "+ New simulation" button in the top bar.
**Key flows:**
1. `/simulations/new`: a 6-step wizard.
   - Steps: goal → ads → audience (campaign type, age, gender, location tiers/cities, sector, interests) → placement and timing → depth (Auto / Quick / Deep, with cost estimate) → review and run.
2. `/simulations/[id]`: the heart of the product.
   - **Running:** stage pills, a persona swarm (dots coloured waiting / scrolled past / stopped / clicked / would buy), live counters, a "What people are saying" quote feed, and a **Live leaderboard** (only after the blind pick).
   - Controls: Pause / Resume / Stop and see results / Cancel run.
   - **Blind pick gate** before results.
   - **Results:** report tiles, key takeaways, a funnel table (saw → stopped → watched → would click → cart → buy), your pick vs the audience's pick, stage winners, a ranked grid with score, range, "wins X% of re-runs", confidence badge and "Too close to call", then the detailed table, "Ask the audience" (up to 5 follow-up questions), share link, approve, and "Download PDF".
   - Header actions: Brief from winner, Plan micro-test, Run again, Detailed report.
3. `/simulations/[id]/report` and `/brief`; `/share/[token]` (public, read-only result).
4. Creative library (`/creative`, upload modal, `/creative/[id]`) and Studio (`/creative/studio`), which generates new ads from a winner's brief.
5. Deploy (micro-tests), Discovery (past performance, insights, ideas to test, benchmarks), Ledger (prediction vs actual), Reports, Brand (tabs: Profile, Ideal customer, Competitors, Data & connections, Consent & data rights), Settings (team, API keys).

## Design direction
- **Dark only.** Keep the identity:
  - Near-black ground (#05060a / #06070a) with glass panels.
  - Violet primary (#8b7bff, button gradient #a99cff → #7b68f5).
  - Cyan = stopped (#3ddcff), violet = clicked, lime = would buy (#b6f36a).
  - Signature gradient text from #a99cff via #3ddcff to #b6f36a on one key phrase per headline.
  - Geist Sans and Geist Mono; mono for numbers, eyebrows and data.
- The persona swarm / globe of dots is the brand's hero visual. Make the live run screen feel alive: people popping up with reactions. That is what users came to watch.
- **Honesty is a feature.** Every score shows its range and confidence. "Too close to call" and "Too early to call" must be prominent, not hidden. Results say they are simulated predictions, not live results.
- Indian context: ₹, lakh, Tier 1/2/3 cities, Hinglish in quotes.
- Plain English copy. Short sentences. No jargon on user-facing screens (admin screens can be denser).
- Accessible: WCAG AA contrast, keyboard reachable, `prefers-reduced-motion` respected, and charts that don't rely on colour alone.
- Responsive. Desktop first for the app; the marketing site and the run/results pages must work well on mobile.
- Print-friendly results (Download PDF uses `window.print()`).

## Tech constraints (if you produce code)
- Next.js (App Router), React server and client components, Tailwind CSS v4 with CSS variables (`@theme inline` in `globals.css`), GSAP for motion.
- Data comes from Supabase and server actions that already exist. Keep the same props and actions and change presentation only.
- Keep the routes and the server action names listed in the inventories.

## What to deliver
1. A short design rationale (what you changed and why), at most 1 page.
2. The design system: tokens, type scale, spacing, components (Button variants, Badge tones, Card, Stat, Tabs, Field, EmptyState, Banner, Table), with states.
3. Screen designs or code for these, in priority order:
   1. Run screen (live)
   2. Results
   3. Wizard
   4. Home
   5. Creative library and upload
   6. Brand
   7. Remaining app pages
   8. Marketing site
   9. Auth
4. For every screen: empty, loading, error and permission-limited states.
5. A list of anything in the inventories you found confusing, redundant, or worth merging, as suggestions only; don't silently drop it.

Start by restating the core user journey (set up brand → upload ads → run → watch live → blind pick → results → act on the winner) in 5 lines. Then go screen by screen.
