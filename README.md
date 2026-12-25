# PrintAir PWA

The installable app version of PrintAir, the print-services marketplace for the Philippines. Customers post print and packaging projects, printing partners quote, the customer picks one, pays a small platform fee, and tracks the order to delivery. A second marketplace does the same for vetted freelance designers.

This is a **separate repo** from the PrintAir website (`printair_claude`). It has its own look, "Process", built on the four press inks, and it installs to a phone or desktop like a native app. It does everything the website does.

It is also **complete on its own**: the backend code (database migrations, security rules, edge functions, the backend test suites and the seed script) is mirrored here in [`supabase/`](supabase/README.md), `tests/` and `scripts/seed.mjs`, so the owner can compare the two front ends side by side and launch whichever one they choose. Read `supabase/README.md` before deploying anything from that folder — there is still only one live backend.

## How it relates to the website

| | Website (`printair_claude/landing`) | This repo |
|---|---|---|
| Screens, navigation, styling | Original cream-and-ember design | New "Process" design, phone-first, bottom tabs and sheets |
| Logic and data layer (`src/lib`, `src/contexts`) | Source | Carried over unchanged |
| Backend (Supabase schema, security rules, edge functions, PayMongo, emails) | Source, and for now the only repo backend changes are deployed from | Unchanged mirror in `supabase/` (copied 2026-09-20 from `acd1751`). Same live Supabase project |
| Accounts and data | Shared | Shared |

Because both front ends point at the same Supabase project, someone can start a project on the website and finish it in the app. When the database changes, change it in the website repo's `supabase/migrations/`, then copy the new migration and function files into this repo's `supabase/`, along with the regenerated `src/lib/api/database.types.ts` and any changed `src/lib/api/*.ts` files. (If this repo is chosen as the final one, that direction flips and `supabase/` here becomes the source of truth.)

## Try it with sample data (no backend needed)

On Windows, double-click **`Start PrintAir Demo.bat`**. Anywhere else:

```bash
npm install
npm run demo
```

The browser opens at `http://localhost:4180` with a yellow **Demo** button. Use it to switch between a visitor, a customer, a printing partner, a designer and an admin, and click through everything. The "backend" is a stand-in that runs inside the browser tab (`src/demo/`), so nothing is sent anywhere and no account is needed. What you do carries across roles — choose a quote as the customer, pay the mock platform fee, then switch to the partner and the job is in Active Projects — until you close the tab or press "Reset sample data". None of the demo code is included in a normal `npm run build`.

## Run it against the real backend

Requires Node 20 or newer.

```bash
npm install
cp .env.example .env     # then fill in the two values — the same ones the website uses
npm run dev
```

To try the install prompt, offline behaviour and update flow, use a production build, since the service worker is off in dev:

```bash
npm run build
npm run preview          # http://localhost:4175
```

## Checks

```bash
npm run check            # lint + typecheck + unit tests + build
```

The unit tests cover the client-side validation and the dimensions parser.

```bash
npm run test:e2e         # every screen, form and whole job, clicked through in a real browser
```

The end-to-end tests in `e2e/` use Playwright against the sample-data mode above, at desktop and phone size, so they need no backend. They take about five minutes; `e2e/README.md` lists what they cover. First time on a machine: `npx playwright install chromium`.

The backend suites that exercise row-level security, the database functions and the payment flow are in `tests/`; they need Docker and a local Supabase stack, so they run separately:

```bash
npx supabase start        # then copy API URL, anon key and service_role key into .env
SEED_PASSWORD=… SEED_ADMIN_EMAIL=… npm run seed   # optional sample data (local stack only)
npm run test:backend      # refuses to run against anything but a local stack
```

## Google Play

The Android app is a thin wrapper around the live site. `Build Android App.bat` builds and signs it; [`docs/PLAY-STORE.md`](docs/PLAY-STORE.md) is the step-by-step for getting it onto Google Play, including what is still open.

## Deploy

