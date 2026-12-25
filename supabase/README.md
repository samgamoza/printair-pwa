# PrintAir backend

Everything PrintAir runs on the server: the database schema, the security rules (row-level security), the database functions that hold the business logic, and four edge functions.

```
config.toml          local stack settings for the Supabase CLI
migrations/          21 SQL migrations, applied in order — schema, functions, RLS, payments, notifications, designer marketplace, security P1–P4, account deletion requests
functions/
  create-booking-checkout   starts the PayMongo checkout for a platform fee (mock mode when PAYMONGO_MOCK=true)
  paymongo-webhook          settles a payment when PayMongo confirms it
  send-notifications        sends the queued emails (Resend)
  chat-assistant            the PrintAir Assistant (Groq), with a scripted fallback
  _shared/                  cors, paymongo, resend, groq, email templates
../tests/            the suites that prove the rules hold (npm run test:backend)
../scripts/seed.mjs  realistic Philippine sample data for a local stack (npm run seed)
../docs/backend/     the website repo's engineering notes
```

## This folder is the source of truth (since 2026-10-08)

It started as a copy of the website repo's backend (`printair_claude` @ `acd1751`, 2026-09-20). On 2026-10-08 the owner chose this repo as the one that deploys the backend: the security P1 migration and Edge Function changes were made here first, and the website mirror is retired. Deploy `supabase db push` / `supabase functions deploy` from **here only**; never from the website repo again, or the live database ends up out of step.

Secrets are not in this folder and must never be: `functions/.env`, `supabase/.temp` and `.notify-secret.tmp` are git-ignored. The live function secrets (`PAYMONGO_SECRET_KEY`, `PAYMONGO_WEBHOOK_SECRET`, `PAYMONGO_MOCK`, `RESEND_API_KEY`, `NOTIFY_FROM`, `NOTIFY_DISPATCH_SECRET`, `GROQ_API_KEY`, `SITE_URL`) live in the Supabase dashboard.

## Run it locally

Needs Docker Desktop.

```bash
npx supabase start          # builds a local stack from migrations/
npx supabase status         # copy API URL, anon key and service_role key into .env
npm run seed                # optional: sample accounts and data
npm run dev                 # the app against your local stack
npm run test:backend        # the security and payment suites (local stack only — they refuse anything else)
```
