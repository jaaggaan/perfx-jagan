# PerfX — Pre-V0 platform

The full PerfX tool with a **test-only audience** (100 fictional personas). It shows the end-to-end flow:
brand setup → past ads → creatives → simulation → results → approval → micro-test → ledger.
The real audience (AI twins / synthetic users) and the test layer (calibration, back-test proof) are added in V0.

> Every simulation result in Pre-V0 is labelled **"Demo, not a prediction"**.

## Stack

Next.js 16 (App Router) · Supabase (Postgres, Google + magic-link login, file storage) · Claude API · Vercel.

## Setup (about 30 minutes)

### 1. Supabase project
1. Create a project at supabase.com (region: Mumbai `ap-south-1`).
2. **SQL Editor** → paste and run **`supabase/setup_all.sql`** (everything below in one file), or run these files **in this order** one at a time:
   1. `supabase/migrations/0001_init.sql`
   2. `supabase/migrations/0002_roles.sql`
   3. `supabase/seed_test_personas.sql` (the 100 test personas)
   4. `supabase/migrations/0003_scoring_v2.sql`
   5. `supabase/migrations/0004_audience.sql` (copies the personas into set test-v2)
   6. `supabase/seed_test_v2_profiles.sql` (their 48 question-set answers)
   7. `supabase/migrations/0005_security.sql` (locks down database functions, share-link expiry, daily spend ceiling)
   8. `supabase/migrations/0006_api_grants.sql` (table access for signed-in users only; needed when the project was created with "Automatically expose new tables" off)
3. **Project settings → API**: copy the Project URL, `anon` key and `service_role` key.

### 2. Login
1. **Authentication → URL configuration**: set Site URL to your Vercel URL (e.g. `https://perfx-app.vercel.app`) and add `https://perfx-app.vercel.app/auth/callback` and `http://localhost:3000/auth/callback` to Redirect URLs.
2. **Authentication → Providers → Email**: on (magic link).
3. **Authentication → Providers → Google**: on. Create an OAuth client in Google Cloud Console (APIs & Services → Credentials → OAuth client ID → Web application), add the callback URL Supabase shows you as an authorised redirect URI, then paste the client ID and secret into Supabase.

### 3. Claude API key
console.anthropic.com → API keys → create one. Add a spend limit there as well.

### 4. Vercel
1. Import the GitHub repo.
2. Add environment variables (see `.env.example`): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `ANTHROPIC_API_KEY`, `NEXT_PUBLIC_SITE_URL`.
3. Deploy.

### 5. Background runs (every minute)
Vercel's free plan only allows daily cron jobs, so Supabase triggers the runner instead (free).
1. Add a long random `CRON_SECRET` in Vercel env vars and redeploy.
2. Open `supabase/cron_setup.sql`, replace the URL and secret, run it in the SQL Editor.

### 6. Buy-intent text matching (free, inside Supabase)
The "Buy intent" score turns each persona's own words into a 1–5 rating using Supabase's built-in free `gte-small` model. One-time setup with the Supabase CLI (`npm i -g supabase`, then `supabase login` and `supabase link`):
```bash
supabase secrets set PERFX_EMBED_SECRET=<long random string>
supabase functions deploy perfx-embed --no-verify-jwt
```
Add the same `PERFX_EMBED_SECRET` in Vercel env vars and redeploy. If this step is skipped, runs still work: Buy intent falls back to yes/no answers and the result card says so.

### 7. Make yourself an admin
Sign in once, then in Supabase **SQL Editor**:
```sql
update public.profiles set is_admin = true where email = 'you@example.com';
```
Admins see the **Admin** tab: run monitor, back-tests, test personas, versions.

### Local development
```bash
cp .env.example .env.local   # fill in the values
npm install
npm run dev
```

## Security
- **Encryption:** Supabase encrypts data at rest (AES-256) and in transit (TLS); Vercel serves the app over HTTPS only (HSTS header set); calls to Claude and Supabase go over TLS.
- **Access:** row-level security on every table; personas, reactions and run audiences are PerfX-admin only; storage bucket is private (signed links, 1 hour); signed-out users can't call any database function.
- **Secrets:** only the Supabase URL and anon key reach the browser. Service-role key, Claude key, cron and embed secrets are server-only. Score API keys are stored as SHA-256 hashes and shown once. `.env*` files are git-ignored.
- **Share links:** 144-bit random token, expire after 30 days, can be turned off, not indexed, no persona profiles.
- **Limits:** cost cap per run + daily AI spend ceiling per workspace (`PERFX_WORKSPACE_DAILY_CAP_INR`, default ₹2,000).
- **Errors:** API errors return a generic message; details go to server logs only.
- **AI data:** Anthropic does not train on API inputs by default and deletes them on its side within 30 days. No customer personal data is sent to Claude (only ad content, brand context and fictional personas).
- **Your accounts:** turn on 2-factor login for GitHub, Supabase, Vercel and Anthropic; keep the repo private; in Supabase → Database settings turn on **Enforce SSL**; set a spend limit in the Anthropic console.

