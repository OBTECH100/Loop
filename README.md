# LOOP — AI Customer-Feedback Intelligence Platform

> Close the loop on customer feedback.

LOOP is a multi-tenant SaaS that collects customer feedback from many channels and (in later phases) uses AI to classify it, cluster it into themes, answer questions grounded in real feedback, and generate Voice-of-Customer reports.

## Project status

| Phase | Scope | Status |
|---|---|---|
| 1 | Foundation, database, auth, workspaces, RBAC, tenant isolation, basic feedback CRUD | **Built and tested locally** |
| 2 | CSV import, simulated channels, full-text search, filters, bulk actions, analytics dashboard | **Built and tested locally** |
| 3 | AI classification, theme clustering, embeddings, Ask LOOP (RAG) | **Built and tested locally against an offline mock; live OpenAI/Anthropic code is NOT verified against the real APIs** |
| 4 | Reports + PDF export, 120+ record seed, deployment, demo video | Not started |

Nothing in this repo has been deployed to Vercel, and no live AI provider has been called yet. Out of the box LOOP runs on an **offline mock AI** (keyword rules, not a real model) and says so in the UI.

## Stack

Next.js 14 (App Router) · TypeScript · Tailwind CSS · PostgreSQL + pgvector · Prisma 5 · Auth.js v5 (beta, pinned) · Zod · bcryptjs · Recharts / Papaparse / date-fns (installed for later phases) · Vitest.

## Quick start

Requires Node 20+ and Docker (or any PostgreSQL 15+ with the `vector` extension).

```bash
npm install
cp .env.example .env            # then set AUTH_SECRET:  openssl rand -base64 32
docker compose up -d            # PostgreSQL + pgvector on :5432
npm run db:deploy               # applies prisma/migrations (creates tables, pgvector, indexes)
npm run db:seed                 # demo workspace + 3 users + sample feedback
npm run dev                     # http://localhost:3000
```

### Demo credentials (seeded, demo-only)

| Role | Email | Password |
|---|---|---|
| Admin | admin@demo.loop.test | Demo-Admin-2026 |
| Analyst | analyst@demo.loop.test | Demo-Analyst-2026 |
| Viewer | viewer@demo.loop.test | Demo-Viewer-2026 |

## Commands

| Command | Purpose |
|---|---|
| `npm run dev` / `build` / `start` | Run, build, serve |
| `npm run typecheck` / `lint` / `format` | Quality gates |
| `npm test` | Unit + security + integration tests (needs a `loop_test` database, see below) |
| `npm run db:migrate` | Create a new migration during development |
| `npm run db:deploy` | Apply migrations (production) |
| `npm run db:seed` | Reset and seed the demo workspace |

### Running the tests

Tests refuse to run unless the database name contains `_test`. Create one and point the tests at it:

```bash
docker compose exec db psql -U loop -d postgres -c "CREATE DATABASE loop_test;"
DATABASE_URL="postgresql://loop:loop_dev_pw@localhost:5432/loop_test" npx prisma migrate deploy
TEST_DATABASE_URL="postgresql://loop:loop_dev_pw@localhost:5432/loop_test" npm test
```

## Architecture

```
Browser ─► Next.js App Router
            ├─ middleware.ts        redirects signed-out users (UX only, not security)
            ├─ app/api/**/route.ts  withAuth(permission, handler) → Zod → service
            ├─ services/            business logic; every query takes AuthContext
            ├─ lib/permissions.ts   the one role → permission matrix
            └─ Prisma ─► PostgreSQL (+ pgvector)
```

### Security model

1. **Identity vs. authority.** The session JWT holds only `userId`. On every request `withAuth` re-reads the user's `workspaceId` and `role` from the database, so a demoted or removed member loses access on their next request.
2. **Workspace comes from the server, never the client.** `workspaceId` in a request body or query string is ignored.
3. **Scoped queries.** Services look records up with `{ id, workspaceId }`. A record in another workspace behaves exactly like a missing one and returns **404** (not 403) so IDs can't be probed. A role that lacks a permission gets **403**; signed-out requests get **401**.
4. **Database backstop.** `FeedbackTheme` and `Embedding` use composite foreign keys `(feedbackId, workspaceId)` / `(themeId, workspaceId)`, so Postgres itself rejects a cross-workspace link even if application code were wrong.
5. Passwords are bcrypt (cost 12). Login runs a dummy hash comparison for unknown emails to avoid timing-based account enumeration.

### Roles

