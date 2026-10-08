# Security slice P1 — close the holes (2026-10-08)

Source: the three-app security audit of 2026-10-07 (project doc `claude/security-audit-2026-10-07.md`), PrintAir findings PA-1 to PA-7, PA-11 and PA-17.

**Migration:** `supabase/migrations/20261008000001_security_p1.sql` — paste into the Supabase SQL editor (safe to re-run), or `supabase db push`.
**Edge Functions:** redeploy all four (`supabase functions deploy chat-assistant create-booking-checkout paymongo-webhook send-notifications`).
**Site:** push to `main` as usual.

> Repo rule reminder: the backend is mirrored from the website repo. These changes were made here first because the audit was run here; the owner decides whether to copy them to the website repo or retire that mirror.

## What changed

### Grants (PA-6)
Hosted Supabase gives `anon` and `authenticated` every privilege on every new table and function, so the earlier `REVOKE … FROM PUBLIC` blocks never applied and row-level security was the only guard. The migration revokes everything from both roles, resets the default privileges so new objects start locked, and re-grants exactly what the app uses — table by table, and for `profiles`, `partner_profiles`, `designer_profiles` and `notifications` column by column. The pg_cron mailer `dispatch_notifications()` is callable only by `postgres` and `service_role`. (The owner revoked the mailer and TRUNCATE/REFERENCES/TRIGGER live on 2026-10-08; the migration makes a fresh database match.)

### No more phishing relay (PA-2)
- `profiles.email` can't be changed by its owner any more (trigger + column grant). It is a copy of the sign-in email, kept in step by the auth trigger.
- `notifications`: users can set `read_at` and nothing else. `attempts >= 0` is enforced.
- The dispatcher takes the recipient address from the auth account, not the profile row, and only links same-site paths (a `//host` or `@host` path falls back to `/`). The dispatch secret is compared in constant time.

### Prices can't change under the customer (PA-3)
- A **submitted** quotation or proposal is frozen (RLS lets partners edit DRAFT only). The partner UI shows the submitted figures with one action: **Withdraw and quote again**.
- `orders.agreed_total` / `design_orders.agreed_price` snapshot the price at selection.
- `select_quote(p_quote_id, p_expected_total)` and `select_design_proposal(p_proposal_id, p_expected_price)` refuse if the row's price differs from what the customer saw; the client passes the price on screen.

### Partners are reviewed like designers (PA-4)
- New `partner_profiles` start as `pending_review` (existing partners are untouched). Statuses: `pending_review | active | rejected | suspended`.
- **Admin → Providers** now has an "Awaiting review" queue (`partner_admin_review_queue`, admin-only) with Approve / Reject and a required, audited reason (`admin_review_partner`). Approval back-fills the briefs already open in the partner's categories.
- The partner shell shows a review banner (pending / rejected / suspended with the reason), mirroring the designer one.
- `admin_set_account_status` no longer promotes a pending or rejected partner when an account is reactivated.

### Private columns (PA-5)
- `designer_profiles`: the public reads shopfront columns only; `application_note`, `reviewed_*` and `review_reason` are hidden. `partner_profiles` review columns likewise.
- Owners read their own full row through `my_designer_profile()` / `my_partner_profile()` (the client's `getMyDesignerProfile` / `getMyPartnerProfile` now call these).

### Brief access ends with the decision (PA-11)
`partner_has_opportunity` / `designer_has_opportunity` return true only while the project is still open and the offer wasn't declined, or for the winner. Losing or declined providers can no longer read the brief or its files afterwards.

### Inserts can't skip the funnel (PA-17)
Direct inserts into `projects` / `design_requests` must be `DRAFT` with no selected quote and no `submitted_at`.

### Edge Functions
- **PayMongo mock mode** (PA-1) is honoured only when `SUPABASE_URL` is a local stack; on a hosted project `PAYMONGO_MOCK=true` is refused instead of letting a customer mark their own order paid.
- **chat-assistant** (PA-7): 20 messages per visitor IP per 10 minutes and 2,000 per day site-wide, counted in `edge_rate_limits` via `rate_limit_hit()`; a 6,000-character budget per request; browser calls must come from `SITE_URL` (or local dev); if the counter fails, the request is refused rather than run unmetered.
- **CORS**: the two browser-facing functions answer only the site's origin; the webhook and dispatcher send no CORS headers.
- 5xx responses no longer echo provider or database error text.

## Verified
- All 17 migrations apply cleanly on a stub Postgres 16 (Supabase roles and schemas faked). Behavioural checks on that database as `authenticated` with a JWT: email change → permission denied; name change OK; notification requeue denied, `read_at` OK; designer private column denied; project insert with status → RLS violation; new partner → `pending_review`, no opportunities; admin approval → opportunity appears, queue visible to admin only; pending partner sees 0 projects; submitted quote edit → no change; `select_quote` with wrong expected total → refused, right total → order with `agreed_total`; after selection the other partner sees 0 projects; account suspend/reactivate leaves a pending partner pending; `rate_limit_hit` → t, t, f at limit 2.
- `npm run check`: lint 0 errors (1 pre-existing warning in frozen `AuthContext.tsx`), typecheck clean, 88 unit tests pass, build OK. `deno check` passes for all four functions.
- Demo mode: new partner sees the review banner; admin sees the queue and approves; a submitted quotation shows the frozen card.
- Backend suite (`tests/`): `marketplace.test.ts` now approves its partners through `admin_review_partner`; new `tests/security-p1.test.ts` covers every item above end to end. Both need Docker + `npx supabase start` (`npm run test:backend`), which this environment doesn't have — run once locally before deploying.

## Still open (P2–P4)
Webhook fallback by reference number and amount/currency check, atomic settle (PA-9, PA-10); dispatcher row claiming (PA-14); cached PII on the device (PA-12); PKCE (PA-13); `email_exists` throttle (PA-14); seed password (PA-15); CI as a gate with audit + secret scan (PA-16); public portfolio bucket listing (PA-18); tamper-evident audit log (P3); `_headers` baseline with CSP (P4).
