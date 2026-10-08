# Security slice P3 — tamper-evident audit (2026-10-09)

Source: the three-app security audit of 2026-10-07 (project doc `claude/security-audit-2026-10-07.md`), PrintAir P3: "Audit log and payment ledger are mutable by service_role; no tamper evidence."

**Migration:** `supabase/migrations/20261009000003_security_p3.sql` — paste into the Supabase SQL editor (safe to re-run), or `supabase db push`. Needs P2 first (it audits `payment_webhook_events`). No Edge Function or client change.

## What changed

### One hash-chained audit log: `audit_events`
Every action that matters is written as a row whose `hash` covers the previous row's `hash` and its own contents (inserts are serialised with an advisory lock). Written by triggers **inside the same transaction** as the action, so an action without its audit row cannot commit:
- every admin action (mirrored from `admin_audit_log`: reviews, suspensions, role changes with their reason);
- order and design-order status changes (`orders.status`, `design_orders.status`);
- payment status changes on both payments tables;
- partner / designer review status changes;
- role or account-status changes on `profiles`;
- every provider payment event the webhook settled or refused (`payment.webhook`, with the result).
Admins read it (RLS `is_admin()`); nobody else can read it; only triggers write it (`audit_event()` is service-role/definer only).

### Append-only, frozen money
`refuse_change` triggers on `audit_events`, `admin_audit_log`, `order_status_events`, `design_order_status_events`, `audit_chain_checks`; `payment_webhook_events` rows take their `result` once and can never be rewritten or removed. `booking_payments` / `design_payments` are never deleted, cannot move to another order, and once **paid** their amount, currency, `paid_at` and provider payment id are frozen — the only move left is `paid → refunded`, which is itself audited.

### Daily verification outside the app
`audit_chain_verify()` walks the chain and names the first broken row. `run_audit_chain_check()` runs it, **compares today's chain against the head recorded by the previous check** (so a tail that was rewritten and re-hashed consistently is still caught), stores the result in `audit_chain_checks` (admins can read it) and raises a Postgres WARNING on failure. pg_cron job `audit-chain-check` runs it daily at 02:15 Manila. Ops can run `select * from audit_chain_verify();` any time.

## Verified
- On the stub Postgres 16 (Supabase roles faked), after P1–P2: a partner approval writes `partner_profiles.status` + `partner_review:active` rows; a settled payment writes `booking_payments.status`, `orders.status` and `payment.webhook`; a refused/duplicate event writes `payment.webhook` with its result; `audit_chain_verify()` → ok. UPDATE/DELETE on `audit_events`, `admin_audit_log`, `order_status_events`, `payment_webhook_events` → refused; delete of a payment → refused; amount change on a paid payment → "frozen"; `paid → pending` → refused; `paid → refunded` → allowed and audited. A superuser edit with the trigger disabled → `row contents do not match its hash`; a consistently re-hashed tail → "the chain was rewritten since the previous check". Customer sees 0 audit rows and 0 checks; admin sees them all; `audit_event()` denied to users.
- `npm run check` green (88 unit tests, build OK); no client change. `tests/security-p3.test.ts` for the local stack (`npm run test:backend`, Docker).

## Still open (P4)
`_headers` baseline with CSP, cache wipe on sign-out/suspension, PKCE, `email_exists` throttle, seed password from env, CI as a gate with audit + secret scan, portfolio bucket listing, stale host configs.