| Permission | Admin | Analyst | Viewer |
|---|:-:|:-:|:-:|
| Read feedback, analytics, themes, reports, Ask LOOP | ✓ | ✓ | ✓ |
| Create / edit / delete feedback, import, classify, create reports | ✓ | ✓ | |
| Workspace settings, members and roles | ✓ | | |

## API (Phase 1)

All responses are `{ "data": … }` or `{ "error": { "code", "message", "details?" } }`.

| Method & path | Permission | Notes |
|---|---|---|
| `POST /api/auth/register` | public | Creates workspace + ADMIN atomically |
| `GET /api/auth/session` | public | Provided by Auth.js |
| `GET, PATCH /api/workspaces/current` | read / admin | |
| `GET, POST /api/workspaces/members` | admin | POST sets a temporary password |
| `PATCH, DELETE /api/workspaces/members/[id]` | admin | Cannot demote/remove the last admin or remove yourself |
| `GET, POST /api/feedback` | read / write | `GET` supports `page, pageSize≤100, q, channel, status, sentiment` |
| `GET, PATCH, DELETE /api/feedback/[id]` | read / write | `PATCH` changes `status` |
| `GET /api/feedback` filters | read | also `theme`, `from`, `to` (YYYY-MM-DD, UTC, `to` inclusive); `q` is full-text search |
| `POST /api/feedback/import` | write | multipart `file` (.csv, ≤2 MB, ≤5,000 rows). Returns `{ totalRows, imported, duplicates, invalid, errors[] }` with spreadsheet row numbers |
| `POST /api/feedback/simulate` | write | `{ count?: 1-50, channel? }`. **Simulation only**; items are labelled “(simulated)” |
| `POST /api/feedback/bulk` | write | `{ action: "status"\|"delete", ids[≤100], status? }` → `{ requested, affected }` |
| `GET /api/analytics/{overview,volume,sentiment,themes,trends}` | read | query: `range=7d\|30d\|90d` or `from`+`to`, optional `channel` |
| `POST /api/feedback/[id]/classify` | write | Manual reclassify; resets retries |
| `POST /api/ai/classify` | write | Work the queue. `{ limit?: 1-25 }` → `{ processed, classified, failed, needsReview, remaining }` |
| `POST /api/ai/cluster` | write | Attach unthemed items, describe themes, prune empty ones |
| `POST /api/ai/embeddings` | write | Backfill missing embeddings. `{ limit?: 1-100 }` |
| `GET /api/ai/themes`, `GET /api/ai/themes/[id]` | read | Themes with counts, sentiment, trend, spike; detail adds daily volume and recent feedback |
| `POST /api/ai/ask` | read | `{ question }` → `{ answer, grounded, reason, sources[], retrievedCount, provider, live }` |
| `GET /api/ai/status` | any role | Active provider, queue and index backlog |
| `GET /api/cron/classify` | secret | Scheduler; Bearer `CRON_SECRET` |

## AI

### Providers

| `AI_PROVIDER` | Chat model | Embeddings | Notes |
|---|---|---|---|
| `mock` (default) | keyword rules | hashed bag-of-words, 1536-dim | Offline, free, deterministic. Every output says it is not a real model. |
| `openai` | `OPENAI_MODEL` | `EMBEDDING_MODEL` | Needs `OPENAI_API_KEY`. |
| `anthropic` | `ANTHROPIC_MODEL` | **none** | Anthropic has no embeddings API: set `EMBEDDING_PROVIDER=openai` (+ key) or `mock` (development only). |

A live provider is used only when named in `AI_PROVIDER` **and** its key is present; otherwise LOOP refuses to start AI work (HTTP 503) instead of silently falling back. Confirm the provider with your mentor before enabling one. The OpenAI/Anthropic transports are covered by tests that fake the HTTP layer (request shape, auth header, error mapping, JSON extraction); they have **not** been run against the real services.

### How classification works

1. New feedback is stored as `PENDING`. A manually created item is classified immediately (best effort: a failing AI never blocks saving). Imported and simulated items wait in the queue; the inbox shows a **Classify now** banner, and `/api/cron/classify` drains it on a schedule.
2. For each item the model returns JSON, which is validated with Zod (sentiment, score −1..1, ≤5 themes, feature area, short explanation). Nothing from an invalid response is saved.
3. The item is embedded, matched to existing themes by similarity (or given new ones), and everything is written in **one transaction**: classification, embedding and theme links are stored together or not at all.
4. Failures are retried: transient errors (timeouts, 429, 5xx) are retried with backoff inside a run; other failures are retried on later runs. After **3** failed attempts the item becomes `NEEDS_REVIEW` and stops retrying until someone clicks **Retry/Reclassify**, which resets the counter.
5. Two workers can never process the same item twice (compare-and-swap on the attempt counter).

