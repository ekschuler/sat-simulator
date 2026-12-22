# CLAUDE.md — 2xSAT

Plain-language guide to how this project works today, for the owner and for Claude.

## What it is

2xSAT is an SAT practice website. Every question was written by the owner.
Students can:

- try a short **free demo** (no account needed),
- sign up, then pay **$9.99/month** (Stripe) to unlock:
  - **Full practice tests** that work like the real digital SAT (Bluebook-style):
    Reading & Writing Module 1 → Module 2 (Easy or Hard) → Math Module 1 → Module 2 (Easy or Hard), timed.
  - **Practice banks** (Math ~337 questions, Reading & Writing ~167) filtered by domain, topic and difficulty.
  - **History and review**: past sessions, past tests, missed questions, cumulative summary.

## Tech stack (no build step)

- Plain **HTML / CSS / JavaScript**. No framework, no `package.json`, no bundler.
  What's in the repo is exactly what gets served.
- Hosted on **Vercel** (Vercel Analytics script in `simulator.html`). There is no `vercel.json`,
  so Vercel just serves the files as a static site.
- **Supabase** for login (email + password) and the database.
  Loaded from a CDN, pinned to an exact version: `@supabase/supabase-js@2.120.0/dist/umd/supabase.js`.
- **MathJax 3.2.2** (CDN, pinned) draws math written in LaTeX (`\( ... \)` and `$$ ... $$`).
- **Desmos** calculator, embedded as an iframe.
- **Sentry** (CDN script) for error reporting on several pages.
- **Stripe** for payments, but *only through Supabase Edge Functions* (see below). No Stripe code is in this repo.

## The pages