## How a simulation runs
- **The audience sees the ad (engine 0.5, 18 Nov 2026).** Each persona call gets the ad image, or a video's key frames, before its own profile. Images are prompt-cached so repeat calls for the same ad are cheap. Needs migration `0017_creative_vision.sql` (run it in the SQL Editor; until then frames aren't saved and runs fall back to text).
- **Stage questions** per viewer: what they noticed first, stop, understood what's sold + the offer (yes / partly / no), hold, main doubt, click, buy intent in their own words, reason. Results show **First impression** (a guide from what viewers say, not eye-tracking) and **Got the message** per ad; the why + fix note uses both.
- **Too close to call**: when the top two ads' 90% ranges overlap, the Winner badge is replaced and the page says so.
- **Tag list v1** (`src/lib/tags.ts`): 29 tags in 9 groups (hook, visual, text, message, language, format, CTA, brand), auto-filled by Claude vision, editable, versioned (`tag_version`).
- Each option (10–30 per run) is shown to each persona in its own Claude call (Haiku 5.5), so personas judge alone and can't copy each other. 20 calls run in parallel per step (`PERFX_STEP_CONCURRENCY`); rate-limit errors are retried without using up an attempt.
- **Quick** = 50 personas × 1 run; **Deep** = 100 personas × 2 runs. Settings live in `src/lib/config.ts`.
- Work runs in small steps (so it fits Vercel's time limits): every minute in the background, and faster while the run page is open.
- Every run stores its engine, prompt, persona-set and model versions, every LLM call (tokens, ₹ cost) and every persona reaction.
- A hard ₹ cost cap per run stops it and reports what was collected.

## Audience (engine 0.4)
- **Persona question set** (`src/lib/personas/schema.ts`): 48 questions in 7 groups: extra demographics, psychographics, behaviour, media and content, Meta signals (life events, device/network, online roles, travel, migrant ties, engagement), questions and objections, ad preferences. Religion, caste, health, politics and sexuality are left out on purpose.
- **Persona set `test-v2`** = the 100 hand-written personas (copied from `test-v1`) + personas generated to fill audience gaps. Admin → Test personas: *Fill question set* (Claude fills the 48 answers per persona, ~₹0.05 each), *Generate for a segment*, *Download CSV*.
- **Target audience per run** (age, gender, tier, Meta interest categories, languages, income). If fewer people match than the preset needs (Quick 100, Deep 300), the run starts in *preparing* and generates more test personas for that audience (up to 300 per run, counted in the cost cap).
- **Campaign type** sets the audience mix (cold / warm / past buyers) and repeat views; all editable per run. Each person gets a situation line (e.g. "added an item to cart 4 days ago; has seen this ad twice"), so fatigue and retargeting show up in reactions.
- **Ranking = target audience, everyone counted equally** (how survey panels such as Kantar/System1/Zappi and Aaru-style simulations report). Each run's audience matches the brand's target and campaign mix.
- **Meta-delivery score (experimental)**: reactions weighted by a guess of who Meta would deliver each ad to (feed interests vs the ad's interest categories, engaged shopper, warm/past buyer). Shown in Detailed numbers only, not used for ranking. In V0 it is replaced by the brand's real Meta delivery breakdowns (age, gender, region, placement) and kept only if back-tests show it improves accuracy.

## How options are scored (scoring v0.3)
- **v0.3 (18 Nov 2026):** each viewer also gives a 0–100 chance to stop, keep watching and tap. Stage scores are the expected funnel from those chances (falls back to yes/no on older runs). **Deep** = 300 people, each answers twice, averaged per person before ranking. We did *not* lower the model's temperature: studies of LLM survey simulation find that makes answers less realistic.

### v0.2 (older runs)
| Stage | Score (0–100) | Real-world twin |
|---|---|---|
| Stop | % who stopped scrolling | thumb-stop rate |
| Hold | % of stoppers who kept watching | hold rate |
| Click | % of watchers who clicked | CTR on engaged views |
| Buy intent | watchers' own words about buying, matched to a 1–5 scale (SSR method, arXiv 2510.08338) | purchase intent survey |

- **Overall** = weighted geometric mean of the stages. With equal weights the order equals the full funnel (stop × hold × click × buy).
- **Goal weights** (draft, in `src/lib/engine/scoring.ts`): Pick winner 25/25/25/25 · Test angle 30/30/30/10 · Test offer 15/15/30/40 · Back-test ⅓/⅓/⅓/0 (= simulated CTR).
- **Range** = 90% range from re-sampling the audience 400 times; **#1 chance** = how often the option wins those re-samples; **confidence** = high (range ≤ 8 points), medium (≤ 16), low.
- **Why + fix**: after ranking, one Haiku call per option writes the verdict, reasons (quoting viewers) and one concrete fix. Skipped for Score API, back-test and capped runs.
- **Ask the audience**: up to 5 follow-up questions per run to the same personas, summarised into themes.
- **Share**: read-only link `/share/<token>` (can be turned off) and Download PDF (browser print).

## Score API (gym-ready interface)
Create a key in **Settings → Score API keys** (Founder/CMO or Agency strategist). Send 1–30 options per request:
```bash
curl -X POST https://YOUR-APP/api/v1/score \
  -H "Authorization: Bearer pfx_..." -H "Content-Type: application/json" \
  -d '{"brand_id":"...","preset":"quick","options":[{"label":"A","description":"Reel: founder face-to-camera, Hindi..."}, ...]}'
# then poll
curl https://YOUR-APP/api/v1/score/SIMULATION_ID -H "Authorization: Bearer pfx_..."
```

## Where things are
| Area | Path |
|---|---|
| Database schema + access rules | `supabase/migrations/0001_init.sql` |
| Test personas | `supabase/seed_test_personas.sql` |
| Settings, presets, prices, versions | `src/lib/config.ts` |
| Simulation engine | `src/lib/engine/run.ts` |
| Prompts | `src/lib/engine/prompts.ts` |
| Auto-tagging, copy generation | `src/lib/engine/tagging.ts`, `copy.ts` |
| Screens | `src/app/(app)/…` |

## Roles
| Action | Founder/CMO | Perf marketer | Creative lead | Agency strategist |
|---|---|---|---|---|
| Team, roles, invites | ✓ | | | |
| API keys | ✓ | | | ✓ |
| Consent give / withdraw | ✓ | | | |
| Delete brand data | ✓ | | | |
| Brand profile edit | ✓ | ✓ | | ✓ |
| Past-ad CSV upload | ✓ | ✓ | | ✓ |
| Upload / tag creatives | ✓ | ✓ | ✓ | ✓ |
| Run simulations | ✓ | ✓ | | ✓ |
| Blind pick | ✓ | ✓ | ✓ | ✓ |
| Approve options | ✓ | ✓ | | ✓ |
| Studio, hypotheses | ✓ | ✓ | ✓ | ✓ |
| Deploy / test plans | ✓ | ✓ | | ✓ |
| Ledger edit | ✓ | ✓ | | ✓ |
| View everything | ✓ | ✓ | ✓ | ✓ |

Enforced in server actions (`src/lib/permissions.ts`) and in the database (`0002_roles.sql`). PerfX admins can do everything.

## Known limits in Pre-V0
- Audience = fictional test personas; results are demos, not predictions.
- No calibration, so "simulated click rate" is not a CTR forecast; ledger hit/miss is set by hand.
- Goal weights and confidence thresholds are drafts, not fitted to data (calibration comes in V0).
- The text-matching model (gte-small) is English; personas are asked to state buying intent in plain English.
- Runs from before scoring v0.2 show no stage bars.
- Campaign-type mixes and repeat-view shares are starting guesses; delivery weights are experimental and not used for ranking, to be replaced by each brand's Meta numbers and calibrated in V0.
- Generated personas are fictional and AI-written; the V0 population is built from public Indian data + our question set.
- Videos are judged from key frames (0s, 0.5s, 1.5s, 3s, middle, last) pulled in the browser at upload, plus optional spoken words. Videos uploaded before 18 Nov 2026: open the creative and press **Read key frames**. Without frames, the written description is used.
- Meta and Shopify are CSV / manual (API needs Meta App Review, V1).
- No email or WhatsApp notifications.
- The DPDP consent text is a draft; replace it with lawyer-reviewed text before real pilots.
