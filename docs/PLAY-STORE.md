# Putting PrintAir on Google Play

Written 2026-12-25 for the January beta. It says what is already done, what only the owner can
do, and the order to do it in. Google changes its rules; where a rule matters, the link to
Google's own page is given so it can be checked on the day.

## How the Android app works

The Android app is a thin wrapper (Google calls it a Trusted Web Activity) that opens the live
site, `https://printair.guma.one`, full screen with no browser bar. So:

- **Everyday changes need no new upload.** Whatever is deployed to the website is what people see
  in the app the next time they open it.
- **The Android app itself is rebuilt only when its shell changes:** the name, the icon, the web
  address, or when Google requires a newer Android version.
- **The app ID is `one.guma.printair` and can never be changed** once the first file is uploaded.

## What is already done

| Piece | Where |
|---|---|
| Android app definition | `android/twa-manifest.json` |
| One-click build | `Build Android App.bat` (runs `scripts/android-build.mjs`) |
| Build tools on this PC | Java 17 and the Android SDK, in `C:\Users\<you>\.bubblewrap` |
| The file that lets the app run full screen | `public/.well-known/assetlinks.json` (the build fills it in) |
| "Delete my account" in the app and on the web | Account menu, Settings, and `/delete-account` |
| Admin queue for those requests | Admin → Deletion requests |
| Store pictures | `brand/play-store/` (7 phone screenshots, feature graphic, icon). Remake with `npm run store-assets` |