| File | What it does |
|---|---|
| `index.html` | Marketing / landing page. "Try demo" and "Unlock" buttons, pricing ($9.99/mo). |
| `checkout.html` | Sign up / log in page (despite its name, it does not take payment itself). |
| `dashboard.html` (+ `dashboard-auth.js`) | Home after login. If paid: start/resume/retake Test 1 and Test 2, start/resume practice, review, history links, "Manage subscription". If not paid: "Upgrade to Unlock" buttons. |
| `simulator.html` (+ `app.js`) | The test/practice engine itself. Everything happens here, controlled by the URL (see below). |
| `history.html`, `practice-history.html`, `test-history.html` | Lists of past practice sessions and tests. |
| `reset-password.html` | Where the "forgot password" email link lands. |
| `terms.html`, `privacy.html` | Legal pages (updated 2026-12-22: Stripe, Apple/RevenueCat, Sentry, Desmos, in-app deletion, under-13s). |
| `support.html` | Help & Support page (App Store Support URL): FAQs + **support@2xmath.com** (free ImprovMX forwarding to the owner's Gmail; DNS MX/TXT records in Vercel, where 2xmath.com is registered). |
| `Project File` | An older design note (not used by the site). |

### How `simulator.html` decides what to show

It reads the URL. Examples:

- `simulator.html?mode=practice&demo=1` → free demo (`demo.json`, 8 questions)
- `simulator.html?mode=practice&subject=math` → math practice bank (`practice.json`)
- `simulator.html?mode=practice&subject=verbal` → R&W practice bank (`verbal-practice.json`)
- `simulator.html?mode=test&subject=full&testVersion=T1` → full practice test 1
- extra flags: `resume=1`, `fresh=1`, `review=...`, `sessionId=...`, `attemptId=...`

`app.js` (~3,800 lines) holds all of the engine: timer, flagging, answer pills, grid-in
validation, Module 2 Easy/Hard routing, scoring, review screens, saving progress to Supabase.

**Auto-save (added 2026-12-21, app + website):** every answer is saved ~1 s after it's chosen
(`noteAnswerChanged` → `runAutosave`), tests also every 20 s (time left) and when the page is hidden, so
leaving via Home / closing the app never loses work; Home then shows Resume. Practice saves into the
cumulative in-progress bank row (`savePracticeSessionToDB`); tests into the module's in-progress
`test_sessions` row (`saveTestProgress`, also used by Save & Exit). Saves run one at a time, and
`stopAutosave()` runs before a module/session is finished so a late save can't flip it back to
in_progress (`resumeAutosave()` when the next module starts). Questions answered in an unfinished practice
session are remembered on the device (`practiceDraft_<subject>` in localStorage) so a session continued via
Resume still counts them when it's finished. Practice "End Session" is now **Finish**; on phones it's a gold
button in the top bar (not under •••), and a "✓ Saved" note appears next to "← Home".

## Question files

All questions are JSON files in the repo root; images are in `assets/`.

- Full tests: `MathT1-Mod1.json`, `MathT1-Mod2E.json`, `MathT1-Mod2H.json`, and the same for
  `T2`, `T3`, and for `Verbal…`. (Test 3 files exist, but the dashboard only shows Test 1 and Test 2 buttons.)
- Practice banks: `practice.json` (math), `verbal-practice.json` (reading & writing).
- Demo: `demo.json`.

Question format (short version): `type` is `"mcq"` (with `choices` and `answerIndex`) or
`"gridin"` (with `answer`, `answersAccepted`, `validation`). Math in LaTeX, images by filename in `assets/`.

## Supabase

`supabase-config.js` creates `window.supabaseClient` with the project URL and the
**publishable (anon) key**. That key is *meant* to be public — it's safe in the browser
**only because Row Level Security (RLS) limits what each user can see**. Never put the
**service_role / secret** key, a Stripe secret key, or any other secret in this repo.

Tables (a full record of the SQL and RLS policies is in `supabase/snapshot-2026-12-14.sql`;
later changes are the numbered files in `supabase/`, run by hand in Supabase → SQL Editor):

| Table | Used for | Key columns seen in the code |
|---|---|---|
| `profiles` | One row per user; whether they've paid. Created automatically at sign-up by the `handle_new_user` trigger. Users can only **read** their own row, never change it. | `id` (= user id), `access_status` (`"demo"` / `"paid"`), `stripe_customer_id` |
| `practice_sessions` | Practice progress and snapshots | `user_id`, `set_id`, `subject`, `status` (`in_progress` / `completed` / `abandoned`), answers |
| `test_sessions` | Each test module attempt | `user_id`, `attempt_id`, `test_id`, `module_file`, `status`, `answers` |
| `test_results` | Not used by the website. RLS on with no policies, so nobody can read or write it from the browser. | — |

RLS is ON for every table, and Supabase's `rls_auto_enable` helper switches it on for any new table automatically.

## How payment works today (Stripe)

1. A logged-in user clicks "Unlock" / "Upgrade". The page calls the Supabase Edge Function
   **`quick-processor`**, which returns a Stripe Checkout URL, and the browser goes there.
2. After paying, Stripe sends the user back (the dashboard understands `?paid=1`).
3. Stripe calls the Edge Function **`stripe-webhook`**. It checks the message really came from
   Stripe, then sets `profiles.access_status = 'paid'` and saves `stripe_customer_id`.
   **Fixed in step 4 (deployed 2026-12-15):** it now also handles `customer.subscription.updated`
   and `customer.subscription.deleted`, so cancellations remove access.
4. "Manage subscription" calls the Edge Function **`customer-portal`**, which returns a
   Stripe Customer Portal link.

Copies of the deployed Edge Functions are in `supabase/functions/` (copied by hand from the
Supabase dashboard: `quick-processor`, `stripe-webhook`, `customer-portal`). Their keys come from Supabase
secrets via `Deno.env.get(...)` — never write a key into the code.

## Who has paid: three switches (step 4, `supabase/002-payment-sources.sql`)

**Live since 2026-12-15:** 002 run in Supabase (2 paid via Stripe — one is the owner's own account —
2 demo), new `stripe-webhook` deployed, Stripe endpoint listens to `checkout.session.completed`,
`customer.subscription.updated`, `customer.subscription.deleted`. `revenuecat-webhook` deployed with
Verify JWT off; RevenueCat webhook "Supabase" (production + sandbox) → test event returned 200.

`profiles` has `stripe_active` (set by `stripe-webhook`), `apple_active` + `apple_expires_at`
(set by `revenuecat-webhook`) and `manual_access` (set by hand, e.g. owner or App Review account).
A trigger sets `access_status = 'paid'` if any switch is on, else `'demo'` — so never write
`access_status` directly; flip a switch instead. To give someone free access: Table Editor →
profiles → set `manual_access` to true.

**`supabase/003-missing-profiles.sql`:** some older login accounts had no `profiles` row (created
before the `handle_new_user` trigger), so payments couldn't mark them paid. 003 adds a demo row
for every login without one, and both webhooks now **upsert** (create the row if missing).

**`sync-apple-access` (Edge Function, Verify JWT ON):** the app's "please re-check me" call. It asks
RevenueCat's REST API (`GET /v1/subscribers/{supabase user id}`, secret `REVENUECAT_SECRET_KEY` — a v1
`sk_` key, stored only in Supabase secrets) whether `full_access` is active and upserts `apple_active` /
`apple_expires_at` for the caller only. Added 2026-12-16 after a TestFlight purchase was first recorded
under an anonymous RevenueCat id: the webhook ignored it and the later alias/restore sent no new event.
The paywall calls it while "Unlocking…" and auto-unlocks on open if RevenueCat already shows
`full_access`. `ready()` now also refuses to buy/restore unless RevenueCat's app user id equals the
Supabase user id.

