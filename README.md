# Bachtal SHK – Inquiry inbox

Portfolio demo for a fictional HVAC and plumbing company (SHK: Sanitär, Heizung, Klima). Incoming inquiries land in one inbox. A person reads the reply draft and approves it. Nothing is sent automatically, and nothing is actually sent.

All data is fictional. This is not a real company, not real advice, and not a real mailbox. The phone field is typed text, not a voice agent. The email field is pasted text, not a mailbox fetch.

Live demo: https://bachtal-shk-inbox.vercel.app

![Public home page of the Bachtal SHK live demo](docs/screenshots/live-home.png)

Built with Grok Build CLI (and Grok Bot)

## What you can click

The click path is in [docs/walkthrough.md](docs/walkthrough.md) (German).

- `/` — public home page
- `/anfrage` — public inquiry form (web form, pasted email, or a simulated phone note)
- `/login` — email and password
- `/inbox` and `/inbox/[id]` — the signed-in company's inquiries only

Without a session, `/inbox` redirects to `/login`. Approving a draft writes who approved which saved text and when. "Sendung simulieren" only marks the inquiry done in the log. There is no mail library.

Demo accounts, once created in Supabase (passwords are not in this repository):

- `buero@bachtal-shk.example` — Bachtal SHK
- `buero@lindenhof-haustechnik.example` — Lindenhof Haustechnik, used only as the tenant-isolation check

## Stack

- Next.js (App Router), TypeScript, Tailwind CSS, shadcn/ui
- Supabase Auth and Postgres with row level security
- Vitest and Testing Library, plus RLS tests against Postgres
- Playwright is prepared and is not part of the normal check
- GitHub Actions runs lint, types, tests with Postgres, and a security check

## How Grok is used

Incoming text can be classified by Grok before a human reviews the draft. The call lives in `src/lib/eingang/xai.ts` and `src/lib/eingang/xai-anfrage.ts`.

- Default model: `grok-4.3`, overridable with `XAI_MODEL`
- Endpoint: `https://api.x.ai/v1/chat/completions` (constant `XAI_CHAT_URL`)
- The system prompt asks for one JSON object: a category (`notdienst`, `heizungstausch`, `wartung`, `bafa`, `reklamation`, or `keine`) plus urgency, a short summary, a reply draft, and a confidence score
- A local keyword dummy runs instead, and does not call the API, when `XAI_API_KEY` is missing, empty, or a `YOUR_…` placeholder, when `EINGANG_KI=attrappe`, or when `VITEST=true`
- `npm test` and CI stay offline and do not call the live API
- The paid path is capped per Berlin calendar day (default 200) and per hashed client IP (default 10 attempts in 600 seconds). The raw IP is not stored

If the live call fails, times out, returns invalid JSON, answers `keine`, or scores below 0.6, the app falls back to the dummy. If the dummy also finds no category, no row is created.

## Quickstart

Node.js 22 (20 works too) and npm.

```bash
npm ci
npm run dev
```

Open http://localhost:3000. With no keys in `.env.local` you can still view the public pages. Sign-in then says the login is not connected yet. Nothing is sent.

Copy `.env.example` to `.env.local` only on the machine that needs real values. `.env.example` has placeholders. `XAI_API_KEY` is empty there on purpose. Do not commit `.env.local`.

The public form at http://localhost:3000/anfrage still accepts an inquiry without `INGEST_API_SECRET`. The server keeps that secret out of the browser. With a service-role key it writes through Supabase. Otherwise it writes to the local database when `DATABASE_URL` is a Unix socket or `localhost`, for example `postgresql:///bachtal_test`. If neither is set, the page says so and creates nothing.

## Tests and the local `bachtal_test` database

RLS tests need a Postgres database named `bachtal_test`. With no `DATABASE_URL`, they connect through the Unix socket and no password (`PGHOST`, default `/var/run/postgresql`):

```bash
psql -d bachtal_test
npm test
```

`npm test` applies the migrations itself, then checks tenant isolation. In GitHub Actions the job must set `DATABASE_URL`. If that variable is missing in CI, the database tests fail. They are not skipped.

`.env.example` sets `DATABASE_URL=postgresql:///bachtal_test`. That is only the local test database name, not a secret.

```bash
npm run lint
npm run typecheck
npm test
npm run build
node scripts/secret-scan.mjs
npm audit --audit-level=high
```

`npm run typecheck` generates Next.js route types (`next typegen`) and then runs `tsc --noEmit`.

End-to-end tests are optional and are not part of the required check:

```bash
npx playwright install chromium
npm run test:e2e
```

A manual live classification, also outside `npm test`, is `node scripts/teste-einordnung-xai.mjs`. It reads `XAI_API_KEY` from the environment or from `.env.local`, does not print the key, and writes model, labels, latency, tokens, and cost to `docs/reviews/einordnung-xai-lauf.md`.

## Keys

Real credentials stay in `.env.local` or in the host's environment. The repository has only `.env.example`.

The browser may see `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`. `SUPABASE_SERVICE_ROLE_KEY`, `INGEST_API_SECRET`, and `XAI_API_KEY` stay on the server. `POST /api/ingest` expects `Authorization: Bearer` and rejects a missing, wrong, or `YOUR_…` secret with 401.

`n8n/eingang-einordnung.json` is a local import sketch. It posts to `http://localhost:3000/api/ingest` and keeps the placeholder `YOUR_INGEST_API_SECRET`. It is not imported into n8n cloud. If n8n is not running, `/anfrage` is the way in.

Migrations for a hosted Supabase project are a separate step: run `supabase/migrations/` in order in the SQL editor, create the two demo users with `node scripts/seed-auth-users.mjs` (it stops when values are missing or still placeholders), then run `supabase/seed.sql`. Do not run `supabase/tests/` against a hosted project, and do not put keys into files that belong in the repository.

## More notes

- [Walkthrough](docs/walkthrough.md)
- [Decisions](docs/entscheidungen.md) (German)
- [Acceptance notes](docs/akzeptanzkriterien.md) (German)
- Review prompts: `docs/review-prompts/`
- Review logs: `docs/reviews/`
