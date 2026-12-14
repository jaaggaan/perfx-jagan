# PerfX logged-in app: UI inventory

Everything below was read from the source under `/Users/user/Desktop/perfx-jagan/src`. Quoted text is copied from the JSX. `{x}` stands for a dynamic value.

**How permissions work** (`src/lib/permissions.ts`). `can(ctx, perm)` returns true for every PerfX admin (`ctx.isAdmin`, from `profiles.is_admin`). Otherwise it checks the user's role:

| Permission | Roles |
|---|---|
| manage_team, consent, delete_data | Founder / CMO only |
| api_keys | Founder / CMO, Agency strategist |
| edit_brand, upload_past_ads, run_simulations, approve, deploy, ledger_edit, ask_audience, share_results | Founder / CMO, Performance marketer, Agency strategist |
| creatives, blind_pick, studio | all four roles (adds Creative / brand lead) |

Role labels (`ROLES`): "Founder / CMO", "Performance marketer", "Creative / brand lead", "Agency strategist".

**Redirects.** `requireBrand()` sends users with no workspace to `/welcome` and users with no brand to `/brand?new=1`. `requireAdmin()` sends non-admins to `/home`.

---

## 0. Visual system

**Fonts** (`src/app/layout.tsx`): Geist Sans (body, `font-sans`) and Geist Mono (`font-mono`, used for numbers, counters and percentages). `<html data-theme="dark">` is hard-coded, so the app is **dark only**.

**Styling:** Tailwind v4 via `@import "tailwindcss"` and `@theme inline` in `src/app/globals.css`. There is no tailwind config file. Every colour utility reads a CSS variable.

**Dark palette:**

| Token | Value |
|---|---|
| ground (page background) | `#06070a` |
| panel | `#0d0f15` |
| sidebar | `rgb(8 9 13 / .75)` |
| surface (`bg-white`) | `rgb(255 255 255 / .035)` |
| line | white at 7% |
| line-strong | white at 14% |
| fg | `#edeff4` |
| muted | `#a1a9b8` |
| faint | `#8f98a8` |
| ink (text on bright buttons) | `#0b0820` |

- **Accents:** cyan `#3ddcff`, violet `#8b7bff`, lime `#b6f36a`. Their "-ink" text versions are `#7fe7ff`, `#b4a9ff`, `#cff79a`.
- **Indigo scale:** indigo-50/100/200 are violet at 12% / 18% / 30%; indigo-500/600 `#8b7bff`; indigo-700 `#b4a9ff`; indigo-900 `#d4ccff`.
- **Emerald:** `#4ade80` / `#a7f3b5`. **Amber:** `#fbd38d`, tints at 10% / 18% / 35%. **Red:** `#f87171` / `#fca5a5`.
- **Stone scale:** stone-50…300 are white overlays at 3% / 5.5% / 8.5% / 14%; stone-400…900 are greys, light to near-white.
- **Swarm dots:** wait `#232836`, past `#4b5468`, stop `#3ddcff` (cyan), click `#8b7bff` (violet), buy `#b6f36a` (lime, with glow).
- A light palette exists under `:root` but is never used.

**Effects:**
- `.aurora`: a fixed background of two radial gradients, violet top-right (`rgb(139 123 255/.2)`) and cyan bottom-left (`rgb(61 220 255/.09)`).
- `.glass` (panels): background `linear-gradient(180deg, white 4.5% → 1.2%)`, 1px border at white 8%, no shadow. There is deliberately **no backdrop blur** on panels. Only the sidebar (`backdrop-blur-2xl`) and the top bar (`bg-ground/60 backdrop-blur-xl`) blur.
- `.glass.lift` (stat cards): a 2px gradient line on top (cyan → violet → lime); on hover the card lifts 2px and gets a violet shadow.
- `.btn-primary`: vertical gradient `#a99cff` → `#7b68f5`, dark text `#0b0820`, violet ring and glow, brightness 1.06 on hover.
- `.btn-go` (only "Run simulation"): lime gradient `#a3e05a` → `#6fbf2a`, text `#0b1a05`.
- `.eyebrow`: 11px uppercase, tracking 0.08em, faint colour, weight 500.
- `.input`: rounded-xl, border line-strong, bg panel, px-3 py-2.5, text-sm; on focus an indigo-500 border and indigo-200 ring. Selects get a custom chevron.
- `.label`: text-xs, medium, stone-600, mb-1.5.
- `.table`: th text-xs faint, left-aligned, border-b; td py-3, top-aligned; rows highlight on hover.
- Checkboxes and radios use `accent-color: violet`. Text selection is violet at 30%.
- Corner radii: cards rounded-2xl, buttons and inputs rounded-xl, badges rounded-full.

**Motion:** GSAP for the home hero (rise-in, floating orbs) and the persona swarm (pop and elastic animations). Pulsing cyan "live" dots: `h-2 w-2 animate-pulse rounded-full bg-cyan shadow-[0_0_10px_var(--c-cyan)]`.

**Logo** (`src/components/wordmark.tsx`): the "perf" wordmark, slanted, in currentColor, plus an "X" with a violet → cyan gradient stroke. Shown at 36px in the sidebar.

### Shared UI kit (`src/components/ui.tsx`, `button.tsx`, `button-styles.ts`, `submit-button.tsx`, `thumb.tsx`)

- **`PageHeader`** `{eyebrow?, title, subtitle?, actions?}`: optional eyebrow, then h1 (text-3xl semibold, tracking -0.03em), then a 15px muted subtitle. Actions sit on the right, wrapping.
- **`Card`** `{title?, actions?}`: `section.glass rounded-2xl`. The title is a 15px semibold h2 with actions on the right; body padding p-5.
- **`Button`** `{variant, type, name, value, disabled, formAction}`: h-10 rounded-xl px-4 text-sm. While the form submits it disables itself and shows a spinner.
- **`PendingButton`**: same lock-and-spinner behaviour, but takes a custom className.
- **`SubmitButton`** `{pending}`: while busy, the label is replaced by the `pending` text and a spinner shows. Variants: primary or secondary.
- **Variants** (`buttonStyles`):
  - `primary`: btn-primary, semibold.
  - `secondary`: border line-strong, bg stone-50, hover stone-100.
  - `danger`: border red-200, red-600 text, hover red-50.
  - `report`: emerald-500 → teal-500 gradient, white text, green glow.
  - `ghost`: stone-600 text, hover stone-100.
- **`LinkButton`** `{href, variant}`: the same look as Button, but a link.
- **`ReportButton`** `{simulationId, size sm|md, label="Detailed report"}`: green "report" style with a bar-chart icon. Links to `/simulations/{id}/report`.
- **`Badge`** `{tone: gray|green|amber|red|indigo}`: 22px-high pill, text-xs, medium.
- **`Field`** `{label, hint}`: a `<label>` wrapper with the `.label` text and an optional xs stone-400 hint.
- **`DemoBanner`**: sky-tinted rounded box with a dot. Default text: "Simulated predictions, still being checked against live results. Use them to shortlist ads, then confirm the winner with a small live test."
- **`EmptyState`** `{title, children, action}`: dashed border box with a 140px ambient persona-swarm illustration, the title, muted text, and an optional action.
- **`Stat`** `{label, value, hint}`: glass + lift card with an eyebrow label and a 3xl value.
- **`Tabs`** `{tabs:[{key,label,href,count?}], active}`: segmented control made of links (each tab has its own URL). The active tab is "raised" (bg-white, ring); counts show in mono 11px.
- **`BarList`**: horizontal bars. The first bar is violet → lime, the rest cyan → violet.
- **Formatters:** `pct` (e.g. "12.3%", "–" when empty), `inr` (e.g. "₹1,23,456", en-IN), `date` (e.g. "9 Dec 2026").
- **`Thumb`** `{url, kind, name, size sm|md|tall}`: image, video, or a placeholder with an icon and the kind name.
- **Inline banner pattern used everywhere:** `rounded-2xl border px-4 py-3 text-sm`.
  - Green success: border emerald-300, bg emerald-50, text emerald-800.
  - Amber warning: border amber-300, bg amber-50, text amber-900, usually with a bold first sentence.
  - Red: border red-200, bg red-50, text red-700.

---

## 1. App shell: `src/app/(app)/layout.tsx` + `src/components/nav.tsx`

**Purpose:** wraps every logged-in page. Redirects to `/welcome` if the user has no workspace.

**Left sidebar** (sticky, 248px wide, full height, `bg-sidebar backdrop-blur-2xl`, hidden when printing), top to bottom:

1. **Logo** linking to `/home` (aria-label "PerfX home").
2. **Brand context.** It depends on the workspace type:
   - *Brand workspace* (`workspace.kind === "brand"`): eyebrow "Brand", then the brand name (15px semibold). Not editable.
   - *Master or agency workspace*: an eyebrow with the workspace name, or "Master · {name}" / "Agency · {name}". Below it, the **brand select** (`select#brand-select`, name `brand`, sr-only label "Brand", class `input h-11`). It lists every brand, plus an extra option "+ Add a brand" (agency/master only). Changing it auto-submits to the server action `switchBrand`.
3. **Main nav** (`SideNav`). Each item is a link, h-10 rounded-xl, with an 18px stroke icon. The active item gets an indigo-200 border and an indigo-100 → transparent gradient; it is active on an exact match or any child path.
   - "Home" → `/home`
   - "Discovery" → `/discovery`
   - "Simulations" → `/simulations`
   - "Ad Creative" → `/creative`
   - "Deploy" → `/deploy`
   - "Reports" → `/reports`
   - "Ledger" → `/ledger`
   - "Brand" → `/brand`
   - Pinned to the bottom: "Settings" → `/settings`
   - **Admin only:** "Admin console" → `/admin`, with a small mono tag "team".
4. **User card** (glass): a round avatar with the first letter of the email (indigo gradient), the email, and the role label (11px). On the right, an icon-only sign-out button (aria-label and title "Sign out"), a form that POSTs to `/auth/signout`.

**Top bar** (`TopBar`, sticky, h-16, `bg-ground/60 backdrop-blur-xl`, bottom border):
- **Left:** the page title in stone-500 text-sm. It comes from the first matching path prefix: "New simulation" (`/simulations/new`), "Simulations", "Studio" (`/creative/studio`), "Ad Creative", "Discovery", "Deploy", "Reports", "Ledger", "Brand", "Settings", "Admin console", "Home". The fallback is "PerfX".
- **Right:** "+ New simulation" (a plus icon followed by the text "New simulation"), btn-primary h-9, links to `/simulations/new`. Shown only when `can(run_simulations)` and the current path is not `/simulations/new`.

**Main area:** `max-w-[1280px] px-8 py-8`. The aurora background sits behind everything.

**Loading** (`(app)/loading.tsx`): a centred 3D globe of people (`PeopleGlobe`, 420 dots) with pulsing text "Gathering your audience…".

---

## 2. `/home` — `src/app/(app)/home/page.tsx`

**Purpose:** brand dashboard (what is running, what needs review, setup progress, recent tests).

**No brand selected:** PageHeader with eyebrow "Welcome", title "Let's set up your first brand", subtitle "It takes about two minutes: name, category, who you sell to." Below it, LinkButton "Add a brand" → `/brand?new=1`.

**Normal view, top to bottom:**

1. **PageHeader.**
   - Eyebrow: today's date, e.g. "Tuesday, 9 December" (IST).
   - Title: the brand name.
   - Subtitle: a " · " joined summary built from "{n} simulation(s) running", "{n} report(s) waiting for review" and "{n} live test(s)". If there is nothing, it says "Nothing waiting on you. Test a new set of ads when you're ready."
2. **Home hero** (`src/components/home-hero.tsx`). A rounded-3xl dark "stage" (`bg-[#07080c]`) with three floating blurred orbs (violet, cyan, lime).
   - Left column:
     - Eyebrow (cyan): "{brand} · simulated Indian audience".
     - H2: "Know which ad wins " plus a gradient span (violet → cyan → lime) "before you spend."
     - Paragraph: "Simulated shoppers scroll a real-looking feed, stop, watch, click and tell you why. You get a ranked report in minutes."
     - Buttons:
       - "Test new ads" (btn-primary h-11) → `/simulations/new`. Only if `canRun`.
       - If a run is live: "Watch “{live.name}” · {pct}%" (pulsing cyan dot) → `/simulations/{id}`.
       - Otherwise: "See who you sell to" (outlined) → `/discovery`.
     - Legend dots: "Stopped scrolling" (cyan), "Clicked" (violet), "Would buy" (lime).
   - Right column: an ambient persona swarm (420px).