**Step 6 — `delete-account` (Edge Function, Verify JWT ON) + `delete-account.html`:** Apple-required
in-app deletion. The user types DELETE; the function (for the caller only) cancels any Stripe
subscription first (if that fails, nothing is deleted), deletes the RevenueCat subscriber (best effort),
deletes their rows in `practice_sessions`, `test_sessions`, `test_results`, then `profiles`, then the
login (`auth.admin.deleteUser`). Apple subscriptions can't be cancelled by the app, so the page warns
Apple subscribers and links to Apple's subscription settings. Reached from **`account.html`**
(the gear ⚙ in the app's dashboard top bar, which replaces "Log Out" there): email, subscription
status (Apple renewal date + Manage subscription, or Unlock / Restore), Terms, Privacy, Log out,
Delete account; afterwards `checkout.html?deleted=1` shows "Your account has been deleted."
If a new table with user data is ever added, add it to `USER_TABLES` in the function.

`revenuecat-webhook` (Edge Function, "Verify JWT" OFF) checks the `Authorization` header against the
secret `REVENUECAT_WEBHOOK_AUTH` (same value stored in RevenueCat's webhook settings; never in this
repo). Grants on INITIAL_PURCHASE/RENEWAL/UNCANCELLATION/PRODUCT_CHANGE…, removes on EXPIRATION,
moves access on TRANSFER. The app must log users into RevenueCat with their Supabase user id.
Both webhook functions keep their logic in an exported handler, tested with Deno against
simulated events.

## Known gaps worth knowing about

- **Access is only checked in the browser.** The question JSON files are public on Vercel,
  so anyone who knows a file name can download it. `?paid=1` on the dashboard also flips the
  buttons to "paid" for that page view (the simulator re-checks the database, so it can't be used to start a test).
- Edge Functions are copied into the repo by hand; the dashboard version is what actually runs.

## iPhone app decisions (agreed)

- Wrap this site with **Capacitor**, like the owner's other app (WellRec).
- In the app, payment is **Apple in-app purchase via RevenueCat**: an auto-renewing subscription at **$9.99/month, no free trial**.
- **Stripe stays on the website only** (1 subscriber at the time of the decision). The app never shows Stripe buttons or links.
- `profiles` remains the single source of truth for paid access. Both the Stripe and the Apple/RevenueCat webhooks write to it.

## iPhone app (Capacitor)

- App Store name **2xLearning: SAT Prep**; name under the icon **2xLearning** (one app; ACT/SSAT may be
  added later inside the same app rather than as separate apps). Inside the app the SAT course is still called **2xSAT**.
- Bundle ID **`com.twoxsat.app`** (permanent, invisible to users; no personal name anywhere in the app).
- App Store Connect: bundle ID registered (Identifier "2xLearning") and app record created as
  **2xLearning: SAT Prep**, SKU `twoxsat-ios`. Individual developer account, so the App Store
  shows the owner's legal name as seller unless the account is later moved to an LLC.
- Subscription (App Store Connect): group **2xLearning Access** (display name "2xLearning"),
  subscription **Monthly**, product ID **`com.twoxsat.app.fullaccess.monthly`** (permanent),
  1 month, **$9.99**, no free trial, display name "Full Access". The paywall screenshot for
  review is added once the paywall exists. Paid Apps agreement, tax and banking: active. Small Business Program
  application submitted 2026-12-15 (15% commission once accepted).
  A 3-month option may be added later in the same group.
- RevenueCat: project **2xLearning**, App Store app with bundle ID `com.twoxsat.app`. Apple
  In-App Purchase key ("RevenueCat", `.p8`) uploaded straight into RevenueCat by the owner; the
  `.p8` file is kept privately by the owner and must NEVER be added to this repo.
  Product `com.twoxsat.app.fullaccess.monthly` (label "Full Access – Monthly"), entitlement
  **`full_access`**, offering **`default`** with package **Monthly** (`$rc_monthly`).
  Public app key (`appl_…`) is in `purchases-config.js` (safe to ship; `sk_` secret keys never go in
  the repo). Product status shows "could not check" because no optional App Store Connect API key is
  uploaded — purchases still work.
- **Purchase screen (step 5):** `paywall.html` (app only; the website redirects to the dashboard).
  `purchases.js` (`window.Purchases2x`) talks to the native RevenueCat plugin
  (`@revenuecat/purchases-capacitor` **14.2.0**, via `Capacitor.nativePromise("Purchases", …)` — no
  bundler). RevenueCat's app user id = the Supabase user id (`ready(userId)` configures or logs in).
  After a purchase/restore the page polls `profiles.access_status` until the webhook marks the user
  paid, then opens the dashboard. Shows Apple's required renewal wording, Restore purchases, and
  links to Apple's standard Terms of Use (EULA) + `privacy.html`. In the app: dashboard unlock
  buttons and the demo's "Unlock Full Access" open `paywall.html`; Apple subscribers get a
  "Subscription" link (opens apps.apple.com/account/subscriptions); logging out also logs out of
  RevenueCat. Flows tested in a browser against a simulated RevenueCat (success, cancel, error,
  restore, offline, already paid, website).
  The temporary purchase diagnostics panel was **removed** on 2026-12-22 before App Store submission
  (`purchases.js` keeps a no-op `diagLog()` and clears the old `rcDiag` / `rcDiagLog` keys).
- **Test purchases: use TestFlight** (free, uses the tester's real Apple ID, "monthly" lasts about a
  day). Xcode-run builds need a Sandbox Apple Account, which proved fiddly (email/phone verification);
  a sandbox tester exists (a Gmail "+sandbox" alias of the owner's address) but isn't needed.
  **Build 5 (2026-12-16): first end-to-end working purchase** — TestFlight purchase → RevenueCat →
  `sync-apple-access` → profile paid → app unlocked. Planned App Review login (a normal 2xSAT
  account with `manual_access` on): `review@2xmath.com`, to be created at step 7.
- App icon: cream "2x" in **Roboto Slab 800** on deep blue **#1a389f**, with 24 evenly spaced gold
  (#f3c84b) rays in a long/short rhythm, centred on the "2x" ("illumination"; inspired by, not copied
  from, a flat editorial icon style). Master file `design/app-icon-1024.png`; installed in
  `ios/App/App/Assets.xcassets/AppIcon.appiconset/`. Launch screen (`Splash.imageset`) is the same
  design, smaller and centred (iOS crops the square image to the screen).
- **App visual refresh (app only):** `app-refresh.css` (added by `app-mode.js` only inside the app;
  every rule starts with `html.is-app`, so the website never changes). Fraunces headings + Inter
  text, bundled in `fonts/` (SIL OFL licences included). Deep blue top bars, gold accents, softer
  cards, buttons that "press", gentle fade-in. `dashboard-refresh.js` adds card icons, a blue
  welcome area and three progress tiles from the user's own data, split by subject (never blended):
  **Math** and **Reading & Writing** = different bank questions answered / total in `practice.json` /
  `verbal-practice.json` (read from the files, so totals follow question edits), with a progress bar and
  that subject's "% correct" from finished sessions once 10+ are answered; **Practice tests** = Test 1 / Test 2
  finished (Math Module 2 completed), retakes count once, "/ 2". (Score estimates and "focus area" were
  considered and deliberately left out.)
- **Phone calculator** (`simulator.html` phone rules + `openCalculator` / `toggleCalculatorSize` in `app.js`):
  on screens up to 600px wide the Desmos calculator is a sheet over the lower part of the screen
  (44px header + 520px for Desmos, or the whole screen on small phones), so the question stays visible and
  scrollable above it; "Full screen" / "Half screen" switches its size. Computers keep the side panel.
  Why 520px: on phones Desmos uses its **own math keypad (~320px)**, and below ~490px its typing line is
  squeezed to nothing (measured against the real desmos.com page). Confirmed working on the owner's iPhone
  (TestFlight, 2026-12-20). If the iPhone keyboard opens (Desmos "ABC"),
  `fitCalculatorToKeyboard` makes the sheet fill the space above it: in the app via the
  **`@capacitor/keyboard` 8.0.6** plugin (`capacitor.config.json` → `Keyboard.resize: "native"`); in a phone
  browser by lifting the sheet by the keyboard's height (`visualViewport`).
  The iframe is the full public desmos.com page (its ⋯ menu shows Log In / Sign Up); see the Desmos item in
  the App Store to-do list.
- **Phone fixes in `simulator.html` (≤600px):** the question column and topic pill never grow wider than the
  screen; long display math scrolls sideways inside its own box; pictures sized small for computers
  (`max-width:20%` etc.) show at up to 75%; the review bar is one row (Prev · Show/Hide Explanation · Next);
  tables use smaller text and scroll inside their box if still too wide; math inside a sentence that's wider
  than the screen scrolls in place; `body { overflow-x: clip }` stops anything sliding the page sideways.
- **Submitted to App Review on 2026-12-23** (version 1.0 + the Monthly subscription). Free download,
  all countries except China mainland (it needs an ICP filing number, and Supabase/Vercel/Desmos are unreliable there).
  Not "Made for Kids" (Apple's Kids category is 11 and under); age rating 4+. App Review login: review@2xmath.com
  (manual_access on; password only in App Store Connect). Open follow-ups: Desmos licensing for a paid app,
  iPad support, Test 3 content, Home wording ("Resume … (N answered)" / "Review Last Finished Session"),
  Home tiles not resetting after Start Over.
- **App Store screenshots:** `design/app-store-screenshots/` (six 1320 × 2868 PNGs + README + sources).
  Listing text: `design/app-store-listing.md`. American spelling throughout ("Practice", "canceled").
- Safe areas: content draws behind the status bar (`viewport-fit=cover`, no `contentInset`);
  `app-refresh.css` pads headers with `env(safe-area-inset-top)` and a fixed blue strip sits behind
  the clock. Status bar text is white (`UIStatusBarStyleLightContent` in Info.plist).
- iPhone-only for now (iPad removed under Xcode → General → Supported Destinations, set on the
  owner's Mac). `ITSAppUsesNonExemptEncryption = false` in Info.plist (only standard HTTPS), so
  TestFlight uploads skip the encryption question. Version 1.0; raise the build number for each upload
  (Xcode → App → General → Build). Build 1 uploaded to TestFlight on 2026-12-15 (early test build,
  no payments yet). TestFlight internal group **Me** (owner added; automatic distribution on).
- Capacitor **8.6.3** + `@capacitor/keyboard` 8.0.6 (exact versions in `package.json`), Swift Package Manager (no CocoaPods), iOS 15+.
- The website files stay where they are. `npm run copy-web` copies them into `www/`
  (ignored by git), and Capacitor packs `www/` into the app.
- On the Mac, keep the project in `~/Developer/2xsat-app`, **not** on the Desktop: macOS privacy
  protection stops Xcode reading Desktop files ("I/O error" / "cannot be accessed").
- `ios/` is the Xcode project. Open it with `npx cap open ios`.
- After changing any website file: `npm run ios` (copy → sync → open Xcode), then press ▶ in Xcode.
- `app-mode.js` loads first on every page and sets `window.IS_APP` (true inside the iPhone app).
  Mark elements `class="web-only"` (hidden in the app, e.g. Stripe) or `class="app-only"`
  (hidden on the website). In the app: logged-out users start at `checkout.html` (log in /
  sign up) instead of the marketing page; Stripe buttons say "Full access coming soon";
  **Welcome screen** (`welcome.html`, app only): 3 swipeable slides shown once, on first launch while
  logged out (`index.html` checks the `welcomeSeen` localStorage flag; logging in also sets it), ending
  in Create an account / I already have an account / Try 8 free questions (no account needed).
  The account itself is never called "free" (a free account only gets the demo).
  **Home tour** (`dashboard-refresh.js` + `app-refresh.css`, app only): the first time Home shows on a
  phone, 3 tips light up Practice, Practice tests and the progress tiles (Next / Skip / Got it);
  then the `homeTourSeen` localStorage flag stops it showing again.
  password-reset emails link to `https://www.2xmath.com/reset-password.html`;
  Vercel Analytics is skipped.
- `.vercelignore` keeps all app files (`package.json`, `ios/`, `scripts/`…) off Vercel, so
  the website is still served as plain static files with no build step.

## Working rules for this project

- Owner is a beginner: explain before building, one step at a time, with exact test steps.
- Commit after each working step.
- Never commit secret keys (service_role key, Stripe secret key, RevenueCat secret key, Apple keys / `.p8` files).
- Keep Row Level Security ON for every table; each user may only read/write their own rows.