### Themes

New feedback joins the theme(s) that at least half of its nearest already-themed neighbours share (above a similarity threshold). Model-suggested theme names are matched to existing themes ignoring case and punctuation; a new theme is created only when there is no cluster to join, and an item has at most 3 themes. **Update themes** (Settings) attaches unthemed feedback to clearly similar clusters, writes one-sentence descriptions and removes empty themes. It never invents themes and never merges themes automatically.

### Ask LOOP (retrieval-grounded answers)

1. The question is embedded and the 8 nearest feedback items **in the caller's workspace** (and from the current embedding model) are retrieved by exact cosine search. If none are similar enough, LOOP says so **without calling the model**.
2. The evidence is numbered and sent to the model, which must cite numbers. Citations that do not exist are removed in code; an answer with no valid citation is discarded.
3. The UI shows the answer with links to the actual feedback records, and says the answer covers only the retrieved items.

What this does **not** guarantee: code verifies that cited records exist and belong to the workspace, not that a record truly supports the sentence it is attached to. That is why sources are always shown. Because only the top matches are read, broad “how many / what percentage” questions are answered about the retrieved sample, not all feedback. Each question is answered independently (no chat memory).

### Embedding models

Every vector is stored with the model that made it, and retrieval only compares vectors from the **current** model. The demo seed uses the mock embedder; after switching to a live provider, run **Settings → Generate missing embeddings** and Ask LOOP will use the new vectors.

### Scheduled worker

`vercel.json` calls `GET /api/cron/classify` daily with `Authorization: Bearer $CRON_SECRET` (Vercel's Hobby plan allows daily crons only). It is disabled (503) until `CRON_SECRET` is set. Each run handles up to 10 workspaces.

## How the numbers are defined

- **Period:** the last 7/30/90 days in UTC, including today, or a custom `from`–`to` (inclusive, max 366 days). "Previous period" is the same length immediately before it.
- **Positive % / Negative %:** share of *classified* feedback in the period. If nothing is classified the value is `null` (shown as “—”), never 0.
- **New in the last 7 days:** feedback received in the rolling 7 days up to now; ignores the date range, respects the channel filter.
- **Volume:** one point per UTC day, with real zeros for empty days.
- **Spike:** a theme with at least 3 mentions that is brand new or at least double the previous period.
- **Duplicates:** same text + channel + customer on the same calendar day, within one workspace.
- **Search:** Postgres full-text (English stemming; `"quoted phrases"` and `-exclude` work) plus a substring match on customer label. It matches whole words, not word fragments.
- **Seed labels:** the demo records ship with sentiment and themes so the dashboard is populated. These are seed data, not AI output.

## Known limitations

- No login rate limiting yet.
- Registration reveals whether an email is already registered (409).
- CSV import progress is an indeterminate bar for one request, not a per-row counter.
- Bulk actions apply to the selected rows on the current page (max 100 per request).
- Team members are added with an admin-chosen temporary password; there are no email invitations or password reset.
- The initial migration was hand-written to match `schema.prisma` (see below).

- **Live AI providers are unverified** against the real APIs. Default models, prompts and the similarity thresholds (theme 0.6, Ask minimum 0.25 for OpenAI) are starting points, not tuned on real data.
- No per-user rate limiting on AI endpoints, so a signed-in user can run up provider costs. Add limits before a public launch.
- Vector search is **exact** per workspace. pgvector's HNSW index (migrated) is deliberately bypassed because it filters by workspace after its approximate search and can starve small tenants; revisit with pgvector 0.8 iterative scans if a single workspace grows past ~50k items.
- Two workers that invent the *same* theme with different capitalisation at the same instant can create two themes; there is no automatic theme merge.
- Ask LOOP has no conversation memory and cannot reliably answer whole-dataset statistics questions.

## Migration note

`prisma/migrations/*_init` was written by hand and applied to a local Postgres 16 + pgvector 0.6 where it created all tables, constraints and indexes. Confirm it matches the Prisma schema on a machine with normal network access:

```bash
npx prisma migrate diff --from-migrations prisma/migrations --to-schema-datamodel prisma/schema.prisma \
  --shadow-database-url "$SHADOW_DATABASE_URL" --exit-code
```

Exit code 0 means no drift. The GIN full-text and HNSW vector indexes live in a second raw-SQL migration because Prisma cannot model them.