3. **Four stat cards** (glass lift):
   - "Running now": count; sub-text "{pct}% through “{name}”" or "No runs in progress".
   - "Waiting for review": count; sub-text "Make your blind pick, then approve".
   - "Live micro-tests": count; sub-text "Small real-money checks".
   - "Prediction accuracy": once 10 or more real predictions are checked, shows "{x}%" with "{n} predictions checked". Before that, shows "Collecting" (indigo) with "Shown after 10 predictions are checked against real results". (A "Reports ready" card exists in code but is disabled with `false ?`.)
4. **Two-column row:**
   - **When a run is live:** a big glass link card → `/simulations/{id}`, with a cyan glow. It shows a pulsing dot, eyebrow "Live", and on the right "{n} people" or "Building audience". Below: the run name (2xl), a progress bar (cyan → violet → lime), and a footer "Watch the audience react →" with "{pct}%".
   - **Otherwise:** a card with eyebrow "Next step" and the text "Pick 2–30 ads and see which one your audience would stop, click and buy for." Below, LinkButton "Start a simulation" → `/simulations/new` (only if `can run_simulations`).
   - **"Finish setup" checklist card:** eyebrow "Finish setup", a "{done}/{4}" counter, a progress bar, then four items. A done item shows a ✓ circle and struck-through text; an undone item is an indigo link.
     - "Give data consent" → `/brand`
     - "Import past ad results (CSV)" → `/brand`
     - "Upload your ads" → `/creative`
     - "Run your first simulation" → `/simulations/new`
5. **"Recent simulations"** (glass section, h2). Link "View all" → `/simulations`. Shows the latest 6, back-tests excluded.
   - Table columns: "Name", "Status", "Audience's pick", "Win chance", "Date", plus an unlabelled last column.
   - Name links to `/simulations/{id}`.
   - Status badge, first match wins:
     - "Running" (indigo) for preparing/running/aggregating/diagnosing.
     - Awaiting review (amber): "Approve ads" if the blind pick has been made, otherwise "Your pick needed".
     - "Stopped" (red) if failed.
     - Otherwise "Ready" (green).
   - Audience's pick: "Hidden until you pick" (still awaiting the pick), "No clear winner" (no signal), or the winner's label, else "–".
   - Win chance: "{x}%" or "–".
   - Last column: ReportButton size sm, label "Report", when the run is done/capped and the blind pick is made.
   - Empty state: "No simulations yet."

---

## 3. `/brand` — `src/app/(app)/brand/page.tsx` + `customer.tsx`

**Purpose:** brand profile, ideal customer, competitors, data imports and Meta connection, consent. Search params: `?tab=`, `?new=1`, plus flash params.

**Header:**
- **New brand** (`?new=1` or no brand): PageHeader with eyebrow "Brand", title "Add a brand", subtitle "One form: what the simulated audience needs to know about the brand." Only the profile form shows; no tabs.
- **Existing brand:** a 56px rounded tile with the first letter, an h1 with the brand name, and a muted line: category · "Known brand"/"New brand" · "{n}% COD" (fallback "Brand profile"). On the right, a data-health badge:
  - green "Enough history to tune predictions to your brand" (30+ ad rows with results)
  - amber "Some history: your data plus category data" (10+)
  - red "Little history: we start from category data"

**Flash banners** (driven by URL params):
- `saved`: "Saved." When `site_reading` is also set, it adds " Reading your website for products and prices in the background: refresh this page in about 30 seconds."
- `site_ok`: "Read the website: found {site_total} products, added {site_ok} new ones below. Check the list and prices, then save."
- `site_error` (amber): **"Couldn't read the website."** followed by the error.
- `imported` (green): "Pulled from Meta: " or "Imported ", then "{n} rows ({levels})." When `skipped` is set, an amber line "Skipped: {…}".

**Tabs:**
- "Profile, products, goals" → `/brand`
- "Ideal customer" → `/brand?tab=customer`
- "Competitors" → `/brand?tab=competitors`
- "Data & connections" → `/brand?tab=data`
- "Consent & data rights" → `/brand?tab=consent`

### Tab: Profile — Card "Brand profile"

- If the user can't edit: "View only: your role cannot edit the brand profile." The whole fieldset is disabled.
- Form → `saveBrand`, laid out in a two-column grid:

| Label (verbatim) | Control | Default / placeholder |
|---|---|---|
| "Brand name *" | text, required | brand name |
| "Website" (hint "We read it to learn your products and prices") | text | placeholder "https://" |
| "Category" | text | placeholder "e.g. Skincare, Snacks, Apparel" |
| "Brand stage" | select: "–", "New / little-known" (`new`), "Known brand" (`known`) | |
| "Products and prices" + faint " · one per line: Product name - price" (full width) | textarea, 3–10 rows | |
| "Average order value (₹)" | text | |
| "COD share of orders (%)" | text | |
| "Target cities" | text | placeholder "e.g. Pan-India, Lucknow, Jaipur" |
| "City tiers" | checkboxes: "Tier 1", "Tier 2", "Tier 3" | |
| "Ad languages" (hint "Comma separated") | text | placeholder "Hindi, English, Hinglish" |
| "Age range" | text | placeholder "22-40" |
| "Gender focus" | text | placeholder "All / Women / Men" |
| "Primary KPI" | select: "–", "ROAS", "CPA", "CTR" | |
| "KPI target" | text | |
| "Monthly Meta budget (₹)" | text | |

- **Website button** (top-right of the products label; `FetchSiteButton`, shown if `canEdit`). It submits the same form with `fetch_site=1`.
  - Label: "Fetch from website", or "Refresh from website" when products already exist.
  - While busy: "Reading website… (up to 30s)".
- **Website info box** (under the textarea, when there is data):
  - "From your website: {about}"
  - "{n} products read · prices ₹{min}–₹{max}, most around ₹{median} · {date}. The simulated audience sees these products and prices."
  - Amber, on failure: "Last website read failed: {error}"
- **Consent box** (shown unless consent is already given on an existing brand): heading "Data consent (DPDP)", then the full `CONSENT_TEXT` paragraph.
  - If `can consent`: checkbox `consent` with "We agree to the above on behalf of the brand".
  - Otherwise, amber: "Consent must be given by the workspace Founder / CMO."
- **Submit:** "Create brand" (new) or "Save". Only if `canEdit`.

### Tab: Ideal customer (`customer.tsx`, `CustomerTab`)

1. Optional status line with `customer_msg`.
2. **Summary panel** (glass):
   - Eyebrow "Your ideal customer".
   - Source badge (indigo): "Set by you", "From your description", "From your website" or "From your Meta results". If none: amber "Not set yet".
   - The target description in large type, then the quoted free text if any.
   - Amber warning when the customer is not B2B and has no minimum income: "Add a minimum household income (price level) below. Without it your audience includes every income level in India, and most people can't afford a premium product."
   - Faint footer: "Every new simulation starts with this customer; you can change it for a single run. PerfX builds people like them from Indian population data."
3. **Three cards** (only if `canEdit`):
   - **"Describe them":** textarea `text` (4 rows), placeholder "e.g. Working women 25–35 in Tier 2 cities who buy ethnic wear for festivals and weddings; price-conscious, shop on Instagram and Myntra." Button "Turn into a profile" (pending "Reading…") → `describeCustomer`.
   - **"Infer from your website":** "We read your site and suggest the customer groups most likely to buy." Secondary button "Suggest from website" (pending "Reading your site…") → `suggestFromWebsite`.
   - **"Pull from Meta":** "Who actually responded to your ads over the last 12 months, by age and gender." If Meta is connected: secondary button "Pull from Meta" (pending "Pulling…") → `suggestFromMeta`. Otherwise: "Connect Meta on the Data & connections tab first."
4. **Suggestion cards** (two-column grid, when there are suggestions): each shows the label (h3), a source badge, the target description and the "why" text. Secondary button "Use this" → `applySuggestion` (only if `canEdit`).
5. **Card "Set it yourself":** form → `saveCustomer` containing `TargetFields` (see §7), plus button "Save customer" (only if `canEdit`).

### Tab: Competitors

**Card "Competitors to benchmark against":**
- Intro: "Save the brands you compete with. Open their live ads in Meta's Ad Library, download or screenshot the ones you want, upload them in Ad Creative as that competitor's ad, then run a test with your ads and theirs on the same simulated people."
- **List**, one row per competitor:
  - Name, with a sub-line "{n} ad(s) uploaded · {instagram} · {website}".
  - If `canEdit`: an inline form → `updateCompetitor` with a select `familiarity` ("Well-known" / "Somewhat known" / "New / little-known") and a ghost button "Save". Otherwise, a familiarity badge.
  - Link "Find their ads ↗" opens Meta Ad Library in a new tab (country IN, searched by name).
  - If `can creatives`: an "Upload their ads" button, which opens the upload modal locked to that competitor.
  - If `canEdit`: ghost button "Remove" → `removeCompetitor`.
- **Empty:** "No competitors yet."
- **Add form** (if `canEdit`) → `addCompetitor`, four columns:
  - "Competitor name *" (required, max 80, placeholder "e.g. Mamaearth")
  - "How well-known to your customers" (select, default "Somewhat known")
  - "Instagram (optional)" (placeholder "@handle")
  - "Website (optional)" (placeholder "brand.com")
  - Button "Add competitor"

**Card "How the benchmark stays fair"** (bullets):
- "Everyone in a benchmark test is new to both brands, so your ads don't get a head start from people who already know you."
- "Each competitor is shown as its own brand, as well-known as you set it here."
- "We never see a competitor's real results, so this compares how appealing the ads are, not how they performed."
- "Competitor ads stay private to your workspace. Use them only for testing, never republish them."

### Tab: Data & connections

