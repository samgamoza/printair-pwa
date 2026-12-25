# End-to-end tests

Playwright clicks through the real screens in a real browser, at desktop and phone size, with demo
mode (`src/demo/`) standing in for the backend. No Supabase, Docker or secrets are needed.

```bash
npm run test:e2e                       # everything, both sizes (about 5 minutes)
npx playwright test journeys           # one file
npx playwright test --project=phone    # one size
npx playwright test -g "quotation"     # tests whose name matches
npx playwright test --ui               # watch it run, step by step
npx playwright show-trace e2e/.results/<failed test>/trace.zip
```

The first run on a new machine needs the browser: `npx playwright install chromium`.
The suite starts its own demo server on port 4190, so `npm run demo` (4180) can stay open.

## What is covered

| File | What it proves |
|---|---|
| `journeys.spec.ts` | Whole jobs across accounts: a print project posted, questioned, quoted, chosen, paid (after one failed payment), produced, delivered and reviewed; a design request through proposal, payment, two revisions, approval, review and on into a print project; a partner and a designer signing up and being approved or rejected by an admin. |
| `forms.spec.ts` | Every form on its own: what it refuses (each validation message), what it saves, and that the saved value is still there after a reload. Log in, sign up for all three roles, password reset, the project builder, design requests, quotations, proposals, profiles, settings, file uploads, admin reasons, and asking for an account to be deleted. |
| `routes.spec.ts` | Every route in `src/App.tsx` for everyone who can open it: its heading shows, loading finishes, the page cannot be dragged sideways. Also that each area is closed to visitors and to the other roles. |
| `buttons.spec.ts` | Every menu item for every role (tabs and "More" on phones, side rail on desktop), the account sheet switches, sign out, directory search and filters, the assistant, the language switch, and every link on the front page. |

Every test also fails on any crash or `console.error`, and no request leaves `localhost` (`fixtures.ts`).

## What is not covered

Demo mode is a stand-in, so these tests cannot see: row-level security and database rules
(`npm run test:backend` does), real PayMongo checkout, emails, the service worker and installing
the app, or anything that differs between demo mode and Supabase. One known difference: deleting a
draft removes it in demo mode, while the real `cancel_project` marks it cancelled.

## Adding a test

- Import `test` and `expect` from `./fixtures`, not from Playwright, to keep the crash check.
- Start as someone with `test.use({ role: 'partner' })`; change account mid-test with `switchRole`.
- Each test gets fresh sample data, so tests never depend on each other or on order.
- Find things the way a person does: by role and visible name, or by field label.
- Phones and desktop sometimes have different ways in (`startNew`, `openAccount`); test the real one.
- Before trusting a new test, break the thing it checks and watch it fail.