Any static host works. Build command `npm run build`, output folder `dist`, and two build-time variables: `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.

- **Cloudflare Pages:** `public/_redirects` (single-page-app rewrite) and `public/_headers` (no-cache on the service worker and manifest) are picked up automatically.
- **Netlify / Vercel:** the stale `netlify.toml` and `vercel.json` were removed in security P4; the app is deployed on Cloudflare (`wrangler.jsonc`, `public/_headers`, `public/_redirects`).

An installable app must be served over **HTTPS**.

### Before you launch

1. **Legal pages.** `/privacy` and `/terms` are plain-language drafts that describe what the app really does with data. Fill in `src/data/legal.ts` (registered name, address, contact email, what happens to the platform fee on a cancelled order), have both pages checked by someone qualified in Philippine law, then set `reviewed: true`. Until then both pages show a "Draft" notice and the build prints a reminder.
2. **The "Inspiration" cards** use stock photographs and sample wording, so they are shown as "Ideas to start from". When you have real jobs to show (with the customer's permission), replace `INSPIRATION_ITEMS` in `src/data/catalog.ts` and set `STORIES_ARE_REAL = true` in `src/pages/LandingPage.tsx`; the section becomes "Made with PrintAir" with each customer's place and quote.
3. **`VITE_APP_URL`** (optional build variable): the app's public address. With it set, links shared on Facebook, Messenger or Viber show the PrintAir share picture (`public/share-card.png`, made from `brand/share-card.html`).

### Backend settings for the new address

The app runs on its own address (for example `app.printair.ph`). Two things on the backend know about addresses:

1. **Supabase → Authentication → URL Configuration:** add `https://<your-app-address>/reset-password` to the redirect URLs. Without it, password-reset emails requested from the app open the website instead.
2. **`SITE_URL` (edge function secret).** `create-booking-checkout` builds PayMongo's return link from `SITE_URL`, and `send-notifications` builds email links from it. While `SITE_URL` points at the website, a customer who pays from the app is sent back to the **website's** `/checkout/return` afterwards. The payment itself still settles (that happens by webhook, independent of where the browser goes) and the order shows as confirmed when they reopen the app, but the hand-off is not seamless, and if they are not signed in on the website that page cannot show their payment. Pick one:
   - **Serve this app at the `SITE_URL` address**, replacing the website there. Nothing else to do.
   - **Keep both.** Apply the small change in [`docs/BACKEND-FOLLOWUPS.md`](docs/BACKEND-FOLLOWUPS.md), which lets each front end say where to return to, checked against an allowlist.

Edge function CORS is already `*`, so the assistant and checkout calls work from any address.

## What makes it an app

- **Installable.** Web manifest, full icon set (standard, maskable, Apple touch), three home-screen shortcuts. "Get the app" is always on show — in the welcome page's header and footer, as a banner, and in the account menu — and hides itself only inside the installed app. Where the browser offers an install dialog (Chrome, Edge, Samsung Internet) it opens that; everywhere else it shows the two steps for that device (iPhone and iPad: Share → Add to Home Screen), because those browsers give a site no install button. On a dev server installing is off (no service worker), and the sheet says so.
- **Opens where you work.** The installed app starts at `/app`, which sends a signed-in person straight to their own workspace and everyone else to the welcome screen with sign-in open.
- **Works without a browser around it.** Every screen has its own way back, safe-area padding for the notch and home indicator, and no reliance on browser dialogs.
- **Works on a weak connection.** The app shell, fonts and icons are saved on the device, so the app always opens. What you *read* (your projects, quotations, orders, profiles, the directories) is also kept per signed-in person as a "last seen" copy (`src/pwa/lastSeen.ts`): the network is always asked first, and the copy is shown only if the network fails or takes more than a few seconds, always with a strip saying when it was saved, and a Refresh button once the real answer lands. What you *send* (submitting, quoting, choosing, paying, uploading) is never saved, queued or replayed: it reaches the server now or fails with a plain message. Payment rows are never shown from a copy. Signing out erases it; copies expire after 7 days. The service worker itself still never caches Supabase, sign-in, files, edge functions or PayMongo (`vite.config.ts`).
- **Light on data.** Only the Latin font cuts and the code are precached (not icons, other alphabets or the share picture). Each role's screens load on demand and are warmed while the browser is idle. Idea photos are requested at the size drawn. On a data-saver or 2G connection the app skips warming and decorative photos altogether (`src/pwa/connection.ts`).
- **Updates ask first.** A new version downloads in the background and shows "A new version of PrintAir is ready — Refresh", rather than reloading under someone halfway through a quote. An open app checks for updates hourly.

## What makes it friendly

Added for the people it is for: owners of small Filipino businesses, on their phones. It all lives in `src/delight/`, needs no backend change, and the rules for it are in `docs/AGENT-HANDOFF.md` §6a. The bigger versions that do need the backend are in `docs/BACKEND-FOLLOWUPS.md` §5.

- **Pip**, a little paper plane, keeps you company while things load, on empty screens, on the order progress card, offline and at celebrations. Never near prices or payments.
- **Taglish voice** (off by default; account menu → This device). Playful edges only: money, errors and statuses stay in plain English.
- **Suki status.** Ka-negosyo → Suki (3 delivered orders) → Super Suki (10). Recognition only; it promises no perks.
- **Print this again.** A delivered project reopens in the builder with everything filled in. Partners quote it fresh.
- **In season now.** 11.11, 12.12, Christmas, Valentine's, graduation and New Year kits, each with the days left to order in time. Shown only while the window is open.
- **Your budget.** An optional figure that travels to partners as a labelled line in the notes.
- **Preview on a product.** An uploaded logo or image drawn on a cup, box or bag, on the device. Captioned as not a print proof.
- **Pay with GCash · Maya · Card**, shown on the fee card before the button is pressed.
- **Show it off.** A Stories-sized picture of a delivered job, with the customer's own photo and caption, for the phone's share sheet.
- **Ask someone's opinion.** Sends a plain summary of the quotes to any chat app.
- **Invite a ka-negosyo**, from the account menu.
- **Top-rated printing partners** on the welcome page, from real reviews only.
- **Order progress the way a delivery app tells it:** one friendly sentence and a bar that fills. The dated timeline stays as the record.
- **Sounds, a small vibration and confetti** for the good moments (a new quote, payment received, delivered). Once per event, off with one switch, skipped for reduced motion.
- **Happening on PrintAir.** A small, silent line about something real that just happened ("A coffee shop in Pasig City just posted a print project"): business type and city only, never a name or an order's details. Off until the backend function in `docs/BACKEND-FOLLOWUPS.md` §6 exists; then set `VITE_ACTIVITY_FEED=1`.
- **Dark mode (Beta).**

