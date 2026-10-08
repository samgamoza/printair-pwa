# Security slice P2 — money and notifications (2026-10-09)

Source: the three-app security audit of 2026-10-07 (project doc `claude/security-audit-2026-10-07.md`), PrintAir findings PA-9, PA-10 and the dispatcher items (row claiming, constant-time secret, generic errors).

**Migration:** `supabase/migrations/20261009000002_security_p2.sql` — paste into the Supabase SQL editor (safe to re-run), or `supabase db push`. Run it **before** redeploying the functions below (they call the new RPCs).
**Edge Functions:** redeploy `paymongo-webhook`, `create-booking-checkout`, `send-notifications`.
**Site:** no client change.

## What changed

### One transaction per payment (PA-10)
`settle_checkout_payment(checkout_id, reference, outcome, provider_payment_id, event_id, amount_centavos, currency, kind)` — service-role only — does what the webhook used to do in three separate writes, inside one transaction: payment row → `paid`, order → `CONFIRMED` (only from `AWAITING_PAYMENT`), status event inserted. A retry can no longer find the payment marked paid with the order still waiting. The order-status trigger still enqueues the `PAYMENT_CONFIRMED` notification.
- **Amount and currency are checked** against the payment row (to the centavo); a mismatch is refused, logged and kept in `payment_webhook_events` for a human.
- **Replay protection:** every PayMongo event id is remembered in `payment_webhook_events`; the same event delivered twice is a no-op, and a second event for an already-paid order returns `already`.
- The webhook reads the amount, currency and `reference_number` from the PayMongo event and passes them in; the mock (local-only) path passes the kind and no amount.

### Payments on an older checkout session are kept (PA-9)
`create-booking-checkout` records every session it opens in `checkout_sessions` (id, kind, order, amount). The webhook resolves a checkout id through that table, then the payments tables, then the reference number (= the order id), so a payment completed on an older tab's session confirms the order instead of being acknowledged and dropped. `provider_checkout_id` is unique per payments table.

### Dispatcher claims its rows
`claim_notifications(limit, max_attempts)` moves rows `PENDING → SENDING` with `FOR UPDATE SKIP LOCKED` and counts the attempt, so two overlapping runs of `send-notifications` never send the same email twice. A claim that never reports back is released after 10 minutes. `send-notifications` uses it instead of a plain SELECT and no longer double-counts attempts; a failed claim returns a generic error. (The constant-time secret, auth-sourced recipient address and path validation were done in P1.)

## Verified
- All 18 migrations apply on a stub Postgres 16 (Supabase roles faked). On that database as `service_role`: wrong amount → `amount mismatch`, order stays `AWAITING_PAYMENT`; wrong currency → refused; payment on the **old** session → payment `paid` via that session, order `CONFIRMED`, exactly one `CONFIRMED` status event, one `PAYMENT_CONFIRMED` notification; replay of the same event id → `duplicate`; second event for the paid order → `already`, still one status event; unknown checkout → `unknown checkout`, logged; `authenticated` cannot call `settle_checkout_payment`, read `payment_webhook_events`/`checkout_sessions`, or call `claim_notifications`. Two overlapping `claim_notifications` runs: 4 and 0; stale `SENDING` rows are reclaimed with attempts 2.
- `deno check` passes for all four functions. `npm run check`: lint 0 errors (1 pre-existing warning in frozen `AuthContext.tsx`), typecheck clean, 88 unit tests, build OK. Demo mode boots with no page errors (no client change).
- `tests/security-p2.test.ts` covers the above end to end against the local stack (`npm run test:backend`, needs Docker — run once locally before deploying).

## Still open (P3–P4)
Tamper-evident audit log (P3); `_headers` baseline with CSP, cache wipe on sign-out/suspension, PKCE, `email_exists` throttle, seed password from env, CI as a gate with audit + secret scan, portfolio bucket listing (P4).
