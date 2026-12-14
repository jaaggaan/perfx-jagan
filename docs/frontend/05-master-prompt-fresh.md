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