1. **Three status tiles** (glass):
   - **"Ads Manager CSV":** green badge "Imported · {date}" or grey "Not imported yet". Text: "Past ads with spend, CTR, CPA and ROAS, matched to your creatives by ad name."
   - **"Meta":** badge green "Connected · {meta user}", grey "Not connected", or amber "Coming soon" (when Meta isn't configured).
     - Text when connected: "PerfX can build paused test campaigns in {account}. Nothing spends until you press Go live."
     - Text otherwise: "Log in with Meta so PerfX can build your micro-tests in your ad account, paused until you approve."
     - Button "Log in with Meta" (btn-primary, a plain `<a>` to `/api/meta/connect`). Shown if Meta is configured, not connected, and `can deploy`.
   - **"Shopify":** badge "Coming soon". Text: "Orders, products and prices, summed by city, never per person."
2. **Banners:**
   - `import_error` (amber): **"Import didn't work."** followed by the error.
   - `?meta=` result messages:
     - `connected` (green): "Meta connected. Now choose the ad account and Page to use."
     - `cancelled` (amber): "Meta login was cancelled."
     - `expired` (amber): "That login link expired. Try again."
     - `no_access` (red): "Your role can't connect Meta for this brand."
     - `failed` (red): "Meta didn't accept the login. Try again, or check the app is set up."
     - `not_configured` (amber): "Meta login isn't switched on for PerfX yet."
3. **Card "Meta account for tests"** (only when connected):
   - Header action: ghost "Disconnect" → `disconnectMeta` (if `can deploy`).
   - Form → `saveMetaAccount`:
     - "Ad account": select, "Choose…" plus "{name} ({currency})".
     - "Facebook Page (the ads run as this Page)": select, "Choose…" plus pages.
     - Button "Save".
   - Footer: "Login valid until {date | Meta ends it}. Your Meta login is stored encrypted and is never shown in PerfX."
4. **Card "Past ads and results":**
   - Without consent: "Give data consent on the Profile tab before adding past ads."
   - Without upload permission: "Your role can view but not add past-ad data."
   - Otherwise, two panels:
     - **"Pull from Meta automatically"** with a green badge "Easiest". Text: "Every ad with spend, its results, and the images of your top 40 ads. Nothing to export."
       - If an ad account is chosen: form → `syncFromMeta` with "How far back" (select: "6 months", "12 months" (default), "24 months", "Everything (37 months)") and button "Pull my ads" (pending "Pulling from Meta…").
       - Otherwise: "Log in with Meta above and choose your ad account to switch this on." or "Available once Meta login is switched on for PerfX."
     - **"Or drop any export"** (dashed border): form → `importPastAds`. Text: "Any Ads Manager export works: ad, ad set or campaign level, any columns, CSV or Excel. Add several files at once. We keep everything and use what we can."
       - File input (`.csv,.xlsx`, multiple, required).
       - "Keep rows from" (select: "Last 12 months", "Last 24 months" (default), "All of it").
       - Secondary button "Import" (pending "Importing…").
   - Footnote: "Ad-level rows are matched to your uploaded ads by name and power back-tests. Ad-set and campaign rows are kept as context. Data is used only for this brand, with your consent."
   - Import history table: "Source", "Rows", "Matched to ads", "Added".
5. **Card "Data health":**
   - Header action: secondary "Re-match creatives" → `rematchPastAds` (only if there are rows and `canUpload`).
   - Stats:
     - "Rows imported" (hint: level counts)
     - "With results" (hint "rows with CTR, results or ROAS")
     - "Ads ready to back-test" (hint "{n} ad-level rows · matched to your ad files" or "needs ad-level rows (Meta pull or Ads-tab export)")
     - "Spend covered"
   - The health verdict badge.

### Tab: Consent & data rights

- **Card "Data consent (DPDP)":** `CONSENT_TEXT`, then a badge "Consent given" (green) or "No consent yet" (amber). Without consent: "Give consent on the Profile tab (Founder / CMO only)."
- **Card "Data rights"** (shown if `canConsent` or `canDelete`):
  - Danger "Withdraw consent" → `withdrawConsent` (needs consent and `canConsent`).
  - Danger "Delete all past-ad data" → `deletePastAds` (needs rows and `canDelete`).
- **Card "Delete this brand"** (if `canDelete`):
  - Text: "Permanently deletes **{name}** and everything under it: profile, consent, past ads, creatives and their files, simulations, results and ledger. This can't be undone."
  - `delete_error` banner when set.
  - Field `Type "{name}" to confirm` (input `confirm_name`), then danger "Delete brand permanently" → `deleteBrand`.

---

## 4. `/creative` (list) — `src/app/(app)/creative/page.tsx`

**Purpose:** creative library and grouped ad sets.

- **PageHeader:**
  - Eyebrow: brand name. Title "Ad Creative". Subtitle "Every ad is tagged automatically: hook, format, offer, angle, language, faces."
  - Actions:
    - LinkButton secondary "Studio" → `/creative/studio`.
    - **Upload button** (`UploadCreative`, label "Upload creatives", btn-primary). Preset competitor from `?competitor=`. "+ Add new competitor" is allowed only if `can edit_brand`.
- **Tabs:** "Library" (count) → `/creative`; "Ad sets" (count) → `/creative?tab=sets`.

**Library tab:**
- Status filter pills (links): "All", "draft", "simulated", "live", "winner", "competitor" (capitalised) → `/creative?status=…`.
- **Grid** (2–5 columns) of glass link cards → `/creative/{id}`:
  - Tall thumbnail with a status badge top-left. Tones: draft gray, simulated indigo, live amber, winner green, competitor amber ("Competitor · {brand}").
  - Name.
  - Sub-line: "Not tagged yet" (amber) or "language · angle · format" (fallback "Tagged").
- **Empty:** EmptyState "No creatives yet", "Upload images or videos. They are tagged automatically (hook, offer, angle, language, faces)."

**Ad sets tab** (two columns):
- **Card "New ad set"**, form → `createOptionSet`:
  - "Set name" (placeholder "e.g. Diwali hooks test")
  - "Creatives": scrollable checkbox list of all creatives
  - "Headline variants (optional)": textarea, hint "One per line. Each creative is combined with each variant."
  - "Offer variants (optional)": hint "e.g. 20% off / Free gift"
  - "Language variants (optional)": hint "e.g. Hindi / Hinglish / English"
  - Note: "Each ad is combined with each variant. A simulation takes 2 to 30 ads."
  - Button "Create set"
- **One Card per set:** title is the set name; header action ghost "Delete" → `deleteOptionSet`. Body: "{n} ads", a bullet list of labels, and secondary LinkButton "Simulate this set" → `/simulations/new?set={id}`.
- **Empty:** EmptyState "No ad sets yet", "Group ads with headline, offer or language variants to test them together."

### Upload modal (`src/components/upload-creative.tsx` + `drop-zone.tsx`)

The trigger is a button with `triggerLabel`. Opening it shows a full-screen dark overlay (`bg-black/60 backdrop-blur-sm`) with a panel (max-w-xl).

- **Title:** "Upload creatives", or "Upload {Competitor}'s ads" when locked to a competitor.
- **"Whose ads are these?"** select (hidden when locked): "Our brand's ads", "Competitor: {name}"…, and "+ Add new competitor" (if allowed).
- **Inline new competitor** (violet box):
  - "New competitor. You can set how well-known they are and edit details later in Brand → Competitors."
  - Fields "Name *", "Instagram", "Website".
  - Buttons "Save competitor" (busy "Saving…") and "Cancel".
- **Competitor note** (amber): "Screenshot or download their ad from Meta's Ad Library, then upload it here. It is kept private and used only for testing."
- **DropZone:**
  - "Drag images or videos here, or [Upload from computer]" (small btn-primary).
  - "JPG, PNG, WEBP, MP4, MOV · up to 50 MB each · select several at once".
  - Per-file errors: "{file}: not a supported type (JPG, PNG, WEBP, MP4, MOV)", "{file}: too big ({n} MB, max 50 MB)".
  - File list rows: 48px preview, editable name input (aria "Ad name"), kind select ("Image" / "Video" / "Carousel"), and a "×" remove button.
- **Hint for own ads:** "Name each file exactly like the ad name in Meta so past results link automatically."
- **Own-brand fields:**
  - "Offer" (placeholder "e.g. 20% off, free gift")
  - "What the ad shows (optional)": textarea, placeholder "Optional: the audience sees the image, or key frames of a video (0s, 0.5s, 1.5s, 3s, middle, end)."
  - "Spoken words / voiceover (videos, optional)": placeholder "What is said in the video, if anything. Most people scroll with sound off."
  - "Headline", "Caption / primary text", "Language" (placeholder "Hinglish")
- **Competitor fields:** "Ad Library link (optional, for your records)" (placeholder "https://www.facebook.com/ads/library/?id=…"), "Offer", and a collapsible "More details (optional)" containing the own-brand detail fields.
- **Error text:** red. Messages include "Add at least one file.", "Every file needs a name.", "Save or cancel the new competitor first."
- **Footer:**
  - "Cancel".
  - Primary button: "Upload", or "Upload {n} files" for several. Disabled with no files.
  - While busy the button shows a progress status: "Reading key frames ({i}/{n})…" (videos) or "Uploading and tagging ({i}/{n})…".

---

## 5. `/creative/[id]` — `src/app/(app)/creative/[id]/page.tsx`

**Purpose:** a single creative: preview, edit details and tags, AI variations, past results.

- **PageHeader:**
  - Eyebrow link "← Ad Creative" → `/creative`. Title: creative name.
  - Subtitle "Tags: " plus a badge: "not tagged yet" (amber), "checked by your team" (green) or "auto-tagged" (indigo).
  - Actions: secondary "Re-run auto-tag" → `autoTag`; danger "Delete" → `deleteCreative`.
- **`tag_error` banner** (amber): **"Auto-tag didn't work."** {error} "Try again in a minute; if it keeps failing, add a short description under the tags and save, so the audience can still read the ad."

**Two columns (280px + rest):**

**Left, the media panel:** a video player or a tall thumbnail. For videos:
- "What the audience sees (key frames)" followed by a 3-column grid of 9:16 frames captioned "{sec}s". With no frames: "No key frames yet: the audience only reads the description."
- **Key-frame button** (`ExtractFramesButton`): "Read key frames", or "Re-read key frames" if frames exist. Busy: "Reading frames…".

**Right, the edit form** → `updateCreative`:
- **Card "Creative":**
  - "Name (must match Meta ad name)"
  - "Status": select "draft", "simulated", "live", "winner"
  - "What the ad shows" (textarea)
  - "Headline", "Offer", "Language", "Primary text"
  - Videos only: "Spoken words / voiceover (optional)"
- **Card "Tags (v1)":** header note "Editing marks tags as checked by your team". Fields are grouped under eyebrows; each is a text input whose placeholder is the allowed values.
  - *Hook:* "Hook", "First frame shows", "Motion in first second", "Pattern break"
  - *Visual:* "Focal points", "Colour contrast", "Clutter", "Product visible by 1.5s", "People", "People's age band", "Setting"
  - *Text:* "On-screen text", "Headline words", "Readable on a small phone", "Captions"
  - *Message:* "Angle", "Offer", "Price shown", "Proof / trust"
  - *Language:* "Language", "Tone"
  - *Format:* "Format", "Length (sec)", "Aspect ratio", "Needs sound"
  - *CTA:* "CTA", "CTA position", "Urgency"
  - *Brand:* "Logo timing"
- Button "Save".

**Card "Make variations"** (header note "Copy + concept for each variant"):
- If `can studio`: form → `makeVariations`.
  - "What should change?": toggle pills (hidden checkboxes `axis`) for "Hook (first 3 seconds)", "Angle / message", "Offer", "Language", "Format", "Audience". The first two are checked by default.
  - "Variants per change": select 1 / 2 (default) / 3.
  - Button "Make variations" (pending "Writing variations…").
- Otherwise: "Your role can view variations but not make new ones."
- **Static "Coming soon" tile:** "Image and video variations", with "Resize to every placement, swap backgrounds and on-screen text, and generate new visuals from a winning ad."
- **One card per variation** (green tint when kept):
  - Axis pill, title, quoted hook.
  - Rows "On screen:", "Headline:", "Primary text:", "Visual:".
  - Collapsible "Script" listing "{sec}s shot — “text”".
  - If `can studio`:
    - Secondary "Keep", or "Kept ✓" when kept → `toggleVariationKeep`.
    - Then either a link "Open brief →" (→ `/creative/studio/{brief_id}`) if a brief exists, or ghost "Send to Studio" → `variationToBrief`.

**Card "Past results for this ad":**
- Table: "Ad name", "Start", "Spend", "CTR", "ROAS".
- Empty: "No past results linked. Import a CSV on the Brand page with this exact ad name."

---

## 6. `/creative/studio` — `src/app/(app)/creative/studio/page.tsx`

**Purpose:** a kanban of creative briefs plus new-brief creation. `?from={simId}` pre-fills from a simulation winner.

- **PageHeader:** eyebrow link "← Ad Creative", title "Studio", subtitle "Turn a winner's “why” into the next round of ads: a brief, AI hooks and copy, and a production request."
- **Card "Briefs from your tests":** a grid of link cards, each going to `/simulations/{id}/brief?kind=…&option=…`.
  - Title, then a badge: "Quote requested" (amber) or "Ready to share" (green).
  - "{kind} · from “{sim}”". Kinds: "3 variations of the winner", "Fixed version", "New angles".
  - Footer: "Asked our team {date}" or "Written {date}", then " · Open to share with your designer or get a quote →".
  - Empty: "Open a test's Detailed report and use the brief buttons under “What to do next”. Every brief lands here, ready to share with your designer or to get made by our team."
- **Three kanban columns** (glass), each with a coloured dot and a count:
  - "Briefs" (violet; status draft)
  - "In production" (amber; any other status)
  - "Ready to test" (lime; delivered)
  - Each item links to `/creative/studio/{id}`: title, then "angle · offer · language · format" (or "No details yet") · date.
  - Empty column: "Nothing here yet".
- **Card "New brief"** ("New brief from the winner" when pre-filled, with a green badge "Pre-filled from your simulation"). Form → `createBrief`:
  - "Title" (required)
  - "Angle" (placeholder "trust / price / quality…")
  - "Offer"
  - "Language" (placeholder "Hinglish")
  - "Format" (placeholder "Reel / static / carousel")
  - "Who it's for" (placeholder "e.g. Tier 2 women 25–34, COD buyers")
  - "Notes and fixes to apply" (textarea)
  - Button "Create brief"

---

## 7. `/creative/studio/[id]` — `src/app/(app)/creative/studio/[id]/page.tsx`

**Purpose:** one brief: AI copy generation and a production request.

- **PageHeader:** eyebrow link "← Studio", title: brief title, subtitle "angle · offer · language · format · segment".
- Notes paragraph in a glass box (if any).
- **Card "AI copy and hooks":**
  - Header action: secondary "Generate 5 more of each" → `generateForBrief`.
  - Three columns: "Hooks (first 3 seconds)", "Headlines", "Primary texts". Each line has a checkbox-style toggle button (aria "Keep this line" / "Remove from kept") → `toggleKeep`; kept lines are green.
  - Empty: "Generate hooks, headlines and primary texts from this brief. Kept lines go into the production request."
- **Card "Production request to the team":** form → `requestProduction`:
  - "Deliverables" (placeholder "e.g. 3 Reels 9:16 + 2 statics 4:5 using kept hooks")
  - "Due date" (date input)
  - Button "Send request"
  - Requests table: "Deliverables", "Due", "Requested", "Status". The status cell has a badge (green when delivered, amber otherwise), a select "requested" / "in production" / "delivered", and a text button "Update" → `setRequestStatus`.
  - Footer: "Delivered files are uploaded in Ad Creative and simulated before they ship."

---

## 8. `/simulations` (list) — `src/app/(app)/simulations/page.tsx`

**Purpose:** every simulation for the brand, back-tests excluded.

- **PageHeader:** eyebrow brand, title "Simulations", subtitle "Every test you've run and what the audience picked."
- **Tabs (with counts):**
  - "All" → `/simulations`
  - "Running" → `?f=running`
  - "Needs review" → `?f=review` (needs a pick, or done with no approval)
  - "Ready" → `?f=ready`
- **Table** (glass, min-width 860). Columns: "Simulation", "Goal", "Status", "Audience's pick", "Win chance", "People", "Date", "Report".
  - Name links to `/simulations/{id}`, with a sub-line "{n} ads · {preset}".
  - Goal labels: "Pick the winner", "Test an angle", "Test an offer", "Get leads (Lead Ads)".
  - Status badge, first match wins: "Running" (indigo), "Your pick needed" (amber), "Stopped" (red, failed), "Cancelled" (gray), "Paused" (amber), "Ready" (green).
  - Audience's pick: "Hidden until you pick", "No clear winner", or the label.
  - Report: ReportButton sm ("Detailed report") when done/capped and the pick is made; otherwise "–".
- **Empty:**
  - On "All": EmptyState "No simulations yet", "Upload your ads first, then pick 2 to 30 to compare.", action LinkButton "Start one" → `/simulations/new` (if `can run_simulations`).
  - Other filters: "Nothing here", "Try another filter."

---

## 9. `/simulations/new` — `page.tsx` + `src/components/sim-wizard.tsx` + `audience-fields.tsx`

**Purpose:** a six-step wizard that starts a simulation. The URL can carry `?set=`, `?hypothesis=` and `?error=`. Everything is one form posting to `startSimulation`; hidden steps still submit.

**Page frame:**
- PageHeader: eyebrow "Simulations", title "New simulation". Subtitle: "Testing the idea: {hypothesis}" when started from a hypothesis, otherwise "Six quick steps. Your audience reacts in a few minutes."
- `DemoBanner` with the default text.
- `?error` banner (amber): **"Couldn't start."** {error}.

**Layout:** step nav on the left (220px), main panel in the middle (min-height 560), summary aside on the right (260px).

**Step nav** (glass, buttons; you can jump to any step):
- Steps: "Goal", "Ads", "Audience", "Context", "Run size", "Review".
- Each has a number circle: filled indigo when current, "✓" when done, outlined when upcoming.

### Step 1 — "What do you want to find out?"
Sub: "This changes how we score: an offer test leans on buying, an angle test leans on attention."
- **"Name this test"**: text input, placeholder "e.g. Diwali creative test". Default "Test: {hypothesis}" when from a hypothesis.
- **Goal cards** (toggle buttons, two-column grid). Default "Pick the winner", or "Test an angle" when from a hypothesis.

| Goal | Description |
|---|---|
| "Pick the winner" | "Rank your ads and find the one to back with budget." |
| "Test an angle" | "Which message or hook pulls the most attention." |
| "Test an offer" | "% off vs free gift vs COD: which makes people buy." |
| "Get leads (Lead Ads)" | "For Meta Lead Ads (instant form): which ad gets people to share their name and phone number." Has a lime pill "New". |

### Step 2 — "Which ads should compete?"
Sub: "Pick 2–30 ads: whole sets, single ads, or both."
- **"Ad sets"** (eyebrow): toggle pills "{set name} · {count}". `?set=` pre-selects one.
- **"Single ads"** (eyebrow): a grid of thumbnail toggle cards.
  - Each card shows the name, "Not tagged yet" (amber) if untagged, a ✓ corner when selected, and a "Competitor" amber chip when selected and marked as a competitor's ad.
  - Under a selected card:
    - If uploaded as a competitor's ad: "{Competitor}'s ad".
    - Otherwise: a checkbox "Competitor's ad", plus a select "Which competitor?" listing saved competitors (when there are any).
  - Empty: "No ads yet. Upload them in Ad Creative first."
- **"Competitor benchmark"** box (amber; shown when any selected ad is a competitor's):
  - "Brand for unlisted competitor ads": input, placeholder "e.g. Mamaearth". If no competitors are saved, a link "Save competitors on the Brand page" → `/brand?tab=competitors`.
  - Checkbox, default on: **"Fair comparison"** "(recommended): everyone is new to both brands, so your ads don't get a head start from people who already know you. Untick to keep your warm and past-buyer viewers."
  - Faint: "Each competitor ad is shown as that brand's ad. The report adds “You vs them”."
- **Counter:** "{n} selected". When out of range, amber " · pick between 2 and 30".

### Step 3 — "Who should see them?"
Sub: "Set it up like a Meta ad set. We draw matching people from the simulated Indian population." The fields come from `AudienceFields`:
- **"Campaign type"**: radio cards, three columns.

| Option | Description |
|---|---|
| "Prospecting" (default) | "New customers who haven't engaged with the brand." |
| "Retargeting" | "Site visitors, cart drops, video viewers, page engagers." |
| "Retention / repeat purchase" | "Past buyers, plus some engaged people." |
| "Advantage+ sales" | "Meta mixes new and existing people on its own." |
| "Launch / awareness" | "Brand-new product or brand; everyone is new." |

- **"Audience mix (%)"**: three number inputs (0–100) whose values reset when the campaign type changes:
  - "Cold (never engaged)"
  - "Warm (visited / watched / carted)"
  - "Past buyers"
  - Helper text: "Adds up to {n}%; it will be scaled to 100%." (amber, only when the total isn't 100), then "Repeat views for {type}: {a}% see the ad for the first time, {b}% for the 2nd, {c}% for the 3rd+ (fatigue applied). Starting guesses, to be replaced by your Meta numbers."
- **`TargetFields`** (also used on Brand → Ideal customer), pre-filled from the brand's ideal customer:
  - Label "Who you're selling to", with the note "Filled from your Brand page. Change it for this run only if needed."
  - Segmented radio: "Consumers (B2C)" / "Businesses (B2B)".
  - Number inputs "Age from" (13–80, placeholder 18) and "Age to" (13–90, placeholder 65).
  - "Gender" checkboxes: "Women", "Men".
  - "City tier" checkboxes: "T1", "T2", "T3", "Rural".
  - **B2C only:**
    - "Audience pool": select "General consumers" / "Real estate: people in the market for property".
    - "Sector (general pool: most people shop in this sector)": select "Auto: from your brand's category" (default), "No sector: the whole target", then "Fashion & apparel", "Beauty & personal care", "FMCG & grocery", "Food & beverage", "Electronics & gadgets", "Home & kitchen", "Health & fitness", "Education & learning", "Finance & insurance", "Travel", "Auto & two-wheelers" (and possibly more in `src/lib/personas/sectors.ts`).
  - "Where they live (Meta location; comma-separated, blank = all India)": text, placeholder "e.g. Jharkhand, Bengaluru, UAE, NRI".
  - **B2B:** three checkbox lists:
    - "Role (any of)": "Founder / owner", "Marketing head / CMO", "Performance marketing manager", "Brand manager", "Business head", "E-commerce / D2C manager", "Sales head".
    - "Company size by turnover (any of)": "Micro (turnover up to ₹10 Cr)", "Small (₹10–100 Cr)", "Medium (₹100–500 Cr)", "Large (over ₹500 Cr)".
    - "Industry (any of)": "D2C / consumer brand", "retail", "real estate", "fintech / NBFC", "education", "healthcare", "hospitality / F&B", "manufacturing", "SaaS / tech", "professional services".
  - **B2C:**
    - "Interests (Meta categories; any of)" checkboxes: "Business and industry", "Entertainment", "Family and relationships", "Fitness and wellness", "Food and drink", "Hobbies and activities", "Shopping and fashion", "Sports and outdoors", "Technology".
    - "Languages (comma-separated, any of)" (placeholder "e.g. Hindi, Tamil").
    - "Min household income (₹/month)" (number, step 5000, placeholder "e.g. 50000").
  - Footer: "PerfX builds an audience of people like your customer from Indian population data and shows them your ads in a simulated feed."

### Step 4 — "Where and when will it run?"
Sub: "Context changes behaviour: a Diwali feed is not a normal week."
- **"Placement"**: "All placements (recommended)" (default), "Instagram Reels", "Instagram Feed", "Instagram Stories", "Facebook Feed".
- **"Season"**: "Normal week", "Festive (Diwali / Navratri)", "Big sale event", "Wedding season", "Salary week".
- **"Brand familiarity"**: "From brand profile" (default), "New / little-known", "Known".
- **"Competing ads in the feed (optional)"**: text, placeholder "e.g. Mamaearth, Minimalist".

### Step 5 — "How sure do you need to be?"
Sub: "More people means tighter ranges and higher confidence." Preset cards; the default is the first, "Auto":
- "Auto": "Starts with 200 people and adds more until the winner is clear (up to 1,000). Recommended."
- "Quick": "A fast first look at how your customers react."
- "Deep": "Each person reacts twice and we average, for a steadier ranking. Takes longer."
- An **admin cost-cap field** exists in code but is disabled (`false ?`): "Team only · AI cost cap for this run (₹)".

### Step 6 — "Ready to run"
Sub: "You'll make a blind pick on the next screen before you see the audience's ranking."
- Four review tiles: "Test" (name, or "Untitled test"), "Goal", "Ads" ("{n} selected"), "Depth".
- **Blocked reason** (red box): "Your role can view simulations but not start them." or "Give data consent on the Brand page before running simulations."
- **Wrong count** (amber): "Pick between 2 and 30 ads to run (you have {n}). [Go to Ads]". "Go to Ads" jumps to step 2.

**Footer of the panel:**
- "Back" (outlined; disabled on step 1).
- "Continue" (btn-primary) on steps 1–5.
- On the last step: "Run simulation" (`btn-go`, lime). Disabled when the user can't run or the count is invalid. Shows a spinner while submitting.

**Summary aside:**
- Eyebrow "Summary": "Goal", "Ads", "Depth".
- **"Time":** "About 10–15 minutes" (Deep) or "About 5–8 minutes", then "Runs in the background. Come back any time."
- **"Expected AI cost"** (when ads are selected): "≈ ₹x" or "₹low–₹high", then "Stops at ₹{cap} ({n} ads × ₹40, min ₹500, max ₹2,000) and reports what it has. Estimate 🔴". **Note:** this shows AI cost to brand users. Elsewhere the code hides cost from brands, so this may be one to review.

---

## 10. `/simulations/[id]` — `page.tsx` + run-progress, live-leaderboard, persona-swarm, results-view, sim-report, share-tools, benchmark-view

**Purpose:** a single run. Shows a live screen while running, a blind-pick gate, then results, follow-up questions, sharing and approval.

Status states: **running** = preparing/running/aggregating/diagnosing; **paused**; **finished** = done/capped; plus failed and cancelled. `showResults` = finished and the blind pick has been made.

### Header (PageHeader)
- Eyebrow link "← Simulations".
- Title: the run name.
- Subtitle: "{Goal} · {n} options · {preset}· {people} people · {date}" plus a status badge showing the raw status (done green, capped amber, failed red, otherwise indigo).
- **"Rename"** (if `can run_simulations`): a details/summary link that expands an inline form → `renameSimulation` with a name input (max 120) and button "Save name".

**Header actions:**
- **When finished:**
  - Secondary "Brief from winner" → `/creative/studio?from={id}`
  - Secondary "Plan micro-test" → `/deploy?sim={id}`
  - Secondary "Run again" → `rerunSimulation`. Only if `can run_simulations` and `source === "app"`. Tooltip: "Same ads, same audience, same settings. Compare the two to see how steady the result is."
  - ReportButton "Detailed report" (only if `showResults`)
  - PrintButton "Download PDF" (only if `showResults`; opens `window.print()`)
- **When running or paused** (and `can run_simulations`):
  - Paused: primary "Resume" → `resumeSimulation`.
  - Status preparing or running: secondary "Pause" → `pauseSimulation`. Tooltip: "Stops using AI credits. Resume any time; nothing is lost."
  - Secondary "Stop and see results" → `stopAndScoreSimulation`. Shown when status ≠ preparing, done_calls > 0, and not aggregating/diagnosing. Tooltip: "Ranks the reactions collected so far and skips the rest, so the remaining credits aren't used."
  - Danger "Cancel run" → `cancelSimulation`. Hidden while aggregating/diagnosing. Tooltip: "Throws the run away. Use this if it was started by mistake."

### Body, top to bottom
1. `DemoBanner` if `is_demo`.
2. **Audience summary card** (`AudienceSummary`), four columns:
   - "Campaign type"
   - "Target" (description)
   - "Mix" ("{x}% cold · {y}% warm · {z}% past buyers")
   - "Audience": "Your customer". Its "Details" disclosure says "Simulated people built from Indian population data to match your target.", then "{n} people", and optionally "{relevant} of {total} are {sector} shoppers; the rest are from your wider target, as Meta also shows ads outside the category."
   - **Admin only:** the quality label ("Ready audience", "Topped up" or "New audience · directional", each with a note) and " · {generated} built during this run · {matched} matched before".
3. **Admin-only amber banner** (when `audience_quality === "new_audience"`): **"Team only · pool too thin."** "Fewer than half the people this run needed were already in the pool, so most were built during the run. The nightly agent now builds this segment first."
4. **`sim.error` banner** (amber, made user-friendly):
   - cost-cap errors: "This run stopped early to stay within its budget. Results use the reactions collected so far."
   - API, token, model or rate errors: "This run hit a problem and stopped early. Our team has been notified."
   - anything else: the raw message.
5. **When paused, Card "Paused":** "Nothing is running and no AI credits are being used. {done} of {total} reactions are collected so far. **Resume** carries on where it stopped, **Stop and see results** ranks what's collected now, and **Cancel run** throws it away."
6. **When running, `RunProgress`** (`src/components/run-progress.tsx`). It drives the run (four parallel POST loops to `/api/simulations/{id}/step`) and polls `/live` every 2.5s.
   - **Stage pills:** "Building your audience", "People reacting to ads", "Finding why + fixes", "Report". Done stages are green with ✓; the current one has a cyan spinner; future ones are muted.
   - **Main swarm panel** (two-thirds width):
     - Pulsing dot. Title "People like your customer are seeing your ads" (or "Building an audience like your customer" before anyone reacts), then "each sees every ad in a feed, sound off", and "{pct}%" on the right.
     - A 460px panel holding the `PersonaSwarm`: dots in a sunflower spiral, coloured by state.
     - Legend: "Waiting", "Scrolled past", "Stopped", "Clicked", "Would buy" (shown as "Would sign up" for the get_leads goal).
     - Four counters in mono 2xl: "Reacted" (fg), "Stopped" (cyan), "Clicked" (violet), "Would buy"/"Would sign up" (lime).
   - **Right column:**
     - **"What people are saying"**: a feed of avatar initials coloured by state, "{who} · {would buy | clicked | stopped | scrolled past}", and the quote. Older items fade. Empty: "Reactions will appear here as people see your ads."
     - **Progress card:** "Progress" ({pct}% with a bar) and "You can leave" ("The run keeps going in the background."). An admin line ("Team only · AI cost …") exists, but this page passes `internal={false}`.
   - **`LiveLeaderboard`** (once the blind pick is made and rows exist):
     - Pulsing dot, "Live leaderboard", "Provisional · {n}+ people per ad so far", and an amber pill "Too early to call" while under 30 people per ad.
     - Ranked rows: rank, 44px thumbnail (or "▶"/"Ad"), label, a rank-move indicator ("▲n" green / "▼n" red), score, a bar, and mono micro-stats "Stop", "Hold", "Click", "Buy"/"Form", "{n} people".
     - Footer: "Order can still change. Final results add ranges and confidence."
   - **If the pick isn't made yet:** "Make your blind pick below (or skip it) to watch the live leaderboard. We hide the ranking until then so we can honestly compare it with your own choice."
   - **Error:** red text with the error.
7. **Blind-pick card** (no pick yet, and running or finished): Card "Before you see the ranking: which ad would you run?"
   - "Pick blind. We hide the scores until you choose, so we can tell you honestly whether the audience agreed. You can skip."
   - Grid (up to five columns) of radio cards (`option_id`, required), each with a thumbnail and label.
   - Buttons: "Lock my pick" → `setBlindPick`; ghost "Skip" → `skipBlindPick` (via formAction).
8. **Finished but no pick:** "Results are ready. Make or skip your pick to see them."

### When results are visible (`showResults` and results exist)
- **No-signal banner** (amber, fewer than `MIN_STOPS` people stopped for any ad): **"No clear winner."** "Fewer than {MIN_STOPS} people stopped for any ad (best: {x} of {n}). The gaps between ads are a few people, so a re-run can flip the order. Usually this means the audience isn't the one these ads are made for: check the target on the Audience step, or test ads closer to what this audience cares about."
- **Card "Report"** (header action ReportButton sm "Open detailed report"), containing `SimReport`:
  - Tiles:
    - "People in the test": hint "{n} reacted to each of {k} ads", or "{min}–{max} reacted per ad (some answers failed)".
    - "Reactions collected": hint "one per person per ad".
    - "Firm yes to clicking (winner)": "{x} of {n}", hint is the winner's label.
    - "Sure of the winner": "{x}%" or "Not enough", hint "the winner wins this share of 400 re-runs".
  - "Key takeaways": coloured-dot bullets (good emerald, bad rose, info sky).
  - "How many people did what": table with "#", "Ad", "Saw the ad", "Stopped scrolling", "Watched / read", "Would click", "Would add to cart", "Would buy". Cells show count and %; cart/buy cells show "too few ({n})" when under 3 everywhere. Footer: "Counts of simulated people, not live results. Each later step only counts people who did the step before."
- **Card with `PickComparison`:** "Your blind pick" ({label}, "Skipped" or "No pick", plus "Ranked #{r} of {n} · score {s}") → arrow → "The audience's pick" (lime). The audience's pick reads "No clear winner", "Too close to call: {A} or {B}", or the label, with "Overall score {s}/100 ({low}–{high}) · wins {x}% of re-runs". Right-hand message:
  - same pick: "Same pick. Your instinct and the audience agree; the micro-test will confirm it with real money."
  - different: "Different picks. Your choice came #{r}, {pts} points behind. A small live test settles it."
  - no pick: "Make a blind pick on your next run to compare your instinct with the audience."
- **"Stage winners"** (glass, h2; only with 2+ ads, a signal, and stage scores): four cards "Best hook", "Best hold", "Best click", "Best converter".
  - Each shows the label (or "Tie: A / B") and "{Stage} {a} vs {b} · clear lead / · ranges overlap / · run again to confirm", plus " · also the overall winner" when it applies.
  - Optional usage note, e.g. "Stops the scroll best. Strong for prospecting: cold audiences who don't know you yet."
  - Footer: "The overall ranking is still the main answer. A stage winner is shown only when it clearly beats the #2 ad on that stage across 400 re-draws of the audience."
- **Card "Ranking · {n} ads":**
  - `ScoringNote`: a long "**How to read this.** …" paragraph. Admin weights line is off here.
  - `RankedGrid`:
    - Amber "**Too close to call between #1 and #2.** …" banner when the win chance is under 80%.
    - One card per ad. #1 has an indigo glow. Header shows "#n", a lime "Winner" pill (or amber "Too close to call"), "your pick" (indigo badge), and "{high|medium|low} confidence" (tooltip with the confidence help text).
    - Thumbnail with a score chip; label; big score "/100 · range {lo}–{hi}"; "wins {x}% of re-runs".
    - A range bar, then stage bars "Stop", "Hold", "Click", "Buy intent" (shown as "Form fill" for leads). Buy shows "too few to call" when under 1. Optional amber notes about the buy source.
    - "First impression:" plus "Got the message: {x}% of those who stopped".
    - "Would they buy? (watchers)": a five-colour stacked bar from "Definitely not" to "Definitely".
    - Disclosure **"Why it scored this way + fix"**: verdict; "worked" (green) and "held it back" (red) bullet lists; an indigo "Fix (stage): …" box. With no diagnosis it shows "No written note for this run." / "The note couldn't be written; here is what viewers said." / "Note is being written…" plus quoted reasons tagged "clicked"/"skipped". Segment splits by "Tier · click", "Gender · click", "Price sensitivity · click" (groups with n ≥ 100 only).
  - `DetailTable` disclosure "Detailed numbers": "#", "Option", "Score (range)", "Cold / warm / past buyers · click", "Stop", "Watch", "Click (range)", "Cart", "Buy", "n" (plus an admin-only "Meta-delivery (exp.)" column, off here). Footer note about the rates.
- **Card "You vs them"** (only if any option is a competitor's; `BenchmarkView`):
  - Intro: "Fair comparison: everyone in this test was new to both brands." or "Your warm and past-buyer viewers were kept…", then "Your ads placed #… of {n}. This compares how appealing the ads are…".
  - Per competitor brand: h3 "You vs {brand}"; a verdict box (green / red / amber) such as "Your best ad beats {brand}'s best by {x} points." / "{brand}'s best ad beats yours by {x} points." / "Too close to call: …".
  - Stage table: "Stage", "Your best · #r label", "{brand}'s best · #r", "Gap", plus an "Overall" row.
  - Three boxes: "Why theirs works", "Where yours falls short", "What to borrow" (fallbacks "Not written for this run.", "Nothing clearly behind.", "Nothing to borrow: your ad leads on every stage.").
- **Card "Ask the audience":**
  - "Ask the same people one follow-up question about an ad. Answers are grouped into themes. Up to 5 questions per run."
  - Form → `askAudienceAction` (if `can ask_audience`, fewer than 5 questions asked, and cost is under the cap; hidden when printing):
    - Input `question` (required, 3–300 characters), placeholder "e.g. What would make you trust this brand enough to order?"
    - Select `option_id` ("#{rank} {label}", defaults to #1)
    - Button "Ask"
  - `QuestionList`: each question shows the quote, "About: {ad} · {n} answers", a one-line summary, themes "{share}% **theme** — “quote”", and a disclosure "All answers".
  - Empty: "No questions asked yet."
- **Card "Share with a client"** (hidden when printing):
  - Active link: "Anyone with this link can view this result (read-only, no login) until {date}. Persona profiles are not shown." Then `CopyLink` (a read-only input with `/share/{token}` and a "Copy" button that changes to "Copied"), and danger "Turn off link" → `revokeShareLink` (if `can share_results`).
  - No link and `can share_results`: secondary "Create share link" → `createShareLink`, with "or use Download PDF at the top."
  - Otherwise: "Your role can't create share links. Use Download PDF at the top."
- **Card "Approve ads to take forward"** (hidden when printing):
  - If `can approve`: form → `saveApproval` with checkboxes "#{rank} {label}" for own ads only (defaults: the latest approval, or the top 3), a note input (placeholder "Note (why these, what to change)"), and a button "Approve" or "Save new version".
  - Otherwise: "Your role can view approvals but not change them."
  - "Approval history (every change is kept)": "v{n} · {date} · {k} options · “note”".

---

## 11. `/simulations/[id]/report` — Detailed report (`src/app/(app)/simulations/[id]/report/page.tsx`)

**Purpose:** a long, printable report. It redirects to `/simulations/{id}` unless the run is done/capped with a pick made and results exist.

- **PageHeader:** eyebrow link "← {sim name}"; title "Detailed report"; subtitle "{name} · {Goal} · {date}"; actions: secondary LinkButton "All reports" → `/reports` and PrintButton "Download PDF".
- `DemoBanner` if demo.

**Sections in order** (all Cards):

0. **"The {n} ads tested, ranked":** a grid of tall thumbnails with corner pills "#1 Winner" (emerald) or "#n" (black), "{competitor brand}" (amber), "your pick" (sky). Three mini-stats per ad: "Stopped", "Would click" (green when winner), "Overall score" (sub: "out of 100" or "wins {x}% of re-runs").
1. **"Summary":**
   - Tiles: "People" (hint "{n} reactions"), "Ads tested", "Winner", "Firm yes to clicking (winner)", "How sure" (hint "winner wins this share of 400 re-runs").
   - Takeaway bullets.
   - `AiTakeaways`, loaded with suspense (loading text "Reading every answer people gave…"): a box with eyebrow "What people said" and "AI read {n} answers · shares counted from them · quotes are real answers", then bullets "{x}% of people who clicked/passed: **{reason}**" with a quote. Hidden if the AI call fails.
2. **"What to do next":** three action columns.
   - **"Run"** (or "Run (close race: test both live)"): items with a button "Brief: 3 variations →" → `/simulations/{id}/brief?kind=variations&option=…`. Empty: "No ad of yours to run yet."
   - **"Rework"**: "{label}: {advice}" with "Brief: fixed version →" → `?kind=fix&option=…`. Empty: "Nothing to rework."
   - **"Drop"**: labels only. Empty: "Nothing to drop."
   - Row: "**Try a new angle** · a brief built on what made people pass" with button "Brief: new angles" → `?kind=new_angle`.
   - Footnote: "Briefs are direction for your designer. You can also have our team make the ads from the brief page."
3. **"You vs competitor"** (only when there are competitor ads):
   - Table: "Ad", "Rank", "Stopped", "Would click", "Overall score", "Result". Ad pill "Your best" or the competitor name; result badge "you win" / "they win".
   - Bullets such as "Your best ad beats {X}'s: a vs b would click. People who liked theirs talked most about …".
   - Footnote: "The competitor's ad was shown as their brand's ad to the same people… never approved, run or added to your ledger."
4. **"Who saw the ads":** facts "Audience", "Campaign type", "Brand relationship mix" ("{x}% new · {y}% know the brand · {z}% past buyers"), "Placement / season" (or "Not set").
5. **"How each ad did, step by step":** table "#", "Ad", "Format", "Language", "Saw", "Stopped", "Watched", "Clicked", "Cart", "Buy", "Overall score", with "too few ({n})" cells where needed. Footnote about the 90% range.
6. **"Who clicked: every group, every ad":** "Click rate for each group of people. Darker = more clicks. Groups under 25 people are faded: treat them as hints, not answers."
   - One heat-map table per dimension: "Group", "People", then one column per ad. Cells are green-tinted by rate.
   - A sky box "Where a different ad wins": "For **{segment}** ({n} people), **{ad}** gets {x}% clicks vs {y}% for the overall winner. Worth its own ad set if you target this group."
   - Otherwise: "The winner leads in every group with 25+ people. One ad can serve this whole audience."
7. **"Why people clicked or scrolled past":**
   - `AiThemeTable` (loading "Grouping every answer into reasons…"): tables "Why people passed" and "Why people clicked" with columns "Reason", "All ads", then per ad. Footer "From {n} answers read by AI ({p} who passed, {c} who clicked). An answer can give more than one reason."
   - Disclosure "Quick keyword view": "Topics found by keywords in people's own words. A reason can touch more than one topic." Table "Topic", "Among people who clicked ({n})", "Among people who didn't ({n})".
8. **One card per ad:** title "#{rank} · {label}" plus a quadrant badge (green / red / indigo).
   - Facts: "Format", "Language", "Offer", "Headline".
   - "Where people dropped off": step bars, the worst step in rose. "Biggest leak: **{step}**."
   - "**Next step:** {fix or advice}".
   - The verdict paragraph.
   - Lists "Why people clicked" (empty: "Few people clicked, so there's little to learn from.") and "Why people passed" (empty: "No clear objections."), each with quotes.
   - "Topics people raised": chips "{topic}: {n} for · {m} against".
9. **"What this test says about your creative":** sky bullets (generated text). Footer: "From one test only. A pattern counts once it repeats across tests: see Reports."
10. **"Competitors":** "Named in the brief: {list}. How often people brought them up unprompted:" followed by "**name**: {n} of {total} reactions" or "not mentioned", with quotes. Empty: "No competitors were named for this test." Footer: "This test compared your own ads. For a head-to-head, add a competitor's ad as one of the options next time…"
11. **"Follow-up questions to the audience"** (only if any were asked): `QuestionList`.
12. **"How to read this report":** five bullets about the method.

---

## 12. `/simulations/[id]/brief` — Creative brief (`src/app/(app)/simulations/[id]/brief/page.tsx`)

**Purpose:** an AI-written creative brief built from test results. `?kind=variations|fix|new_angle`, `?option=`, `?requested=`. Redirects if no blind pick has been made.

- **PageHeader:**
  - Eyebrow link "← Detailed report · {sim}" → `/simulations/{id}/report`.
  - Title "Creative brief: {3 variations of the winner | A fixed version | New angles}".
  - Subtitle "Based on "{label}" and what the audience said" or "Based on what the audience said about every ad".
  - Action: PrintButton "Download PDF".
- **Banners:**
  - A request already exists (amber): "You asked our team to make these ads. We'll reply by email with timelines and a quote."
  - `?requested` (green): "Request sent. Our team will reply by email with timelines and a quote."
- **Brief body** (suspense, loading "Writing the brief from your results…"):
  - Card with the brief title: "Objective", "Who it's for", "Keep" (emerald dot list), "Change" (sky dot list).
  - Three concept cards "Concept {i}: {name}" with fields "Hook (first 3 seconds)", "Visual", "On-screen text", "Caption", "Call to action", "Format · language".
  - Card with "Don't" (rose) and "Why (from the test)" (indigo).
  - Errors: "The brief came back incomplete. Refresh the page to try again." / "The brief couldn't be written just now. Refresh the page to try again."
- **Card "Who makes it?"** (hidden when printing):
  - Left, **"Your designer"**: "Share this page or download it as a PDF. Then upload the new ads and test them again." Buttons PrintButton "Download PDF" and secondary LinkButton "Upload ads" → `/creative`.
  - Right, **"Get it made by our team"** (form → `requestProduction` in `actions/brief`): "Our in-house production team makes these ads, ready to test. We'll reply with timelines and a quote." Input `note` (placeholder "Anything we should know (optional)") and btn-primary "Request production".

---

## 13. `/deploy` — `src/app/(app)/deploy/page.tsx`

**Purpose:** live micro-test plans. `?sim=` pre-selects a simulation.

- **PageHeader:** eyebrow brand, title "Deploy", subtitle "A small live test (₹500–2,000 per ad, 3–7 days) checks each prediction with real money before you scale."
- **Three glass tiles:**
  - "Live tests": count, "Running in Meta Ads Manager".
  - "Approved, not yet tested": count, "Plan a test to check the prediction".
  - "How launch works": "Our media buyer launches each test in Meta Ads Manager and adds the results here. Direct launch from PerfX is coming soon."
- **Left, "Test plans"** (h2): link cards → `/deploy/{id}`. Each has a paper-plane icon tile (indigo when live, emerald when done), the name, "{n} ads · ₹{budget} each · {days} days · {cities} · {date}", and a status badge (planned gray, live indigo, done green).
  - Empty: EmptyState "No test plans yet", "Approve ads in a finished simulation, then plan a small live test here."
- **Right, Card "New test plan":**
  - Without `can deploy`: "Your role can view test plans but not create them."
  - With no approved simulations: "Approve ads in a finished simulation first."
  - Otherwise, form → `createTestPlan`:
    - "From simulation (approved ads)": select of simulations with approvals. Default `?sim`, else the first not yet planned.
    - "Plan name" (placeholder "e.g. Diwali Reels · live check")
    - "Budget per ad (₹)" (number, default 1000, min 100, hint "Guide: ₹500–2,000")
    - "Days" (number, default 5, 1–30, hint "Guide: 3–7")
    - "Cities / audience" (placeholder "e.g. Lucknow, Jaipur; women 22–40")
    - Button "Send to media buyer"

---

## 14. `/deploy/[id]` — `src/app/(app)/deploy/[id]/page.tsx`

**Purpose:** one test plan: Meta launch and entering live results.

- **PageHeader:** eyebrow link "← Deploy"; title: plan name; subtitle "{n} ads · ₹{x} per ad · {days} days · {cities}".
  - Action with `can deploy`: form → `setPlanStatus` containing a badge, a select "planned"/"live"/"done", and secondary "Update". Without it: a status badge only.
- **Three tiles:** "Total budget", "Spent so far", "Ads with results" ("{k} / {n}").
- **Card "Launch on Meta"** (header note "Built paused · you press Go live"). Content depends on state:
  - Meta not configured: "Direct launch to Meta is being switched on. Until then our media buyer launches this test in Ads Manager."
  - Not connected: "Connect Meta first: Brand → Data & connections" (link → `/brand?tab=data`).
  - No account or page chosen: "Choose the ad account and Facebook Page to use: Brand → Data & connections".
  - `can deploy`: form → `buildMetaCampaign`:
    - "What should the test optimise for?": "Link clicks (traffic)" (default), "Leads (instant form)", "Purchases (needs a pixel)".
    - "Button": "Shop now" (default), "Learn more", "Sign up", "Order now", "Get offer".
    - "Landing page (for clicks and purchases)": url, placeholder "https://", default the brand website.
    - "Lead form (for leads)": "Choose…" or "No lead forms on this Page", plus forms.
    - "Pixel (for purchases)": "Choose…" or "No pixel on this ad account", plus pixels.
    - Info box: "Builds in **{account}** as **{page}**: one campaign, one ad set per ad with a hard cap of ₹{x} each over {days} days, targeting India with the simulation's age, gender and interests. Everything is created **paused**."
    - Button "Build paused campaign in Meta" (pending "Building in Meta…").
  - Otherwise: "Your role can view launches but not build them."
  - **Launches list:**
    - Status badge: "Built · paused" (indigo), live green, building amber, failed red, stopped gray.
    - "{objective} · {n} ads · {date}", a link "Review in Ads Manager ↗" (external), and red error text if any.
    - With `can deploy`: "Go live · spend up to ₹{x}" (pending "Going live…") → `goLive` when paused; secondary "Pause everything" (pending "Pausing…") → `pauseLaunch` when live.
- **Card "Results by ad":** "Enter numbers from Ads Manager. CTR is worked out from clicks ÷ impressions and checked against the prediction in the Ledger."
  - One row per ad: small thumbnail, label, badge "Audience rank #{r}", and badge "actual CTR {x}% · spend ₹{y}".
  - With `can deploy`, a form → `recordResult` with inputs (placeholders) "Spend ₹", "Impressions", "Link clicks", "CPA ₹", "ROAS", and secondary "Save".

---

## 15. `/discovery` — `src/app/(app)/discovery/page.tsx` + `performance.tsx`

**Purpose:** audience summary, past ad performance with AI analysis, creative-type insights, hypotheses, and category benchmarks.

- **PageHeader:** eyebrow brand, title "Discovery", subtitle "Who you sell to, what has worked before, and ideas worth testing next."
- **Audience strip** (glass): eyebrow "Who you sell to" with chips (age, genders, tiers, languages). Empty: "Set your audience on the Brand page." Buttons: secondary "Edit audience" → `/brand`; primary "Test ads on this audience" → `/simulations/new`.
- **Tabs:** "Past performance" → `/discovery`; "By creative type" → `?tab=insights`; "Ideas to test" → `?tab=hypotheses`; "Category benchmarks" → `?tab=benchmarks`.

### Past performance (`PastPerformance`)
- **Empty:** EmptyState "No past ads yet", "Pull them straight from Meta or drop any Ads Manager export on the Brand page. Then you see every campaign, ad set and ad here.", action "Add past ads" → `/brand?tab=data`.
- **Four stats:**
  - "Spend" (hint "from → to")
  - "Total {result type}" or "Results (mixed types)"
  - "Cost per result" (hint "Mixed result types: compare within a type" when mixed)
  - "CTR (link)" (hint "{n} impressions")
- **Analysis panel** (glass, `#analysis`):
  - Eyebrow "What your ads tell us". Headline is the AI's, or the default "Let PerfX read every campaign, ad set and ad and tell you what worked and why."
  - "Analysed {date time}".
  - Errors: "Add past ads first." / "The analysis didn't finish. Please try again."
  - Button "Analyse my ads", or "Analyse again" after a run (pending "Reading your ads…") → `analyseMyAds`.
  - **When an analysis exists:**
    - Finding cards: title, confidence badge, a big stat, detail.
    - Two lists, "Worked" (emerald) and "Didn't work" (rose). Each card shows name, "in {parent}", ROAS "×" big, chips ("₹x / result", "₹x spent", "CTR x%"), and the why.
    - "Do next": numbered recommendations.
    - "Worth testing": rows with "⚗" and a "+ Idea" button → `addHypothesis`.
- **Two cards:** "Cheapest {campaigns|ad sets|ads} per result" and "Most expensive per result" (BarLists). Empty: "Not enough spend per line yet (needs ₹2,000+)." / "Not enough spend per line yet."
- **Level tabs:** "Campaigns" / "Ad sets" / "Ads" (with counts). "Sort by" link pills: "Spend", "Results", "Cost / result", "CTR", "ROAS". The active pill is indigo-600.
- **Table** (max 200 rows): "Campaign"/"Ad set"/"Ad", "Spend", "Impr.", "CTR", "Results", "₹ / result", "ROAS", "Dates". The Ads level shows thumbnails; rows under ₹2,000 are faded. Footer "Showing 200 of {n}." and "Faded rows spent under ₹2,000: too little to judge."

### By creative type (insights)
- Intro: "{n} past ads, {m} with tags and results. Bars show average CTR per group; groups with few ads are noisy."
- Cards "By angle", "By format", "By language", "By offer", "By faces" (BarList of average CTR, note "{n} ads"). Empty card: "No tagged ads with results."
- Cards "Your best ads by CTR" (BarList) and "Your weakest ads by CTR" (red percentages).
- **Empty tab:** EmptyState "No past ads yet", action "Import past ads" → `/brand?tab=data`, text "Import a Meta CSV on the Brand page and upload the matching creatives to see which hooks, offers and languages won."

### Ideas to test (hypotheses)
- **Card "New idea to test"**, form → `addHypothesis`:
  - "Idea to test": textarea (required), placeholder "e.g. Face-to-camera trust angle in Hindi beats discount-led statics for Tier 2 women"
  - "Segment", "Angle"
  - Button "Save"
- **List of glass cards:** the text, a status badge (simulated green, dropped gray, otherwise indigo), "segment · angle", secondary "Simulate this" → `/simulations/new?hypothesis={id}`, and ghost "Drop" → `setHypothesisStatus` (status=dropped; hidden if already dropped).
- **Empty:** EmptyState "No ideas yet", "Write down an angle, offer or audience you want to try. Then simulate it in one click."

### Category benchmarks
- No category: EmptyState "Set the brand category first", action "Edit brand" → `/brand`.
- Fewer than 3 brands in the category: EmptyState "Not enough data yet", "Benchmarks for “{category}” appear once at least 3 brands in this category have shared past ads (currently {n}). Only pooled, anonymised figures are shown."
- Otherwise: cards "{category}: by {angle|format|language|offer|faces}" (BarLists).

---

## 16. `/ledger` — `src/app/(app)/ledger/page.tsx`

**Purpose:** the accuracy ledger. Locked predictions versus real CTR. Note the top-bar label is "Ledger" but the page title is "Accuracy ledger".

- **PageHeader:** eyebrow brand, title "Accuracy ledger", subtitle "Every approved prediction is locked before launch and checked against real results. Entries are never edited silently: every change is kept."
- **Four stats:**
  - "Tests checked" (hint "2+ ads with real results")
  - "Our #1 was the real #1" ("{h} of {n}", hint "{x}% of tests" or "after your first live test")
  - "Ads in the right order" ("{x}%", hint "{r} of {p} pairs · 50% = chance" or "pairs of ads compared")
  - "Demo entries" (hint "never count toward accuracy")
- **Card "Ranking check":** intro paragraph ("Our main accuracy test for now: …").
  - Table: "Test" (link to `/simulations/{id}`, plus a "demo" badge), "Ads", "Our #1", "Real #1", "Winner" ("matched" green / "missed" red), "Right order" ("{r} of {p}").
  - Empty: "Enter the real CTR for 2+ ads from the same test below to see it here."
- **Amber note:** "Demo entries come from the test audience. They show how the ledger works and never count towards accuracy."
- **Tabs:** "All", "Pending", "Hits", "Misses" (with counts) → `?status=`.
- **Table** (min-width 1100): "Locked", "Ad", "Simulated click", "Rank: ours → real", "Range check", "Real CTR (%) · result" (admins see " · miss cause" appended).
  - Ad cell: label, sim link, and "demo" badge.
  - Simulated click: "{x}% ({lo}–{hi})".
  - Rank cell: "#a → #b ✓/✗ of n" or "needs 2+ results".
  - Range check: status badge "Pending" (amber), "Hit" (green), "Miss" (red), "Not enough data" (gray).
  - Edit form → `updateLedgerEntry` (fieldset disabled without `ledger_edit`):
    - Input `actual_ctr` (placeholder "e.g. 1.8", "%" suffix)
    - Select status: "pending", "hit", "miss", "not enough data"
    - **Admin-only** select `miss_cause` (aria "Miss cause (team only)"): "–", "population", "simulation", "calibration", "external"
    - "{n} edits"
    - Button "Save" (only with `ledger_edit`)
  - Footer: "The simulated click rate is a relative signal, not a CTR forecast. Compare rankings, not raw numbers."
- **Empty:** EmptyState "Ledger is empty" (or "Nothing here"), "Approve ads in a finished simulation to lock their predictions here."

---

## 17. `/reports` — `src/app/(app)/reports/page.tsx`

**Purpose:** every finished test plus patterns across tests.

- **Empty** (no finished simulations): PageHeader "Reports" (subtitle "Every finished test, with clear numbers and takeaways."), then EmptyState "No finished simulations yet", "Reports appear here once a test finishes.", action "Run a simulation" → `/simulations/new`.
- **PageHeader:** eyebrow brand, title "Reports", subtitle "Every finished test, with clear numbers and takeaways. These are simulated predictions, not live results."
- **Four glass tiles:**
  - "Tests finished" (hint "{n} waiting for your pick")
  - "Ads tested"
  - "Reactions collected" (hint "one per person per ad")
  - "Clear winners" ("{c} of {n}", hint "winner first in 80%+ of re-draws")
- **Card "What we're learning across tests":** sky bullets (stop/click averages, by language, blind-pick match, close races). Footer: "Compare ads across tests only when the audience was the same. Different audiences give different numbers."
- **Card "All tests":** table "Test", "Goal", "People", "Winner", "Would click", "Lead vs #2", "How sure", "Your pick", "Date", "Report".
  - How sure: "clear" (green, ≥95%), "likely" (indigo, ≥80%), "close race" (amber), "not enough" (red).
  - Your pick: "matched", "came #{r}", or "skipped".
  - Lead vs #2: "tie" when under 1.05×.
  - Rows still awaiting a pick show one spanning link "Make your pick to see the result" (amber) → `/simulations/{id}`.
  - Report: ReportButton sm.
- **Card "Top ads by clicks, all tests":** "Ad", "Test", "Stopped", "Would click", "Rank in its test".

---

## 18. `/settings` — `src/app/(app)/settings/page.tsx`

**Purpose:** workspace team, usage, and the consent log.

- **PageHeader:** eyebrow workspace name, title "Settings", subtitle "Team, usage and integrations."
- **Tabs:** "Team" → `/settings`; "Usage" → `?tab=usage`; "Consent log" → `?tab=consent`. A "Score API" tab is hidden (`canKeys = false`).
- **Team, Card "Team":** table "Person", "Role", plus an unlabelled column.
  - Person: name or email, " (you)" for the current user, email as a sub-line.
  - Role: with `manage_team`, a form → `updateMemberRole` with a role select (the four roles) and secondary "Save". Without it, the plain label.
  - Last column: ghost "Remove" → `removeMember` (not for yourself).
  - Pending invites: "{email} [invited]" (amber badge), the role, and ghost "Cancel" → `cancelInvite`.
  - With `manage_team`, form → `inviteMember`: "Invite by email" (email, required), "Role" (select), button "Invite". Without it: "Only the Founder / CMO can invite people or change roles."
- **Usage, Card "Usage":** stats "Simulations this month" and "Simulations all time". An AI-cost stat is disabled.
- **Consent log, Card "Data consent log":** table "Brand", "Version", "Given", "Withdrawn".
- **Hidden "Score API keys" card** (not reachable): "Label" input, "Create key", key table, "Revoke".

---

## 19. `/admin` — Admin console (ADMIN ONLY; `requireAdmin`) — `src/app/(app)/admin/page.tsx`

**Purpose:** internal PerfX team console across every workspace.

- **PageHeader:** eyebrow "PerfX team only", title "Admin console", subtitle "Everything across every workspace: users, brands, tests, the audience pool, AI spend and accuracy. Nothing here is visible to brands."
- **Tabs:** "Overview" → `/admin`, "Accuracy", "Run monitor" (`runs`), "Back-test", "Population" (`personas`), "Versions", "Access", "Demo brand" (`demo`), "Website requests" (`leads`), "Letters of intent" (`signups`).

### Overview (`src/components/admin-overview.tsx`)
- Section **"People"**: "Users with access" (hint "{n} removed"), "Active last 7 days", "Active last 30 days" (hint "signed in"), "Access requests waiting" (amber ring and link to `?tab=leads` when > 0; hint "see Website requests" or "none").
- Section **"Brands and usage"**: "Workspaces" (hint "{n} brand · {n} agency · {n} master"), "Brands", "Tests run", "Ads tested".
- Section **"Audience and results"**: "Audience pool", "Reactions collected", "Clear winners", "Brand's pick = winner".
- Section **"Spend and accuracy"**: "AI spend, all time", "AI spend, this month", "Predictions checked live", "Live hit rate" ("Collecting" until 10 checks; hint "shown after 10 checks").
- Card **"Runs, last 14 days"**: a vertical bar chart (indigo → sky).
- Card **"Every brand"**: "Brand", "Workspace" (with a kind badge), "People", "Tests", "Finished", "AI spend", "Last test", "Added".
- Card **"Users"** (action link "Manage access →" → `?tab=access`): "Email", "Workspaces", "Last sign-in", "Status" ("removed", "active" or "quiet").
- Card **"Latest tests"** (action "Run monitor →"): "Test", "Brand", "Status", "People", "Win chance", "AI cost", "Date".

### Accuracy (`src/components/admin-accuracy.tsx`)
- Intro: "PerfX team only. Brands never see this page. The bar to beat: …"
- Card **"Matchups called right · all back-tests, all brands"**:
  - K tiles: "PerfX", "Plain AI (no audience)", "Our #1 was the real #1", "Progress to proof".
  - The pass-bar footnote, and an amber line for cross-ad-set results.
  - Empty: "No scored matchups yet. Run a back-test from the Back-test tab."
- `MissPatterns` card **"What PerfX misreads · all back-tests"**: columns "Ads where…", "Matchups", "PerfX right", "Over-rated", "Under-rated", "Reads as".
- Eyebrow **"Back-tests (past ads, real results hidden from the simulation)"**: K tiles "Back-tests scored", "Picked the real winner", "Order matches real (avg)", "Our #1 lands in real top half".
- Eyebrow **"Pilot results (tested in PerfX, then run live)"**: "Pilot tests with live results", "Picked the live winner", "Our pick vs brand's own pick", "Live CTR inside our range".
- Card **"Does our confidence mean anything?"**: table with rows "High (winner in 80%+ of re-draws)", "Medium (60–80%)", "Low (under 60%)".
- Card **"Every scored test"**: a 12-column table. Back-test names link to `/admin/backtest/{id}`.

### Run monitor
- Card "Last 100 runs · total cost ₹{x}". Table "Run" (back-tests link to `/admin/backtest/{id}`), "Brand", "Source", "Status", "Calls", "Failed calls", "Cost", "Created".

### Back-test (`src/components/backtest-workbench.tsx`)
Works on the brand selected in the sidebar.
- **No brand:** Card "Back-test", "Create or pick a brand first (top bar)…", link "+ New brand" → `/brand?new=1`.
- **Banners:** `bt_error` ("Couldn't start."), `import_error`, and import success or a "none are single ads" warning.
- **Brand strip:** eyebrow "Back-testing", brand name, "Switch brand in the top bar to back-test another one · + New brand". Badges: "Data consent given" or an amber "No data consent yet: give it on Brand → Consent" (links to `/brand?tab=consent`), "{n} creatives", "{n} ads with results · {m} matched".
- **`BacktestGuide`** disclosure "How to prepare a back-test (step by step)" (open when no data): sections "0 · Pick the right ads", "1 · Export the results from Meta Ads Manager", "Columns to add", "2 · Download the creatives", "3 · Import into PerfX (this page)", "If something looks wrong".
- Card **"1 · Upload the creatives"**: explanation plus the `UploadCreative` button "Upload creatives".
- Card **"2 · Upload the results"**: form → `importPastAds` (return_to the admin back-test tab):
  - File input (csv/xlsx, multiple)
  - Checkbox "Replace earlier uploads for this brand (otherwise the same ads count twice)" (default on)
  - "Only ads that started in the last": "6 months", "12 months", "24 months" (default), "5 years"
  - Button "Import results"
  - Separate form: ghost "Re-match ad names to creatives" → `rematchPastAds`
- Card **"3 · Check the data and run"**:
  - Header GET form: select "Score on {CTR (link click-through) | ROAS | CPA (cost per result)}", select "Compare within: Same ad set (strict) / Same campaign (cross-ad-set, weaker)", secondary "Apply".
  - In campaign mode, an amber "Cross-ad-set mode." note.
  - Explanatory text.
  - Empty: "No results uploaded yet for {brand}."
  - Form → `startBacktestV2`, one block per ad set:
    - Checkbox with the group name and "{ok} of {n} ads usable · {k} matchups max" or "· needs 2+".
    - Select "Brand's own pick (from the brief, before launch):" with "Not known" plus ads.
    - Table "Ad", "Creative" ("matched"/"missing"), "Impressions", "Clicks", "CTR", "Results", "ROAS", "CPA", "Counts?" ("yes" or "No: {reason}").
  - Fields: "Name" (placeholder "Back-test · {brand}"), "Audience size" ("Quick: 200 people × 1", "Deep: 300 people × 2"), "Campaign type (who saw the ads)" (the five campaign types), "Cost cap (₹)" (100–2000, step 50, default 1000, hint "Max ₹2,000 per back-test").
  - Summary bar: "{n} ad sets · {m} ads · up to {k} matchups · …Estimated cost ≈ …" with a warning over 30 ads. Button "Run back-test".
- Card **"Back-tests on {brand}"** (action "All brands →" → `?tab=accuracy`): "Back-test" (link, plus "cross-ad-set" badge), "Status", "Matchups", "PerfX right", "Plain AI right", "Date". Empty: "None yet."

### Population (personas)
- Card "Persona set {v} · {n} personas ({h} hand-written, {g} generated)":
  - Amber banner "TEST ONLY: fictional personas for demoing the tool. Hidden from brands. Replaced by the synthetic Indian population (public data + our question set) in V0."
  - `EnrichButton`: "Fill question set for {n} personas", busy "Enriching…", done "All personas filled", plus "₹{x} so far".
  - Link "Download CSV (for the master sheet)" → `/api/admin/personas/export`, and a "Question set …" note.
- Card "Population builder data ({version})": list of data sources.
- Card **"Generate test personas for a segment"**, form → `generatePersonasAction`:
  - "How many (max 20)" (default 10), "Age from", "Age to"
  - "Gender" checkboxes F/M; "Tier" checkboxes Tier 1–3; "Interests" checkboxes; "Languages"
  - Button "Generate"
- Card "Personas": a scrolling table "Code" ("generated" badge), "Person", "Place", "Income / month", "Feed interests", "Profile" (expandable summary, or "Question set not filled yet · …").

### Versions
- Card "Engine settings in use": a two-column table with rows "Engine version", "Reaction prompt", "Copy prompt", "Tagging prompt", "Enrich / generate prompts", "Question set", "Persona set", "Reaction model", "Copy model", "Tagging model", "Personas per call", "Presets", "Cost cap per run", "Daily cap per workspace", plus a footnote.

### Access
- Card **"Give someone access"**: "PerfX is invite-only: public sign-up is off…". `GrantAccessForm`: "Work email" (required, placeholder "name@brand.com"), "Name (optional)", "Company (optional)", btn-primary "Give access" (busy "Giving…"), result message.
- Card **"People with access · {n}"**: "Email", "Name / company", "Workspaces", "Added" ("by {x}"), "Last log-in" ("Never"), "Status" ("access removed" red / "active" green), action link "Remove access" or "Restore" → `revokeAccess` / `restoreAccess`.

### Demo brand
- Card "Demo brand (for showing PerfX to people)": a description of "**Kesar & Clay (sample)**", plus a `msg` flash.
- No demo yet: btn-primary "Build demo brand" → `buildDemoAction`.
- Demo exists:
  - Table "Simulation" (link), "Status", "Progress", "AI cost".
  - Buttons: btn-primary "Open demo brand" → `openDemoAction`; "Finish demo (ledger, micro-test, questions, analysis)" → `finishDemoAction` (disabled until all three sims are done; tooltip "Waits for all 3 simulations to finish"), or a "finished" badge; red text button "Delete demo" → `deleteDemoAction`.
  - Footer: "Switch between the demo and your real brands from the brand picker in the sidebar."

### Website requests (leads)
- Card "Website contact requests · {n}": "When", "Name" (role sub-line), "Email" (mailto), "Company", "Topic" (badge, default "demo"), "Ad spend", "Message", "Access" ("done" badge, or a compact `GrantAccessForm` button "Give access" → "Giving…" → "Access given").
- Empty: "No requests yet. They arrive from the Contact page on the website."

### Letters of intent (signups)
- Card titled with counts ("Letters of intent · {n} confirmed (… brands · … agencies · … freelancers) · … waiting · … accepted · … rejected · … want a back-test").
- Note "Accept and Reject only record your decision. Only Give access (asks you to confirm) creates a PerfX login." and link-button "Download CSV" → `/api/admin/loi/export`.
- A 15-column table: "#", "Signed + confirmed (IST)", "Name / role", "Email", "Phone", "Brand / agency" (type badge Agency / Freelancer / Brand), "Legal name", "Website", "Category", "Ad spend", "Back-test", "Note", "Consents", "Letter" (disclosure "View letter"), "Decision".
- **`LoiDecision`** (`src/components/loi-decision.tsx`), which uses hard-coded inline colours:
  - Status text "✓ Accepted" / "✗ Rejected".
  - Buttons "Accept" (green) and "Reject" (red outline).
  - "Give access" (indigo outline) opens a confirm: "Give {email} a PerfX login now?" with "Yes, give access" and "Cancel".
  - "Remove" (underlined) opens a confirm "Yes, remove" / "Cancel"; afterwards the cell shows "Removed".
- Empty: "No letters yet. They arrive from perfx.digimuse.in/early-access."

---

## 20. `/admin/backtest/[id]` — ADMIN ONLY — `src/app/(app)/admin/backtest/[id]/page.tsx`

**Purpose:** scorecard for one back-test.

- **PageHeader:** eyebrow link "← Back-test" → `/admin?tab=backtest`; title: sim name; subtitle "{brand} · scored on {KPI} · {n} ad sets · {m} ads · predictions locked {date}".
- **Banners:**
  - Demo: "This back-test ran on fictional test personas, so it checks the pipeline, not accuracy."
  - Amber "**Cross-ad-set back-test.** …" when the grouping is campaign.
- **While running:** `RunProgress` (the same live screen as §10, with `internal` defaulting to false).
- **When done:**
  - Verdict box (green / indigo / amber / neutral): "**Verdict:** {text}".
  - Stats:
    - "PerfX: matchups called right" (hint "{r} of {n} · 95% range … · coin flip = 50%")
    - "Plain AI (no audience)" (or "running…"; hint shows the difference in points, "(bar: +x)", or "failed: …")
    - "Our #1 was the real #1"
    - "Could this be luck?" ("<0.1%" or %, hint "chance a coin flip does this well or better")
  - Card **"PerfX vs the baselines"**: rows "PerfX", "Plain AI (no audience)", "Brand's own pick", "Random"; columns "Who picks", "Matchups right", "95% range", "Our #1 = real #1", "Value captured". Footnote. Form → `rerunBaseline` with secondary "Run plain-AI baseline" (or "Run plain-AI baseline again") and a status text ("Running in the background; refresh in a minute.").
  - **One card per ad set** (action "PerfX {r}/{p} matchups · {t} too close"): "Real rank", "Ad", "Real {KPI}", "Impressions", "PerfX rank" ("pick" badge green or red), "PerfX score", "Plain AI rank", "Brand pick" ("their pick" badge).
  - Card **"Where PerfX got it wrong · {n}"**: "Ad set", "Real winner", "Beat", "PerfX scores", "Plain AI" ("got it" / "also wrong"). Empty: "No misses." / "Nothing scored yet." Footnote.
  - `MissPatterns` card "What PerfX misreads".
  - Disclosure "Left out · {n} ads" listing ad name, group and reason.
  - Footer: "Cost ₹{x} · {n} people × {r} · engine {v}".
- **Legacy (old-format) view:** PageHeader "Back-test (old format) · …"; stats "Rank correlation (Spearman)", "Simulated #1 is real rank", "Random pick hits #1"; a note; Card "Simulated vs real" with columns "Sim rank", "Real rank", "Ad" ("sim pick"), "Sim click", "Score", "Real CTR".

---

## 21. Admin and internal items found on non-admin pages

- **Sidebar:** "Admin console" link with the "team" tag (`isAdmin`).
- **`/simulations/[id]`:**
  - `AudienceSummary internal={isAdmin}`: audience quality label and note, plus "· {g} built during this run · {m} matched before".
  - Amber banner "Team only · pool too thin." when `audience_quality === "new_audience"`.
- **`/ledger`:** the " · miss cause" header suffix and the `miss_cause` select (population / simulation / calibration / external).
- **Admins pass every `can()` check**, so they see all role-gated buttons.
- **Present in code but switched off:**
  - Wizard field "Team only · AI cost cap for this run (₹)"
  - RunProgress cost line "Team only · AI cost ₹x of ₹cap · a/b calls" (`internal={false}`)
  - ScoringNote weights line, and DetailTable's "Meta-delivery (exp.)" column (`internal={false}`)
  - Settings "Team only · AI cost this month" stat, and the whole "Score API" tab
  - Home "Reports ready" card

Server actions live in `src/app/actions/*`: brand, meta, competitors, customer, creative, studio, simulation, brief, deploy, misc, insights, workspace, admin, access, demo, loi-admin, backtest.
