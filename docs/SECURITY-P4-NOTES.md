# Security slice P4 — client, edge and pipeline (2026-10-09)

Source: the three-app security audit of 2026-10-07 (project doc `claude/security-audit-2026-10-07.md`), PrintAir findings PA-8, PA-12, PA-13, PA-14, PA-15, PA-16, PA-18 and the P3 "demo mode / stale host configs" items.

**Migration:** `supabase/migrations/20261009000004_security_p4.sql` — paste into the Supabase SQL editor (safe to re-run), or `supabase db push`.
**Site:** push to `main` (headers, PKCE, cache rules, public review columns ship with the build).
**Supabase dashboard:** Authentication → URL Configuration must still list `https://<site>/reset-password` as a redirect URL (unchanged); PKCE needs no setting.
**GitHub / Cloudflare (yours):** protect `main`, make the `check`, `backend` and `secrets` jobs required status checks, and set Workers Builds to wait for checks — until then a red CI does not stop a deploy.

## What changed

### Headers (PA-8) — `public/_headers`
On every path: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, a tight `Permissions-Policy`, HSTS (1 year, preload), COOP. **Enforced CSP** is the part that cannot break the app: `frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'` — nobody can frame "Select quotation" or "Pay now". The **full policy runs as `Content-Security-Policy-Report-Only`** (self + Supabase + Pexels images, inline boot script by hash, styles `'unsafe-inline'` for the UI kit). Watch the browser console for a week, then move that line to `Content-Security-Policy`. If the inline boot script in `index.html` changes, recompute its sha256 (the comment in `_headers` says how).

### Less on the device (PA-12) — `src/pwa/lastSeen.ts`
Saved copies live 24 hours, not 7 days. Nothing about a person is ever saved: `profiles`, `partner_profiles`, `designer_profiles`, the review queue, `notifications`, admin and audit tables, payments and checkout rows are fetched straight through and never written to Cache Storage (the save path now honours the exclusion list too, not only the read path). A password or email change (`PUT /auth/v1/user`) wipes the saved copies like a sign-out does.

### PKCE (PA-13) — `src/lib/api/client.ts`, `ResetPasswordPage`
`flowType: 'pkce'`: recovery and confirmation links carry a one-time `?code=` that supabase-js exchanges on load, instead of access tokens in the URL fragment. The reset page accepts either shape (`?code=`, `?type=recovery`, or the old `#…type=recovery`) and still waits for the `PASSWORD_RECOVERY` event before showing the form.

### Enumeration throttle (PA-14) — `email_exists()`
10 checks per address per hour and 120 per minute site-wide, counted with the P1 limiter (keys are hashed; no address is stored). Over the limit the function answers `false` — the sign-up path — so the email-first screen keeps working and a list of addresses cannot be walked through it.

### Seed script (PA-15) — `scripts/seed.mjs`
No hard-coded password or admin address: `SEED_PASSWORD` (12+ chars) and `SEED_ADMIN_EMAIL` must be in the environment. The `--yes-production` override is gone; the script runs against a local stack only.

### CI is a gate (PA-16) — `.github/workflows/ci.yml`
Runs on every push and PR; `permissions: contents: read`; actions pinned by SHA; adds `npm audit --omit=dev --audit-level=high` (currently clean) and a gitleaks secret scan as a separate `secrets` job; the backend suite job stays. Required-checks and "wait for checks" are dashboard settings — see the top of this note.

### Public portfolio and reviews (PA-18)
The `designer-portfolio` bucket lists only files of **active** designers (owner and admins still see their own); pending or rejected applicants' uploads are no longer public. Anonymous readers of `reviews` / `design_reviews` get the public columns only — no reviewer account id, no moderation reason (column-level grants; the two public readers in `src/lib/api/*reviews.ts` select those columns explicitly; signed-in readers are unchanged).

### Demo mode gate
`main.tsx` turns the pretend backend on only when `VITE_DEMO=1` **and** Vite's `MODE === 'demo'` (the only mode that defines it), so a stray env var cannot switch a production build to the fake backend.

### Stale host configs
`netlify.toml` and `vercel.json` removed; Cloudflare (`wrangler.jsonc`, `public/_headers`, `public/_redirects`) is the only host. README and handoff updated.

## Verified
- Migration applies on the stub Postgres 16 after P1–P3: `email_exists` answers true/false normally, the 11th look at one address in an hour returns false, limiter rows hold no address; as `anon`, `SELECT customer_id FROM reviews` and `SELECT *` → permission denied, the public columns read fine.
- `npm run check`: lint 0 errors (1 pre-existing warning in frozen `AuthContext.tsx`), typecheck clean, 88 unit tests, build OK; `npm audit --omit=dev --audit-level=high` exit 0. Demo click-through: home, partner directory, partner profile (reviews render from the public columns), designer directory, reset page, login — no page errors.

## Still open
- Move the report-only CSP to enforced after a week of clean reports.
- Workers Builds "wait for checks" and branch protection (dashboard).
- `src/lib`'s `email_exists`-based email-first sign-in remains by your choice; the throttle is the mitigation.
