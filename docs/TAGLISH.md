# Taglish — how PrintAir speaks it

Added 2026-10-02. The app has two languages, **EN** and **Taglish**, switched by the
`LanguageToggle` (welcome-page header, public pages, the app's top bar and side rail, sign-up)
and by the Taglish switch in the account menu. Device-only, like dark mode. English stays the
default. `<html lang>` follows (`en` / `fil`).

## Scope

- **Both languages:** every screen for visitors, customers, printing partners and designers;
  dialogs, toasts, empty and error states, aria-labels and placeholders; status badges; the
  FAQ; the footer.
- **English only:** the admin console (`src/pages/admin/**`), the body of Privacy and Terms
  (legal documents — a Taglish note says so), emails (sent by the backend), assistant replies
  that come from the `chat-assistant` edge function.
- **Never reworded:** peso amounts, numbers, dates, the brand names PrintAir, GCash, Maya,
  PayMongo, Visa, Mastercard, and anything the backend stores or compares — status values,
  category ids, option `value`s, roles, routes. Only their *labels* change.

## How to write it in code

```tsx
import { useSay } from '@/delight/prefs';
const say = useSay();
<Button>{say('Start a project', 'Mag-start ng project')}</Button>
```

- The English argument is the exact original text; tests and the demo rely on it.
- Module-level data (arrays of steps, categories, FAQ): add a sibling field (`title` +
  `titleTl`) and pick at render: `say(s.title, s.titleTl)`.
- Helper functions that return copy (e.g. a "next action" line) take `say` as a parameter.
- Errors from `src/lib`, the database or Supabase Auth: `const sayMsg = useSayMsg();` from
  `@/i18n/messages`, then `sayMsg(error)`. Add new sentences to that dictionary.
- Plurals: build both forms, e.g. `say(`${n} quotes`, `${n} quotes`)` — Taglish keeps the
  English noun, so most plurals read naturally.

## Voice

Everyday Metro Manila Taglish, the way GCash, Grab or Shopee PH write: English for the nouns
people already use (project, quote, order, file, design, upload, delivery, pickup, payment,
down payment, platform fee, partner, designer, dashboard, profile, settings), Tagalog for the
verbs, connectors and feelings. Short. Friendly but not cute on money or errors. Address the
person as **"mo / ka"** (no "po" in the UI). Avoid deep or formal Tagalog
(no "pagsusuri", "kasalukuyan", "pakisuyong"); if a native speaker would say it in English,
keep it in English.

## Glossary

| English | Taglish |
|---|---|
| Sign in / Log in | Mag-log in |
| Sign up / Create account | Mag-sign up / Gumawa ng account |
| Log out | Mag-log out |
| Start a project | Mag-start ng project |
| Continue / Next / Back | Tuloy / Susunod / Bumalik |
| Save / Save changes | I-save / I-save ang changes |
| Cancel (dialog) | Huwag na |
| Cancel project / request (action) | I-cancel ang project / request |
| Delete | Burahin |
| Submit / Send | I-submit / Ipadala |
| Upload / Download | I-upload / I-download |
| Edit | I-edit |
| Search | Hanapin |
| Loading… | Sandali lang… |
| Try again | Subukan ulit |
| Something went wrong | May nagkaproblema |
| Required / Optional | Kailangan / Opsyonal |
| Not sure | Hindi sigurado |
| Choose / Select | Piliin |
| Compare quotes | Ikumpara ang quotes |
| Quote / Quotation | Quote / Quotation |
| Printing partner | Printing partner |
| Turnaround | Turnaround (tagal ng paggawa) on first mention, then turnaround |
| Down payment / Platform fee | Down payment / Platform fee |
| Pay now | Magbayad na |
| Track your order | I-track ang order mo |
| Leave a review | Mag-iwan ng review |
| Profile / Settings | Profile / Settings |
| Notifications | Notifications |
| Install the app | I-install ang app |
| You're offline | Offline ka |

### Statuses (labels only — the stored values stay)

| Value | EN label | Taglish label |
|---|---|---|
| DRAFT | Draft | Draft |
| OPEN_FOR_QUOTES | Open for quotes | Bukas sa quotes |
| PROVIDER_SELECTED | Partner selected | May napiling partner |
| IN_PROGRESS / IN_PRODUCTION | In progress / In production | Ginagawa na |
| AWAITING_PAYMENT | Awaiting payment | Hinihintay ang bayad |
| CONFIRMED | Confirmed | Kumpirmado |
| READY | Ready | Ready na |
| DELIVERED | Delivered | Na-deliver na |
| CANCELLED | Cancelled | Kinansela |
| SUBMITTED (quote) | Awaiting decision | Hinihintay ang desisyon |
| SELECTED / NOT_SELECTED | Selected / Not selected | Napili / Hindi napili |
| WITHDRAWN | Withdrawn | Binawi |
| pending_review | Under review | Nire-review pa |
| rejected | Not approved | Hindi naaprubahan |
| suspended | Suspended | Naka-suspend |

## Checking it

Switch to Taglish in `npm run demo` and click through each role. Anything still in English
outside the "English only" list above is a missed string — wrap it with `say()`.