A test build was made on 2026-12-25 with a throwaway key: it produced a signed app bundle with the
right ID, version 1.0.0, targeting Android 16 (API 36), which is what Google requires for new apps
([target API rule](https://support.google.com/googleplay/android-developer/answer/11926878)). The
throwaway key and that build were deleted. **It has not been installed on a real phone yet.**

## Step 1. Before anything is uploaded

1. **Push to GitHub** (`Push to GitHub.bat`) and wait for the site to update. The Android icon is
   copied from the live site when the app is built, so the new logo must be live first. Check
   that `https://printair.guma.one/delete-account` opens.
2. **Finish the legal pages.** Google requires a privacy policy link. Fill in
   `src/data/legal.ts` (registered name, address, refund rule), have `/privacy`, `/terms` and the
   wording on `/delete-account` checked by someone qualified, then set `reviewed: true`. Until
   then both pages say "Draft". `deletionDays: 30` in that file is a promise to customers.
3. **Deploy the backend change** in
   `supabase/migrations/20261225000001_account_deletion_requests.sql` (one new table, three new
   functions, nothing existing changed). Until it is deployed, "Delete my account" still works,
   by opening an email to `hello@printair.ph` instead of recording the request. CI runs
   `tests/account-deletion.test.ts` against it on the next push; deploy after that is green
   (`npx supabase db push` from this folder, by whoever holds the Supabase login).
4. **Decide where people land after paying.** PayMongo sends them back to the address in the
   `SITE_URL` secret. If that is still the old website, someone paying inside the Android app
   ends up in a browser on the website. Pointing `SITE_URL` at `https://printair.guma.one` fixes
   it (see README, "Backend settings for the new address").
5. **Open a Google Play developer account** if there isn't one (one-off US$25, identity check
   that can take several days: start early).

## Step 2. Build the app file

Double-click **`Build Android App.bat`**.

- The first time, it asks you to **choose a password** and makes your signing key,
  `android/printair-upload.keystore`. Every future update of the Android app needs that file and
  that password. Copy the file somewhere safe (USB stick, password manager). It is never put on
  GitHub. If it is ever lost, Google can reset it, but that takes days.
- It then builds two files in `android/`:
  - `app-release-bundle.aab` is what you upload to Google Play.
  - `app-release-signed.apk` can be copied to an Android phone to try it directly.
- It adds your key's fingerprint to `public/.well-known/assetlinks.json`. **Push to GitHub again**
  afterwards so the site serves it.
  Then open `https://printair.guma.one/.well-known/assetlinks.json` in a browser: it must show
  a few lines of code containing `one.guma.printair`, not the PrintAir welcome page. (This has
  not been checked on the live site yet, because nothing has been pushed.)

The first build downloads Gradle and takes several minutes; later ones are quicker.

## Step 3. Create the app in Play Console

Create app → name **PrintAir**, default language English, type App, Free.

**Store listing**

| Field | Suggested |
|---|---|
| App name (30 max) | `PrintAir: Printing & Packaging` |
| Short description (80 max) | `Post a print job, compare quotations from verified printers, track to delivery.` |
| Category | Business |
| Contact email | `hello@printair.ph` |
| Privacy policy | `https://printair.guma.one/privacy` |
| App icon, feature graphic, phone screenshots | `brand/play-store/` |

Full description (edit freely; say only what is true today):

> PrintAir connects businesses in the Philippines with printing partners and designers.
>
> Tell us what you need in a few taps: boxes, labels, cup sleeves, bags, flyers, menus and more.
> Printing partners send you quotations. Compare price, turnaround and delivery side by side,
> choose the one you want, and follow the job from confirmed to delivered.
>
> No artwork yet? Commission a designer, review each revision, and send the approved file
> straight into a print project.
>
> For printing partners and designers: receive jobs that match what you do, send quotations or
> proposals, and keep customers updated as the work moves.
>
> Posting a project is free. PrintAir charges a platform fee when you confirm an order; the job
> itself is paid directly to your printing partner or designer.
>
> Available in English and Taglish.

**App content** (Policy → App content)

- **Privacy policy:** the link above.
- **App access:** most of PrintAir needs a login, so Google's reviewer needs one. Create a test
  customer account and give its email and password there.
- **Ads:** No.
- **Content rating:** answer the questionnaire. People can message each other and write reviews,
  so say yes to users interacting.
- **Target audience:** 18 and over.
- **Data safety.** A starting point, taken from what `/privacy` says the app collects. Confirm
  each line against the reviewed privacy policy:
  - Collected: name, email address, phone number (optional), city; files and photos people
    upload; messages between customers and partners; reviews; a record of platform-fee payments.
  - Not collected: device location, contacts, advertising or device IDs. Card and e-wallet
    details go to PayMongo and never reach PrintAir.
  - Encrypted in transit: Yes. Used for advertising: No.
  - Can users ask for their data to be deleted: Yes.
  - **Account deletion link:** `https://printair.guma.one/delete-account`
    ([Google's rule](https://support.google.com/googleplay/android-developer/answer/13327111)).

## Step 4. Upload to Internal testing

Testing → Internal testing → Create new release → upload `app-release-bundle.aab`. Accept
"Play App Signing" when asked. Add testers by email; they get a link to install.

## Step 5. Add Google's fingerprint (once)

Google re-signs the app with its own key, so the site must trust that key too, or the app shows a
browser bar at the top.

1. In Play Console open the **App signing** page (under Test and release → Setup; older menus
   call it App integrity) and copy the **SHA-256 certificate fingerprint** under "App signing
   key certificate".
2. In a terminal in this folder (replace the example with what you copied):

   ```powershell
   node scripts/android-build.mjs fingerprint AB:CD:EF:…
   ```

3. Push to GitHub. A few minutes later, close and reopen the app: the browser bar is gone.

## Step 6. From testing to public

- **Internal testing** (up to 100 people) starts as soon as the file is processed. This is enough
  for a January beta with invited testers.
- **A new personal developer account cannot publish publicly straight away.** Google requires a
  *closed test* with at least 12 testers opted in for 14 days in a row, then an application that
  Google reviews, usually within a week
  ([Google's rule](https://support.google.com/googleplay/android-developer/answer/14151465)).
  Recruit more than 12 so one person leaving does not restart the clock. Organisation accounts
  are not subject to this.

## When the Android app must be rebuilt

Run `Build Android App.bat` again after changing `android/twa-manifest.json`, the icon, or the
web address. It asks whether the last build was already uploaded; answer **y** and it moves the
version up, because Google refuses a version number it has seen.

If the app ever moves from `printair.guma.one` to another address, change `host`, `iconUrl`,
`maskableIconUrl`, the shortcut icons, `webManifestUrl` and `fullScopeUrl` in
`android/twa-manifest.json`, make sure the new site serves `/.well-known/assetlinks.json`, and
rebuild. The app ID stays the same.

## Known gaps

- **Carrying out a deletion request is not built.** The app records the request and admins see
  it, but removing someone's details safely needs a database function that anonymises the
  account and keeps the order and payment records. **Do not delete the login in the Supabase
  dashboard:** it would take the person's orders with it, and the order and payment ledgers
  refuse deletes. Build that function before the first real request arrives; until then, reply
  to the person and suspend the account from Admin → Users.
- **No "Report" button on reviews or profiles.** Google's rules for apps with user-written
  content ask for a way to report and block it from inside the app. Admins can already hide
  reviews; a report link for users is not built and a reviewer may ask for it.
- **Fees.** Google requires its own billing for digital goods. PrintAir's fee is for printing and
  design work done by people, which is normally outside that rule, but it is Google's call.
- **Not tested on a real phone.** Install the APK from Step 2 on one Android phone and go through
  sign up, post a project, pay, and "Delete my account" before inviting testers.
- **No crash reporting.** During the beta you will only hear about problems from testers.
- **No push notifications.** The app asks for no notification permission.