The logo is the supplied artwork in `brand/printair-mark-source.png`. `npm run icons` cuts it out onto a transparent background (`public/logo-mark.png`, used inside the app) and makes every icon size from it. Replace that one file and re-run to change the logo everywhere.

## Where things are

```
src/
  lib/            data layer, validation, pricing, dimensions  (shared with the website — don't fork)
  contexts/       sign-in state                                (shared with the website)
  data/catalog.ts print categories, materials, specialties
  components/ui/  the Process design kit
  components/shell/  AppShell (tabs / side rail), PublicShell, AccountSheet
  pages/          one folder per role, plus public pages
  pwa/            install prompt, update toast, offline screen, /app entry
supabase/        backend mirror: migrations, edge functions, config (see supabase/README.md)
tests/           backend suites (npm run test:backend)
e2e/             end-to-end tests in a real browser (npm run test:e2e)
scripts/         make-icons.mjs, seed.mjs
docs/
  backend/                the website repo's engineering notes
  AGENT-HANDOFF.md        start here if you are picking this repo up (person or AI agent)
  DESIGN-SYSTEM.md        tokens, kit, patterns, and the rules that keep parity
  FEATURE-INVENTORY.md every feature, as a checklist against the original
```

## Differences from the website, on purpose

- Browser `confirm()` / `prompt()` / `alert()` are replaced by designed sheets and toasts. Each still exists, and reasons are still required where they were.
- A selected printing partner can now download the customer's artwork from Active Projects. The original promised this and the database already allowed it, but no screen offered it.
- Quote and proposal comparison adds "Lowest price" and "Fastest" labels when there is more than one offer. They state facts; the customer still chooses.
- Public directories add search and category filters over the already-loaded list.
- A global "You're offline" strip and an offline screen for signed-in areas.
- Help in the account menu goes to "How it works" (in the original it did nothing).
- "Send password reset link" is in every role's account menu (the original offered it only in Partner Settings).
- The welcome page asks "What brings you to PrintAir?" straight under the hero, with two large doors: "I need something printed" opens the project builder, "I run a printing business" opens partner onboarding (plus a line for designers). The website had the same pair as smaller cards inside its hero. Hidden for a signed-in partner, designer or admin.
- Public profiles gain a call to action: "Start a project" on a partner, "Request a design" on a designer (customers and visitors only).
- Starting a design request from anywhere in the customer area moves to My Designs first, so the new request is on screen when the form closes.
- The welcome page is one page rather than a stack of marketing sections. Left out on purpose, because they were decoration or sample content rather than features: the scrolling marquee, the navbar's scroll-spy and progress bar, the four sample partner cards with count-up statistics (the real directory is one tap away), and the "featured" builder preview card. Everything a visitor can *do* there is kept: start a project (from the hero, a category, or an idea card), filter the ideas, explore, reach both directories, join as a partner or designer, read how it works, and find the contact address.
- A "Frequently asked questions" section at the foot of the welcome page (`src/data/faq.ts`, `src/components/marketing/Faq.tsx`), added 2026-10-01 to answer pre-project questions: how it works, cost and the 5% platform fee, production time, how partners are vetted, tracking, payment methods, delays. Answers describe what the app and backend actually do; change them with the rule they describe. `/#faq-<id>` opens one question. Also emits FAQPage structured data.
- The welcome-page footer is fuller: a "Start a project" band, then For customers / For businesses / Help (deep links into the FAQ) / Company columns, PayMongo payment methods, and legal links. "FAQ" joins the header at extra-wide sizes.
- **Taglish** (2026-10-02, owner's request): the whole app except admin can be switched between English and Taglish with the EN / Taglish switch (welcome header, public pages, app top bar and side rail, sign-up, account menu). Errors, statuses and payment explanations are translated too; peso amounts, dates and anything stored in the database stay as they are; Privacy and Terms stay English. Rules and glossary: `docs/TAGLISH.md`.
- `/app` (the installed app's start address) did not exist on the website. Opened offline with a saved sign-in it shows the offline screen and recovers when the connection returns.

Last full parity pass against the website: 2026-09-20 (every page and stateful component compared function by function; `src/contexts` byte-identical, `src/lib` identical apart from a no-op regex escape and two added files).
