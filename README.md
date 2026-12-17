# LOOP — AI Customer-Feedback Intelligence Platform

> **Close the loop on customer feedback.**

LOOP is a multi-tenant SaaS web application. Companies collect customer feedback from support tickets, app-store reviews, NPS surveys, sales-call notes and community posts. LOOP classifies it, groups it into themes, spots trends, answers questions using *only* the real feedback, and writes Voice-of-Customer reports with a PDF export.

![Dashboard](docs/screenshots/dashboard.png)

## Contents

[Status and what is verified](#status-and-what-is-verified) · [Features](#features) · [Screenshots](#screenshots) · [Tech stack](#technology-stack) · [Architecture](#architecture) · [Quick start](#quick-start) · [Troubleshooting](#troubleshooting) · [Environment](#environment-variables) · [Database](#database) · [Commands](#commands) · [Testing](#testing) · [API](#api-reference) · [Roles](#authentication-and-roles) · [AI](#ai-implementation) · [Security](#security) · [Demo credentials](#demo-credentials) · [Deployment](#deployment) · [Limitations](#known-limitations)

## Status and what is verified

All four phases are built. This table is deliberately specific about evidence, because "works" can mean very different things.

| Area | Evidence | Not verified |
|---|---|---|
| Type safety, lint, production build | `tsc --noEmit`, `next lint` and `next build` all pass | |
| Logic, security, data isolation | **460 automated tests** (164 unit, 224 integration, 34 security, 34 page-render, 4 performance) run against real PostgreSQL 16 + pgvector | Run through Prisma's WASM engine in the authoring sandbox. Please run `npm test` once on a normal machine |
| The running product | **35 browser scenarios** on the mock provider (login, charts, search, import, classification, Ask LOOP, reports, PDF download, print view, roles, tenant isolation, logout, login lockout, API 429, CSP enforcement, mobile and tablet layouts; passing on repeated runs), **36** with `AI_PROVIDER=gemini` against the fake Gemini server (adds the data-use notice and the regenerate-embeddings flow), and **6** free-tier-limit scenarios (what the user sees when the provider's quota is used up), all in real Chromium. See `e2e/` | Only Chromium, only Linux. An intermittent failure seen along the way turned out to be a real UX bug (fixed), not test flakiness |
| Visual quality | Screenshots and the PDF were reviewed by eye and several defects fixed | Safari, Firefox, real phones |
| Security | Tests assert 401/403/404 behaviour, cross-workspace isolation (in the API, the database and raw SQL), secret hygiene and security headers. Each guard was also **broken on purpose to prove its test fails** | No external penetration test |
| AI features | Run end to end on an **offline mock provider**. The OpenAI-compatible client (used for **OpenAI and Gemini**) is also run end to end over real HTTP against a fake server that enforces the documented API rules (see `scripts/fake-openai.ts`). `npm run ai:check` verifies a real key in about a minute | **No live OpenAI, Gemini or Anthropic call has ever been made from here.** The fake is my reading of the docs, not the real service Prompts, default models and similarity thresholds are untuned |
| Database migration | Applied to PostgreSQL 16 + pgvector 0.6 and exercised by every test | Hand-written (Prisma's schema engine was unavailable). Run the drift check in [Database](#database) once |
| Deployment (Vercel, Neon) | Documented in [DEPLOYMENT.md](DEPLOYMENT.md) | **Never deployed.** The demo video has not been recorded |

Bugs that real-browser testing found and that are now fixed (each has a regression test): logout did not stick because Auth.js re-issued the session cookie on link prefetches; a hash collision made the offline mock answer an unrelated question; a dashboard control overflowed at tablet width; the "Classified N" confirmation vanished the moment the queue emptied; **password forms submitted before the page's JavaScript loaded put the email and password in the URL** (found by a flaky browser test; now fixed and guarded by a static test and a browser scenario); a random database id could make an invented number look legitimate in a report; concurrent classification crashed on a duplicate-theme race.

## Features

- **Feedback ingestion**: manual form, CSV import (validation, row-numbered error report, duplicate detection) and *clearly labelled simulated* channels. There are **no live integrations** with Zendesk, app stores or CRMs.
- **Inbox**: server-side pagination, full-text search (stemming, `"phrases"`, `-exclude`), filters by channel, sentiment, status, theme and date, bulk actions, detail view, status flow NEW → REVIEWED → ACTIONED.
- **AI classification**: sentiment, score, feature area, themes and an explanation as validated JSON, with retries, a manual-review state and manual reclassification.
- **Themes and trends**: similar feedback is grouped into named themes; per-theme counts, sentiment split, volume over time, spike detection against the previous period.
- **Analytics dashboard**: totals, positive/negative share, 7-day count, volume, sentiment, top themes, channels and trending issues, all computed from PostgreSQL, with period and channel filters and previous-period comparison.
- **Ask LOOP**: retrieval-augmented answers that cite real feedback records and refuse when the evidence is thin.
- **Voice-of-Customer reports**: figures and quotations are calculated or copied by code; the AI writes only the prose, which is verified against the figures. Saved history, on-screen view, print view and **PDF export**.
- **Workspaces, roles, security**: strict per-workspace isolation; ADMIN, ANALYST and VIEWER roles enforced on the server.
- **Insights and "What to fix first"**: spikes, new and easing themes, sentiment shifts, hotspots, at-risk customers and a ranked priority list, all computed from your data with fixed, documented rules (no AI, nothing invented).
- **Customers**: feedback grouped by customer with a transparent health rule (at risk, watch, happy) and a link into the filtered inbox.
- **Similar feedback** on every item (from stored embeddings, no AI call) with a count of near-duplicates.
- **Draft a reply** to the customer: an AI draft you review and send yourself. A safety check rejects any draft that promises a fix, date, refund or link, falling back to a standard reply. Never sent by LOOP.
- **CSV export** of any inbox view (up to 5,000 rows), safe against spreadsheet formula injection.
- **Responsive UI** for desktop, tablet and mobile, with loading, empty, error and success states.

## Screenshots

| | |
|---|---|
| ![Inbox search](docs/screenshots/inbox-search.png) **Inbox**: full-text search and filters | ![CSV import](docs/screenshots/csv-import.png) **CSV import**: per-row problems, nothing silently dropped |
| ![Themes](docs/screenshots/themes.png) **Themes** with spike detection | ![Theme detail](docs/screenshots/theme-detail.png) **Theme detail**: volume over time |
| ![Ask LOOP](docs/screenshots/ask-loop.png) **Ask LOOP**: cited, checkable answers | ![Report](docs/screenshots/report.png) **Voice-of-Customer report** |
| ![PDF page 1](docs/screenshots/report-pdf-1.png) **PDF export**, page 1 | ![PDF page 2](docs/screenshots/report-pdf-2.png) **PDF export**, page 2 |
| ![Insights](docs/screenshots/insights.png) **Insights** and what to fix first | ![Customers](docs/screenshots/customers.png) **Customers** with health |
| ![Detail](docs/screenshots/detail-reply.png) **Similar feedback** and a draft reply | ![Mobile](docs/screenshots/mobile-inbox.png) **Mobile** |
| ![Tablet](docs/screenshots/tablet-dashboard.png) **Tablet** | |

More: [login lockout](docs/screenshots/login-locked.png), [landing](docs/screenshots/landing.png), [reports list](docs/screenshots/reports-list.png), [settings](docs/screenshots/settings.png), [mobile menu](docs/screenshots/mobile-menu.png). The seed data is demo content, and the AI notice on screen says when the offline mock is active.

## Technology stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 14 (App Router), React 18, TypeScript, Tailwind CSS, Recharts, lucide-react |
| Backend | Next.js Route Handlers (REST), Zod validation, services layer |
| Database | PostgreSQL (Neon or Supabase) + **pgvector**, Prisma 5 |
| Auth | Auth.js v5 (beta, pinned), JWT sessions, bcrypt (cost 12) |
| AI | Provider interface with OpenAI, Anthropic and an offline mock; embeddings; retrieval-augmented generation |
| Files | Papaparse (CSV in), pdf-lib (PDF out), date-fns |
| Quality | Vitest, ESLint, Prettier, Playwright (browser smoke test) |

## Architecture

```
Browser ── Next.js App Router (React Server + Client Components, Recharts)
   │
   ├─ middleware.ts          redirects signed-out users. READ-ONLY: never sets a cookie
   ├─ app/api/**/route.ts    withAuth(permission) → Zod → service → JSON envelope
   ├─ services/              business logic. Every function takes the caller's AuthContext
   ├─ lib/permissions.ts     the one role → permission matrix
   ├─ lib/ai/                provider interface · prompts · Zod output schemas · mock / OpenAI / Anthropic
   ├─ lib/reports/           narrative verification · PDF renderer
   ├─ lib/vector.ts          the ONLY file that touches the pgvector column (raw SQL, always workspace-scoped)
   └─ Prisma ── PostgreSQL + pgvector
```

Standard response envelope: `{ "data": … }` or `{ "error": { "code", "message", "details?" } }`.

```
src/
  app/(marketing)  app/(auth)  app/(dashboard)/{dashboard,inbox,themes,ask-loop,reports,settings}
  app/api/{auth,workspaces,feedback,analytics,ai,reports,cron}
  components/{ui,layout,analytics,inbox,ai,reports,settings,auth}
  lib/{ai,reports,validations,...}    services/    middleware.ts
prisma/   schema.prisma · migrations/ · seed.ts · seed-demo.ts · seed-data.ts
tests/    unit · integration · security · ui · perf · helpers
e2e/      smoke.mjs          docs/  screenshots · demo
```

## Quick start

Needs Node 20+ and a PostgreSQL 15+ database **with the `vector` extension**. Docker is optional. Neon works without it.

```bash
npm install
cp .env.example .env              # Windows PowerShell: copy .env.example .env
```

Edit `.env`: set `DATABASE_URL` and `AUTH_SECRET` (generate with `openssl rand -base64 32`; on PowerShell: `[Convert]::ToBase64String((1..32 | % { Get-Random -Max 256 }))`). Leave `AI_PROVIDER="mock"` to run with no AI keys.

**Database, choose one:**
- **Docker:** `docker compose up -d`, then use the `DATABASE_URL` from `.env.example`'s comment (`postgresql://loop:loop_dev_pw@localhost:5432/loop_dev`).
- **Neon (no Docker, free):** create a project, copy the **direct (non-pooled)** connection string into `DATABASE_URL`. If `db:deploy` complains about the extension, run `CREATE EXTENSION vector;` once in Neon's SQL editor.

```bash
npm run db:deploy                 # apply migrations (tables, pgvector, search and vector indexes)
npm run db:seed                   # demo workspace: 3 users, 144 feedback items, 15 themes, embeddings
npm run dev                       # http://localhost:3000
```

## Troubleshooting

| Symptom | Fix |
|---|---|
| `docker compose up` says it cannot reach the Docker API | Docker Desktop is not running. Start it and wait for "Engine running" |
| Docker Hub pull times out (`context deadline exceeded`) | Your network blocks Docker Hub (VPN, office or campus network). Retry on another network, or skip Docker and use Neon |
| `npm install` fails in `prisma generate` / cannot download engines | Prisma downloads its engine from `binaries.prisma.sh` during install. Allow that host, set `HTTPS_PROXY`, or try another network |
| `extension "vector" is not available` | The database lacks pgvector. Use the Docker image in `docker-compose.yml`, Neon or Supabase, or run `CREATE EXTENSION vector;` |
| `P1001 Can't reach database` | Check `DATABASE_URL`, that the database is running, and `?sslmode=require` for hosted databases |
| Port 3000 or 5432 already in use | Stop the other process, or change the port (`npm run dev -- -p 3001`; remember `AUTH_URL`) |
| Login bounces back or errors | `AUTH_SECRET` is empty, or `.env` was not saved. Restart `npm run dev` after editing it |
| "Ask LOOP" says feedback is not indexed | The embeddings come from a different model than the active provider. Settings → **Generate missing embeddings** |
| Tests refuse to run | They only run against a database whose name contains `_test` (they wipe it). See [Testing](#testing) |
| PowerShell: `cp` or `VAR=value command` does not work | Use `copy` and `$env:VAR="value"; command` |

## Environment variables

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | yes | PostgreSQL connection string (direct, non-pooled recommended) |
| `AUTH_SECRET` | yes | Signs session cookies. 32+ random bytes |
| `AUTH_URL` | prod | Public URL, e.g. `https://loop.example.com` (not needed on Vercel) |
| `AI_PROVIDER` | no | `mock` (default), `gemini`, `openai` or `anthropic`. A live provider is used only if named **and** its key is set |
| `GEMINI_API_KEY` | if `gemini` | Free key from [Google AI Studio](https://aistudio.google.com/apikey) |
| `GEMINI_MODEL`, `GEMINI_EMBEDDING_MODEL` | no | Defaults `gemini-3.5-flash-lite` and `gemini-embedding-001`. **Keep a Flash-Lite chat model on the free tier** |
| `GEMINI_CHAT_RPM`, `GEMINI_EMBED_RPM` | no | Requests per minute LOOP sends (defaults 8 and 30; 0 = unlimited for a paid key) |
| `GEMINI_TIER`, `GEMINI_REASONING_EFFORT` | no | `free` (default) shows the data-use warning; `paid` hides it. Reasoning effort is optional |
| `OPENAI_API_KEY`, `OPENAI_MODEL`, `OPENAI_BASE_URL` | if `openai` | Default model `gpt-4o-mini`. The base URL (https or localhost only) allows a compatible gateway |
| `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL` | if `anthropic` | Default `claude-haiku-5-5` |
| `EMBEDDING_MODEL` | no | Default `text-embedding-3-small`. **Must output 1536 dimensions** |
| `EMBEDDING_PROVIDER` | if `anthropic` | `openai` or `mock`. Anthropic has no embeddings API |
| `THEME_SIM_THRESHOLD` | no | 0.1–0.99. How similar new feedback must be to join a theme |
| `CRON_SECRET` | for the worker | 16+ chars. Without it `/api/cron/classify` answers 503 |

`.env` is git-ignored; `.env.example` contains no secrets.

## Database

Models: `Workspace`, `User`, `Feedback`, `Theme`, `FeedbackTheme`, `Embedding`, `Report`, plus `RateLimit` (counters keyed by hashed identifiers; not tenant data). See `prisma/schema.prisma`.

- Every tenant-owned table carries `workspaceId`. `FeedbackTheme` and `Embedding` use **composite foreign keys** such as `(feedbackId, workspaceId)`, so PostgreSQL itself rejects a link across two workspaces.
- Unique: user email, workspace slug, `(workspaceId, name)` for themes, `(workspaceId, contentHash)` for duplicate detection.
- Indexes for the common filters, a GIN full-text index on feedback content, and an HNSW index on the vector column (see [limitations](#known-limitations)).
- **Migrations were written by hand** (Prisma's schema engine could not be downloaded where this was authored). Verify there is no drift:

```bash
npx prisma migrate diff --from-migrations prisma/migrations \
  --to-schema-datamodel prisma/schema.prisma \
  --shadow-database-url "$SHADOW_DATABASE_URL" --exit-code     # 0 = in sync
```

The seed is deterministic (seeded random generator): 12 hand-written plus 132 generated items over 90 days. The hand-written and generated labels (sentiment, themes) are **seed data, not AI output**. It reuses about 55 distinct comments across different customers and dates, and includes a billing spike, rising export and performance complaints and falling notification noise so the charts have stories to tell. Re-running it resets only the demo workspace.

## Commands

| Command | Purpose |
|---|---|
| `npm run dev` / `build` / `start` | Develop, build, serve |
| `npm run typecheck` · `lint` · `format` | Quality gates |
| `npm test` | All automated tests (needs a `*_test` database, see below) |
| `npm run e2e:limits` | Browser test of the free-tier rate-limit experience (needs the fake provider, see the file header) |
| `npm run ai:check` | Live check of every AI feature against the provider in `.env` (about a minute; free on Gemini's free tier) |
| `npm run e2e` | Browser smoke test against a running, seeded instance |
| `npm run db:deploy` · `db:migrate` · `db:seed` · `db:reset` | Migrations and seed |

## Testing

```bash
# a separate database whose name contains "_test" (tests refuse any other, and wipe it)
createdb loop_test        # or in Docker:  docker compose exec db psql -U loop -d postgres -c "CREATE DATABASE loop_test;"
DATABASE_URL="postgresql://loop:loop_dev_pw@localhost:5432/loop_test?schema=public" npx prisma migrate deploy
TEST_DATABASE_URL="postgresql://loop:loop_dev_pw@localhost:5432/loop_test?schema=public" npm test
```

PowerShell: `$env:DATABASE_URL="..."; npx prisma migrate deploy; $env:TEST_DATABASE_URL=$env:DATABASE_URL; npm test`.

| Suite | Covers |
|---|---|
| `tests/unit` | Validation, permission matrix, CSV parsing, period and trend maths, AI layer (retry, schemas, providers with faked HTTP, config), report verification and PDF rendering |
| `tests/integration` | Auth flow with real cookies, RBAC, CSV import, search and filters, bulk actions, analytics against hand-calculated fixtures, classification failure handling, theme assignment, vector search, Ask LOOP grounding, reports, seed |
| `tests/security` | Role and workspace isolation through the API, secret hygiene, client/server boundary, every API route authenticated, static tenant-scoping check, security headers |
| `tests/ui` | Server-rendered pages with real data and role differences |
| `tests/integration/ai-over-http.test.ts` | The AI layer over real HTTP against `scripts/fake-openai.ts` (OpenAI and Gemini flavours): full pipeline, rate limits, errors, throttling |
| `tests/perf` | 5,000 rows in one workspace: inbox, search, dashboard queries and a full report. All run in well under a second |

**Browser smoke test** (`e2e/smoke.mjs`): `npm run db:seed && npm run build && npm start`, then in another terminal `npx playwright-core install chromium` (once) and `BASE_URL=http://localhost:3000 npm run e2e`. It creates data (feedback, a report, a team member), so use it on the demo database only.

**Browser tests with a live provider.** The same suite runs against any configured provider: `PROVIDER=gemini BASE_URL=... npm run e2e` (it then also checks the free-tier data notice and regenerates the seed's embeddings through Settings). To test the free-tier limit experience without a real key, run `npx tsx scripts/fake-openai.ts gemini 4021` and start the app with `GEMINI_BASE_URL=http://127.0.0.1:4021/v1beta/openai`, a `GEMINI_API_KEY` starting with `AIza`, and `GEMINI_MODEL=gemini-3.6-flash` (the fake rate-limits non-Lite models like Google's free tier), then `npm run e2e:limits`.

## API reference

All endpoints return the standard envelope. Writes need a role with the permission; wrong role → **403**; signed out → **401**; too many requests → **429** with `Retry-After`; a record in another workspace → **404** (indistinguishable from "does not exist", so IDs cannot be probed). Validation errors → **400** with field details.

| Endpoint | Permission |
|---|---|
| `POST /api/ai/ask` | ai:ask |
| `POST /api/ai/classify` | feedback:classify |
| `POST /api/ai/cluster` | ai:run |
| `POST /api/ai/embeddings` | ai:run |
| `GET /api/ai/status` | workspace:read |
| `GET /api/ai/themes` | themes:read |
| `GET /api/ai/themes/[id]` | themes:read |
| `GET /api/analytics/overview` | analytics:read |
| `GET /api/analytics/sentiment` | analytics:read |
| `GET /api/analytics/themes` | analytics:read |
| `GET /api/analytics/trends` | analytics:read |
| `GET /api/analytics/volume` | analytics:read |
| `GET, POST /api/auth/*` | Auth.js (includes `GET /api/auth/session`) |
| `POST /api/auth/register` | public |
| `GET /api/cron/classify` | Bearer CRON_SECRET |
| `GET /api/customers` | analytics:read |
| `GET /api/feedback` | feedback:read |
| `POST /api/feedback` | feedback:write |
| `DELETE /api/feedback/[id]` | feedback:write |
| `GET /api/feedback/[id]` | feedback:read |
| `PATCH /api/feedback/[id]` | feedback:write |
| `POST /api/feedback/[id]/classify` | feedback:classify |
| `POST /api/feedback/[id]/reply` | feedback:write |
| `GET /api/feedback/[id]/similar` | feedback:read |
| `POST /api/feedback/bulk` | feedback:write |
| `GET /api/feedback/export` | feedback:read |
| `POST /api/feedback/import` | feedback:write |
| `POST /api/feedback/simulate` | feedback:write |
| `GET /api/insights` | analytics:read |
| `GET /api/reports` | reports:read |
| `POST /api/reports` | reports:create |
| `GET /api/reports/[id]` | reports:read |
| `GET /api/reports/[id]/export` | reports:read |
| `GET /api/workspaces/current` | workspace:read |
| `PATCH /api/workspaces/current` | workspace:update |
| `GET /api/workspaces/members` | members:read |
| `POST /api/workspaces/members` | members:manage |
| `DELETE /api/workspaces/members/[id]` | members:manage |
| `PATCH /api/workspaces/members/[id]` | members:manage |

Request/response details worth knowing:
- `GET /api/feedback`: `page`, `pageSize` (≤100), `q`, `channel`, `status`, `sentiment`, `theme`, `from`, `to` (YYYY-MM-DD, UTC, `to` inclusive).
- `POST /api/feedback/import`: multipart `file` (.csv, ≤2 MB, ≤5,000 rows) → `{ totalRows, imported, duplicates, invalid, errors[] }` with spreadsheet row numbers.
- `POST /api/feedback/bulk`: `{ action: "status" | "delete", ids[≤100], status? }` → `{ requested, affected }`.
- `GET /api/analytics/*`: `range=7d|30d|90d` or `from`+`to`, optional `channel`.
- `POST /api/ai/ask`: `{ question }` → `{ answer, grounded, reason, sources[], retrievedCount, provider, live }`.
- `POST /api/reports`: `{ range? | from?+to?, title? }`.
- `GET /api/feedback/export`: the same filters as `GET /api/feedback` (paging ignored); returns `text/csv` with a UTF-8 BOM, `x-loop-rows` and `x-loop-truncated` headers.
- `GET /api/feedback?customer=Name`: exact, case-insensitive customer filter.
- `GET /api/feedback/[id]/similar`: `{ indexed, similar[], veryClose }`.
- `POST /api/feedback/[id]/reply`: `{ tone?: "friendly" | "formal" }` → `{ reply, source: "ai" | "template", note, provider }`.
- `GET /api/insights`: `range` or `from`+`to`, optional `channel` → `{ insights[], priorities[] }`.
- `GET /api/customers`: `sort=risk|volume|recent`, `page`, `pageSize`, `q`.

## Authentication and roles

Registration creates a workspace and makes you its ADMIN, atomically. Sessions are signed JWT cookies (7 days). **The cookie identifies who you are; what you may do is re-read from the database on every request**, so a demoted or removed member loses access immediately.

| Permission | Admin | Analyst | Viewer |
|---|:-:|:-:|:-:|
| Read feedback, analytics, themes, reports, use Ask LOOP | ✓ | ✓ | ✓ |
| Create, edit, delete, import feedback; classify; run AI maintenance; create reports | ✓ | ✓ | |
| Workspace settings, members and roles | ✓ | | |

A workspace always keeps at least one admin, and you cannot remove yourself.

## AI implementation

**Providers.** The default `mock` is an offline stand-in (keyword rules and word-vector embeddings), not an AI model. It lets the whole product run and be tested with no keys, and the UI says so wherever it is active.

| `AI_PROVIDER` | Chat | Embeddings | Cost |
|---|---|---|---|
| `mock` | keyword rules | offline word vectors | free, not a real model |
| `gemini` | `GEMINI_MODEL` via Google's OpenAI-compatible API | `gemini-embedding-001`, asked for 1536 dims and normalised | **free tier** (small, see limits) or paid |
| `openai` | `OPENAI_MODEL` | `text-embedding-3-small` (or `-large`, asked for 1536 dims) | paid; OpenAI has no free API tier |
| `anthropic` | `ANTHROPIC_MODEL` | none: set `EMBEDDING_PROVIDER` to `openai`, `gemini` or `mock` | paid |

A live provider is used only when named in `AI_PROVIDER` **and** its key is present; otherwise LOOP refuses to start AI work (HTTP 503) instead of silently falling back. OpenAI and Gemini share one client (the OpenAI chat-completions and embeddings format), with the model-specific rules handled for you: `temperature` is sent only to models that accept it, embeddings are requested at 1536 dimensions, `Retry-After` is honoured (and an hour-long one fails fast instead of being waited out), and provider error messages are shown with any key-like text redacted.

**Using Gemini (free), step by step**
1. Create a key in [Google AI Studio](https://aistudio.google.com/apikey).
2. In `.env`: `AI_PROVIDER="gemini"` and `GEMINI_API_KEY="..."`. Keep the default `-lite` model. Restart the app.
3. Run `npm run ai:check`. It lists the models your key can use, runs seven small checks and reports **pass / warning / failure** with plain explanations and token usage. Fix any failure before continuing.
4. In the app: **Settings → Generate missing embeddings**. The seeded demo data was embedded with the offline mock, so Ask LOOP says "not indexed" until this is done. It takes one or two requests.
5. New feedback is now classified by Gemini. The seeded labels stay as seed data. "Classify now" works through the queue in small batches and tells you plainly if the provider's rate limit is reached.

The app shows a notice on the free tier that Google may use prompts to improve its products. **Use the demo or simulated data, not real customer feedback.** Set `GEMINI_TIER="paid"` for a paid key.

**Using OpenAI.** Set `AI_PROVIDER="openai"` and `OPENAI_API_KEY`, then `npm run ai:check`. A few dollars of prepaid credit is enough for development; set a monthly spending limit in the OpenAI dashboard.

**Classification.** New feedback is `PENDING`. A manually added item is classified immediately (best effort; the AI failing never blocks saving). Imported items wait in a queue, drained by the **Classify now** banner or the scheduled worker. The model returns JSON that is validated with Zod; nothing from an invalid response is saved. The item is embedded and linked to themes, and everything is written in **one transaction**. Transient errors retry with backoff; after 3 failed attempts an item becomes `NEEDS_REVIEW` until someone retries it. Two workers can never process the same item twice.

**Themes.** New feedback joins the theme(s) that at least half of its nearest already-themed neighbours share. Model-suggested names are matched to existing themes ignoring case and punctuation; a new theme is created only when there is no cluster to join (max 3 per item). Theme creation is race-safe.

**Ask LOOP.** The question is embedded; the 8 nearest feedback items **in the caller's workspace** are retrieved by exact cosine search; if none is similar enough the model is **not called** and LOOP says so. Evidence is numbered and the model must cite numbers. Citations that do not exist are removed in code, and an answer with no valid citation is discarded.

**Reports.** Statistics are calculated in SQL/TypeScript and quotations are copied verbatim from real rows. The model receives those facts and writes only the narrative, which is then verified: **every number must appear in the facts, every quotation must be real, and every recommended theme must exist**. If verification fails, or the model is down or unconfigured, LOOP produces a narrative from the statistics by plain code and says so in the report.

**Prompt injection.** Customer text is untrusted: it is passed as delimited data, the system prompt says to ignore instructions inside it, and all outputs are validated and verified in code, so injected text can at worst skew a label.

**Embedding models.** Each vector is stored with its model name; retrieval only compares vectors from the current model. After switching providers, run **Settings → Generate missing embeddings**.

What the guards do **not** guarantee: that a cited record truly supports the sentence it is attached to (the UI always shows sources so you can check), or that a model's summary is wise. Ask LOOP answers about the *retrieved sample*, not whole-dataset statistics, has no chat memory, and a question phrased with no words in common with the feedback may be refused by the mock provider.

## Security

- **Authorization on the server.** `withAuth(permission)` wraps every route; UI visibility is never the control.
- **Tenant isolation in layers:** the workspace comes from the session, never the request; services query with `{ id, workspaceId }`; raw SQL is confined and always scoped; composite foreign keys make PostgreSQL reject cross-workspace links. A static test fails the build if tenant data is queried without `workspaceId`.
- **Sessions.** Reads are read-only: only sign-in and sign-out ever set the cookie, so a background request cannot resurrect a signed-out session. On HTTPS only the `__Secure-` cookie name is accepted.
- **Password forms** (login, register, add team member) submit by POST and keep their button disabled until the page's JavaScript has loaded. Before this fix, an early submission was a native GET that put the password into the URL.
- **CSV exports** neutralise formulas (`=`, `+`, `-`, `@`) in customer text, are workspace-scoped, capped and rate limited.
- **Reply drafts** treat customer text as data, are never sent, and are checked in code for promises, dates, refunds, links and markdown before being shown.
- **Passwords** are bcrypt-hashed; login does constant-work comparisons so response time does not reveal which emails exist.
- **Headers:** `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, HSTS. No `X-Powered-By`.
- **Content-Security-Policy** with a fresh nonce per request: scripts run only with that nonce (no `'unsafe-inline'`, no `'unsafe-eval'` in production), and framing, plugins, `<base>` injection and third-party connections are blocked. The browser test injects an inline script and an inline handler into a page and confirms both are blocked, and that the app runs with zero CSP violations. Styles still allow `'unsafe-inline'` because React and Recharts set inline styles. Pages are rendered per request so each can carry its nonce.
- **Rate limiting** (PostgreSQL-backed, so it works across serverless instances; only hashed identifiers are stored): see the table below. Login limits count *failures*, use three keys so an attacker cannot lock a real user out from elsewhere, refuse before running the password hash, answer identically for unknown emails, and clear on success. Over-limit API calls get `429` with `Retry-After`. A static test fails the build if an AI-spending or signup route lacks a limit.

| Limit | Rule |
|---|---|
| Failed sign-ins, per email + address | 5 per 15 min |
| Failed sign-ins, per address | 30 per 15 min |
| Failed sign-ins, per email (backstop for rotating addresses) | 50 per hour |
| Registration, per address | 5 per hour |
| Ask LOOP, per user | 20 per 10 min |
| Classify queue / embeddings backfill, per user | 30 per hour each |
| Update themes, per user | 10 per hour |
| Manual reclassify, per user | 60 per hour |
| Generate report, per user | 10 per hour |
| Inline classification of manually added items, per user | 100 per hour (over it the item is still saved and queued) |
| Draft a customer reply, per user | 30 per hour |
| CSV export, per user | 20 per hour |
- **Secrets** never reach the browser (a test checks client components cannot import server modules or read `process.env`). `.env` is git-ignored.
- **Input:** every body, query and path parameter is Zod-validated; CSV size and row limits; PDF text is sanitised.

Not done (see limitations): email verification and password reset.

## Demo credentials

Seeded by `npm run db:seed`. **Demo only. Never reuse these anywhere real.**

| Role | Email | Password |
|---|---|---|
| Admin | admin@demo.loop.test | Demo-Admin-2026 |
| Analyst | analyst@demo.loop.test | Demo-Analyst-2026 |
| Viewer | viewer@demo.loop.test | Demo-Viewer-2026 |

## Deployment

See **[DEPLOYMENT.md](DEPLOYMENT.md)** for Neon/Supabase and Vercel steps, environment variables, migrations, the scheduled worker and a post-deploy checklist. A 3 to 5 minute demo script is in **[DEMO_SCRIPT.md](DEMO_SCRIPT.md)**, and team workflow in **[CONTRIBUTING.md](CONTRIBUTING.md)**. **Nothing has been deployed and no video has been recorded.**

## Known limitations

- **Live AI is unverified** (see [status](#status-and-what-is-verified)). Models, prompts and thresholds are starting points. Run `npm run ai:check` with your key.
- **Gemini's free tier is small and changes without notice.** Limits are per project and per model, a recent measurement found about 10 to 15 requests a minute and 500 a day on Flash-Lite models, and only about 20 a day on regular Flash. LOOP spaces its requests, keeps batches small, never counts a provider rate limit as a failed attempt (items just stay queued), and stops a batch at the first 429. The throttle is per server process, so several serverless instances can still exceed a limit. On the free tier Google may use prompts to improve its products, so use demo data only.
- **Address-based rate limits trust `X-Forwarded-For`.** On Vercel the platform sets it. Anywhere else, put LOOP behind a proxy that overwrites it, or a client can forge it to dodge the per-address limits (the per-email limits still apply). With no proxy at all (local dev) every client looks like one address, so 30 failed logins lock everyone out for 15 minutes.
- The CSP is verified in Chromium only. Adding third-party scripts, fonts or images means extending `src/lib/csp.ts`.
- No email invitations, email verification or password reset. Admins create members with a temporary password.
- Registration reveals whether an email is already registered.
- **Insights thresholds and the priority formula are starting points** (see `RULES` in `src/services/insights.service.ts`); they are fixed rules, not learned from your data. Customer health is based on the free-text customer label, so the same company written two ways is two customers (only case and spacing are normalised).
- **Similar feedback** is only as good as the embeddings; with the offline mock it matches shared words, not meaning.
- **Reply drafts** use one AI call each. The safety check is deliberately conservative: a draft that merely mentions "credit card" or a day of the week may be replaced by the standard reply. LOOP never sends anything, so a human always reviews it.
- **CSV export** stops at 5,000 rows (the response says so) and there is no export of customers or insights yet.
- **Search** is full-text on whole words (stemmed), plus customer label; it considers at most 5,000 matches.
- **Vector search is exact** per workspace. The HNSW index is migrated but deliberately bypassed, because it filters by workspace *after* its approximate search and could starve small workspaces. Revisit if one workspace passes about 50,000 items.
- Ask LOOP is stateless and answers about the retrieved sample only.
- Two workers inventing the same theme with different capitalisation at the same instant can create two themes; there is no automatic merge.
- PDF text is Latin-only (other scripts print as `?`); the on-screen report is unaffected.
- Report quotations are cut at 400 characters.
- Simulated channels are generated sample data, not integrations. The Vercel daily cron is the finest schedule on the Hobby plan.
