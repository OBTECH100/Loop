# LOOP — AI Customer-Feedback Intelligence Platform

> Close the loop on customer feedback.

LOOP is a multi-tenant SaaS that collects customer feedback from many channels and (in later phases) uses AI to classify it, cluster it into themes, answer questions grounded in real feedback, and generate Voice-of-Customer reports.

## Project status

| Phase | Scope | Status |
|---|---|---|
| 1 | Foundation, database, auth, workspaces, RBAC, tenant isolation, basic feedback CRUD | **Built and tested locally** |
| 2 | Manual form polish, CSV import, simulated channels, full-text search, analytics dashboard | Not started |
| 3 | AI classification, theme clustering, embeddings, Ask LOOP (RAG) | Not started |
| 4 | Reports + PDF export, 120+ record seed, deployment, demo video | Not started |

Nothing in this repo has been deployed to Vercel, and no live AI provider has been called yet.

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

## Known limitations (Phase 1)

- No login rate limiting yet.
- Registration reveals whether an email is already registered (409).
- Inbox search is a case-insensitive substring match; Postgres full-text search (index already migrated) arrives in Phase 2.
- Team members are added with an admin-chosen temporary password; there are no email invitations or password reset.
- New feedback is stored as `PENDING` classification; no AI runs until Phase 3.
- The initial migration was hand-written to match `schema.prisma` (see below).

## Migration note

`prisma/migrations/*_init` was written by hand and applied to a local Postgres 16 + pgvector 0.6 where it created all tables, constraints and indexes. Confirm it matches the Prisma schema on a machine with normal network access:

```bash
npx prisma migrate diff --from-migrations prisma/migrations --to-schema-datamodel prisma/schema.prisma \
  --shadow-database-url "$SHADOW_DATABASE_URL" --exit-code
```

Exit code 0 means no drift. The GIN full-text and HNSW vector indexes live in a second raw-SQL migration because Prisma cannot model them.
