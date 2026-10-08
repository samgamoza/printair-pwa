# For agents working in this repo

Start with **[docs/AGENT-HANDOFF.md](docs/AGENT-HANDOFF.md)** — what this is, the rules, the map, how to verify, what is open. Then `README.md` and `docs/DESIGN-SYSTEM.md`.

The rules that matter most:

- This is the PrintAir PWA front end **plus the backend** (`supabase/`, `tests/`, `scripts/seed.mjs`). Since 2026-10-08 this repo is the source of truth for the one live Supabase project: backend changes are made and deployed from here only. Read `supabase/README.md`. Never touch `D:\All Apps\Printair`.
- `src/lib/**` and `src/contexts/**` are carried over from the website and are **frozen** except for security fixes that the database rules require (see `docs/SECURITY-P1-NOTES.md`, `docs/SECURITY-P2-NOTES.md`); only screens and presentation are ours. Every original feature must survive (`docs/FEATURE-INVENTORY.md`).
- Use the kit in `src/components/ui`; no browser `confirm` / `prompt` / `alert`; phone-first.
- The logo is the owner's artwork, used as-is.
- Never cache Supabase or PayMongo responses; keep `lucide-react` pre-bundled.
- `npm run check` must pass, and `npm run demo` must still click through, before every commit. Never commit `.env*` except `.env.example`.
