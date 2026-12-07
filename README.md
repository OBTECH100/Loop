# LOOP — AI Customer-Feedback Intelligence Platform

> Close the loop on customer feedback.

LOOP is a multi-tenant SaaS that collects customer feedback from many channels and (in later phases) uses AI to classify it, cluster it into themes, answer questions grounded in real feedback, and generate Voice-of-Customer reports.

## Project status

| Phase | Scope | Status |
|---|---|---|
| 1 | Foundation, database, auth, workspaces, RBAC, tenant isolation, basic feedback CRUD | **Built and tested locally** |
| 2 | CSV import, simulated channels, full-text search, filters, bulk actions, analytics dashboard | **Built and tested locally** |
| 3 | AI classification, theme clustering, embeddings, Ask LOOP (RAG) | Not started |
| 4 | Reports + PDF export, 120+ record seed, deployment, demo video | Reports and print-to-PDF built (rule-based, no AI). Seed, deployment and demo video not started |

Nothing in this repo has been deployed to Vercel, and no live AI provider has been called yet.

## Interface

The whole UI was redesigned (navy `#101828`, deep teal `#0E7490`, Geist, purple only for AI). Every page below runs on real data from the existing API and services.

| Route | What it is |
|---|---|
| `/` | Landing page. Its dashboard preview is drawn in HTML and labelled as sample data |
| `/login`, `/register` | Split-screen auth with show/hide password, validation, remember-me (remembers the email in this browser) |
| `/dashboard` | 4 KPI cards, volume / sentiment / themes charts (click-through to filtered inbox), emerging issues, rule-based insights, recent activity, CSV export |
| `/inbox` | URL-driven search and filters, sortable table (sorts the current page), row selection and bulk actions, slide-over detail panel, Add / Import CSV / Simulate dialogs |
| `/themes`, `/themes/[id]` | Theme cards with sentiment split and trend, frequency chart, per-theme trend, related feedback |
| `/analytics` | Range, channel, sentiment and theme filters; volume, sentiment over time, channels, themes, complaints, positives, date comparison |
| `/ask-loop` | Chat UI with history, suggestions, evidence cards, copy, rating, follow-ups. Preview mode (keyword summaries) by default; set `AI_PROVIDER="gemini"` + `GEMINI_API_KEY` (free tier) or `AI_PROVIDER="anthropic"` + `ANTHROPIC_API_KEY` to have an AI model write the answers from the retrieved feedback (20 answers per user per 10 minutes; falls back to the preview answer if the model fails) |
| `/reports`, `/reports/[id]` | Generate, save, view, delete, history, Export PDF (browser print to PDF) |
| Inbox → **Classify with AI** | With an AI provider set, one click labels unclassified feedback with a sentiment, score, up to 3 themes and a one-line reason (`POST /api/feedback/classify`, analysts and admins). The Reclassify button on an item re-labels just that item. Themes, Analytics, Notifications and Ask LOOP all use these labels. |
| `/notifications` | Notification centre: spike, sentiment-shift, review and admin alerts calculated from real data, with mark-as-read and per-type muting (saved in this browser only) |
| `/sources` | Review sources: type an app's name, pick a country, and its Apple App Store reviews are imported into the inbox. "Check now" pulls new ones; a scheduled job can do it automatically (see below) |
| `/admin` | Admin only: team members, roles, invite, remove |
| `/settings` | Workspace name, account info |

### Interface extras

- **Command palette:** press `Ctrl+K` (or `⌘K`, or `/`) anywhere to jump to a page, search feedback, add or import feedback, generate a report, switch theme or log out.
- **Dark mode:** toggle in the header, the command palette and the public pages. It follows your system setting until you choose. Colours are CSS variables defined in `src/app/globals.css`, so one edit re-themes the whole app.
- **Dashboard focus:** one rule-based "what to look at first" card, plus a getting-started checklist for new workspaces (dismissible).
- **Motion:** staggered card entrances, counting numbers, a route progress line, animated sidebar and tab indicators, and a self-drawing hero. All of it is switched off by the operating system's reduced-motion setting.
- **Authentication pages** use a restrained, professional style: the LOOP logo above a white card, a centred title, fields with visible labels and subtle icons, a solid full-width button, an outlined "Or continue with" row, and the link to the other screen under the card. Nothing floats, drifts or glows. Screens: `/login` ("Welcome back"), `/register` (a two-column card on wide screens, one column on phones; the workspace is created automatically from the email domain and can be renamed in Settings) and `/forgot-password`. The three screens fit a 1280×720 laptop without scrolling, and the dark theme is supported. In development a small "Demo" row under the sign-in card signs in as the seeded Admin, Analyst or Viewer. The accent is LOOP blue; set `ACCENT` to `"green"` in `src/app/(auth)/layout.tsx` for green.
- **Forgot password works without email.** There is no email service, so the form asks the workspace admin instead: the request appears in **Administration** (and in the admin's notification bell), and the admin chooses **Set temporary password**, which is shown once with a Copy button. The person logs in with it and replaces it under **Settings → Password**. The public form gives the same answer whether or not the email exists, and a person can only ever have one open request. If no admin can log in, run `npm run reset-password -- someone@example.com` on the server.
- **Social sign-in (Facebook, Google, Apple) is not connected.** The three buttons are muted and say so when pressed. Connecting one needs OAuth credentials plus a decision on how a social account joins or creates a workspace.
- **Responsive on every device.** The app was checked in a real headless browser at 8 screen sizes (320, 390 and 430 px phones, phone landscape, 768 px tablet, 1024 px tablet landscape, 1280 px laptop and 1440 px desktop) across all 14 pages, measuring sideways overflow and reviewing screenshots. Highlights: below 1024 px the sidebar becomes a drawer plus a floating tab bar (icons only on short landscape screens); the inbox is a card list below 1280 px and a table above, with the customer and channel folded under the feedback text until very wide screens; summary cards are a compact 2×2 on phones; the theme map has its own taller phone layout; filters and charts wrap to the space they are given. `tests/unit/responsive-guards.test.ts` fails if the three root causes of overflow come back (grids with no one-column base, unpositioned scroll containers, conflicting width classes).
- **Readable in both themes.** Every text and background colour pair was measured (WCAG AA, 4.5:1) on all pages in light and dark mode. Buttons that carry white text use dedicated solid colours (`brand-solid`, `ai-solid`, `negative-solid`, `positive-solid`) that stay dark enough in both themes, secondary buttons use the theme surface instead of a fixed white, the "soft" and "faint" greys are tuned per theme, and chart text, grid and tooltips follow the theme. `tests/unit/theme-contrast.test.ts` fails if a colour pair drops below AA or a hard-coded white background returns.
- **Theme map:** `/themes` shows every theme as a bubble. Area is mentions, colour runs green to red with the share of negative feedback, and spiking themes pulse. Select a bubble to open the theme. The layout is computed in `src/lib/bubble-pack.ts` (unit-tested: no overlaps, always inside the canvas).
- **Activity calendar:** `/analytics` shows one square per day in calendar weeks (`src/lib/heatmap.ts`). Select a day to open its feedback.
- **Pointer glow and tilt:** KPI and theme cards glow under the cursor, and the landing preview tilts toward it. Both are off on touch devices and with reduced motion.
- **Ask LOOP orb:** the assistant has an animated orb that spins faster while it is searching.
- **Inbox power use:** selecting rows raises a floating action bar. In the detail panel, step through the rows with the arrow keys or J and K.
- **Phones:** a bottom tab bar for Dashboard, Inbox, Ask LOOP and Themes, with everything else behind "More".

### App Store reviews (near real time)

`/sources` uses Apple's public endpoints (no key needed): the iTunes Search API to find an app by name, and the per-country customer-review feed for its most recent reviews (about 500 on the first import, then the newest 150 on each check). Reviews land in the inbox on the **App Store review** channel with the reviewer, star rating and app name in the label. Sentiment is set provisionally from the stars (4-5 positive, 3 neutral, 1-2 negative) and stays queued for AI classification. The same review is never stored twice, because the existing dedupe hash covers it. Each country storefront has its own reviews, so connect the app once per country you care about.

**Automatic checks.** Set `CRON_SECRET` (a long random value) and have a scheduler call `GET /api/cron/sync-reviews` with the header `Authorization: Bearer <CRON_SECRET>` every 15 to 30 minutes. On Vercel, add `{ "crons": [{ "path": "/api/cron/sync-reviews", "schedule": "*/30 * * * *" }] }` to `vercel.json` (sub-daily schedules need a paid Vercel plan; otherwise use any free cron service). Without `CRON_SECRET` the job answers 401 and does nothing.

**Google Play is not connected.** Google has no public API for reading another app's reviews (the Play Developer API only covers apps you own, with a service account). Scraping Play pages is unofficial, breaks without notice and is against Google's terms, so it is not included. The `ReviewStore` enum already reserves `PLAY_STORE`.

### What is real and what is a preview

- **Ask LOOP is a preview.** No AI model is called. `POST /api/ask/preview` turns the question into keywords, finds matching feedback with Postgres full-text search, and writes a plain summary of those rows. Every evidence card is a real record. The page says so in a banner. The only file to replace when the AI release lands is `src/services/ask.service.ts`; the browser calls it through `src/services/ask-client.ts`.
- **Reports are rule-based.** The executive summary and recommended actions are written by rules from your numbers, and each report says so. The server rebuilds a report from the database when you save it; it never trusts content sent by the browser.
- **Reclassify** in the detail panel is disabled until AI classification exists. Sentiment, themes and scores shown are whatever is stored (seed labels for demo data).
- **Insights** on the dashboard are calculated observations, badged "Rule-based".
- The workspace selector shows your one workspace. Switching between workspaces is not built.
- Conversation history in Ask LOOP and the collapsed-sidebar choice are stored in your browser only.

### Design system

`src/components/ui/` holds the primitives (Button, Card, Badge, Field, Dialog and Sheet, Popover, Tabs, Toast, Skeleton). Tokens live in `tailwind.config.ts`. `MotionConfig reducedMotion="user"` plus a CSS fallback honour `prefers-reduced-motion`.

New services: `explorer.service.ts` (analytics filters), `theme.service.ts`, `report.service.ts`, `ask.service.ts`, `dashboard.service.ts`, `shell.service.ts` (notification bell).

## Stack

Next.js 14 (App Router) · TypeScript · Tailwind CSS · PostgreSQL + pgvector · Prisma 5 · Auth.js v5 (beta, pinned) · Zod · bcryptjs · Recharts · Framer Motion · Lucide · Papaparse · date-fns · Vitest.

## Quick start

Requires Node 20+ and Docker (or any PostgreSQL 15+ with the `vector` extension).

```bash
npm install
cp .env.example .env            # then set AUTH_SECRET:  openssl rand -base64 32
docker compose up -d            # PostgreSQL + pgvector on localhost:5433 (matches .env.example)
npm run db:deploy               # applies prisma/migrations (creates tables, pgvector, indexes)
npm run db:seed                 # demo workspace + 3 users + sample feedback
npm run dev                     # regenerates the Prisma client first, then http://localhost:3000  (if you use another port, set AUTH_URL to match)
```

**Signing in:** open `/login` and use a demo account below, or create your own at `/register`. Registering creates a workspace and makes you its Admin. Visiting a protected page while signed out sends you to `/login` and brings you back to that page after you sign in. After pulling this update run `npm install` and `npm run db:deploy` (it adds the reset-token, rate-limit and email-verification tables), then `npx prisma generate` with the dev server stopped. Re-running `npm run db:seed` recreates the demo users, so a browser that was signed in before the reseed simply sees the sign-in screen again; sign in once more.

## Speed: dev mode vs fast mode

**Why `npm run dev` feels slow:** in development Next.js compiles each page the first time you open it (the first compile also builds the framework itself, Tailwind, the animation library and the charts). That is 10 to 30 seconds per new page on a typical Windows laptop, and it starts over every time you restart the server. Once a page has compiled it is quick. The app itself is fast: with 5,000 feedback items loaded, every page answers in 30 to 90 ms in production mode.

**For the speed you want when using or demoing LOOP, run production mode on your own machine:**

```bash
npm run fast        # one-time: builds everything (1 to 2 minutes), then starts at http://localhost:3000
npm run serve       # later, to start again instantly without rebuilding
```

Port 3000 busy? Add `PORT=3001` to `.env` (and set `AUTH_URL="http://localhost:3001"`); the command also tells you this itself if the port is taken. Updating from an older zip? Unzipping over an old folder never deletes files the new version dropped; `npm run dev` and `npm run fast` clean those leftovers up automatically.

Nothing compiles while you click around, so every page and button responds immediately. Run `npm run fast` again after you change code. Use `npm run dev` only while editing code (it reloads on save).

Running `fast` on your own computer still behaves like development where it matters: with no email server configured the verification code is shown on the sign-up screen and in the terminal. (It is detected by `AUTH_URL` pointing at localhost; on a real deployment it never is.)

**What else was done for speed:** charts load after the page (dashboard, analytics and themes pages ship about 45% less JavaScript, and the charts keep their screen-reader summaries from the first byte); the signed-in user is looked up once per request instead of twice; and on your own computer passwords use bcrypt cost 10 instead of 12 (real deployments keep 12; set `BCRYPT_COST` to change it). An older account is re-hashed once on its next sign-in.

**On Windows, three things make a big difference:**
1. Keep the project **outside OneDrive-synced folders** (for example `C:\dev\project-loop`, not `Desktop`). OneDrive syncing `node_modules` and `.next` slows everything.
2. Exclude the project folder from Windows Defender (PowerShell **as administrator**): `Add-MpPreference -ExclusionPath "C:\dev\project-loop"`. Real-time scanning of thousands of small files is the main cause of slow compiles.
3. Use a current Node LTS (20 or 22) and keep Docker Desktop running, since the database lives there.

## Authentication & security

| Flow | How it works |
| --- | --- |
| Sign up | `/register` creates your account and a workspace (you become its Admin), then sends you to `/verify-email`. Enter the 6-digit code from your email: it confirms the address, signs you in, and takes you to the dashboard. |
| Sign in | `/login` (email + password, or Google). Lands on the page you were heading to, otherwise the dashboard. An unconfirmed account is sent a fresh code and taken to `/verify-email`. |
| Forgot password | `/forgot-password`. With email configured you are sent a one-hour, single-use link. Without it, the request goes to your workspace admin (Administration, Password requests), who sets a temporary password. |
| Reset password | `/reset-password?token=...` (the link from the email). Choose a new password; every device signed in before the reset is signed out. |

**Rate limiting** (stored in PostgreSQL, so it holds on Vercel's many serverless instances; only hashes of emails/IPs are kept):

| What | Limit | Then |
| --- | --- | --- |
| Wrong passwords, per person + device | 5 per 15 min | sign-in paused (the real owner on another device is unaffected) |
| Wrong passwords, per email (all devices) | 20 per hour | paused |
| Wrong passwords, per device (all emails) | 30 per 15 min | paused |
| Sign-ups, per device | 10 per hour | `429` with `Retry-After` |
| Forgot-password requests, per device | 10 per hour | `429` |
| Reset emails, per address | 3 per hour | silently ignored, so nobody can flood an inbox or learn who has an account |
| Reset-password attempts, per device | 10 per 15 min | `429` |

**Other protections:** passwords hashed with bcrypt (cost 12); reset tokens are 256-bit random, stored only as a SHA-256 hash, single-use, and expire in 60 minutes; reset links are built from `AUTH_URL`, never from the request; the forgot-password answer is identical whether or not the email exists; the reset page sends no Referer and is never cached; sessions are signed JWTs re-checked against the database on every request (a removed or demoted user loses access immediately); responses carry `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy` and HSTS.

**Behind a proxy:** limits identify a device by the first `X-Forwarded-For` address, which Vercel sets itself. If you host elsewhere, make sure your proxy overwrites that header, or anyone could dodge the per-device limits by forging it.

### Email verification code at sign-up

After `/register` you land on `/verify-email` with six boxes for the code. The right code confirms the address **and signs you in**, so you arrive on the dashboard without typing the password again.

- **Getting the code:** with email configured (`SMTP_*`, below) it arrives by email. With no email server, under `npm run dev`, it appears on the verification page and in the terminal, so you can test everything locally. In production without an email service the step is skipped, because no code could be delivered; set `SMTP_*` and it applies there too. `REQUIRE_EMAIL_VERIFICATION="false"` turns it off everywhere.
- **Safeguards:** the code expires in 10 minutes and works once; 5 wrong guesses destroy it (request a new one); at most 15 attempts per device per 15 minutes; a new code can be requested every 30 seconds, up to 5 an hour per address. Only a keyed hash (HMAC with `AUTH_SECRET`) of the code is stored, since a plain hash of 6 digits could be brute-forced from a database copy.
- **Signing in before confirming:** a correct password on an unconfirmed account sends a fresh code and opens `/verify-email`. A wrong password still gets the ordinary "email or password is incorrect", so guessers learn nothing, and being asked to confirm never counts as a failed attempt.
- **Counted as confirmed already:** everyone who existed before this feature (the migration marks them), people who sign in with Google, teammates an admin adds (the admin vouches), and anyone who resets a password through the emailed link. The demo accounts are confirmed by the seed.
- **Pre-hijacking defence:** if Google later confirms an address that someone else had registered in advance without confirming it, that account's password is replaced and its sessions ended, so only the proven owner keeps access.
- If you switch email on later, accounts created earlier without confirmation are asked to confirm at their next sign-in.

### Email: verification codes and password reset

LOOP sends two kinds of email: the **6-digit sign-up code** and **password-reset links**. Both use plain SMTP, so any provider works. Gmail, step by step:

1. Google Account, **Security**: turn on **2-Step Verification**.
2. Google Account, **Security**, **App passwords** (search for it if you can't see it): create one named `LOOP`. Google shows 16 letters such as `abcd efgh ijkl mnop`.
3. Put these in `.env` (copy them from `.env.example`). `SMTP_USER` and the address in `MAIL_FROM` must be the same Gmail address:
   ```
   SMTP_HOST="smtp.gmail.com"
   SMTP_PORT="587"
   SMTP_USER="you@gmail.com"
   SMTP_PASS="abcd efgh ijkl mnop"     # the App password, NOT your normal Gmail password (spaces are fine)
   MAIL_FROM="LOOP <you@gmail.com>"
   ```
4. **Restart `npm run dev`** (it reads `.env` only when it starts), then check it works before signing up:
   ```
   npm run mail:test                    # sends a test email to SMTP_USER
   npm run mail:test other@example.com  # or to any address
   ```
   It prints `Connected and logged in`, then `Sent a test email`, or says exactly what is wrong.

Once email works, the on-screen "Development mode" code box no longer appears: the code only arrives by email. On Vercel add the same five values under **Project Settings, Environment Variables**, then redeploy.

| `mail:test` says | Fix |
| --- | --- |
| *The mail server refused the login* | Use the 16-character **App password** (2-Step Verification must be on), and your full Gmail address as `SMTP_USER`. Your normal password never works. |
| *Your computer could not look up smtp.gmail.com* | An internet/DNS problem on your machine, not your settings. Check you are online, set Windows DNS to `8.8.8.8` and `1.1.1.1` (then `ipconfig /flushdns`), turn off any VPN or proxy, or try a phone hotspot. Test with `nslookup smtp.gmail.com`. |
| *Could not connect to smtp.gmail.com:587* | Check your internet; a firewall, antivirus or school network may block port 587 (try a phone hotspot, or port 465 with `SMTP_SECURE="true"`). |
| *Secure-connection mismatch* | Port 587 needs `SMTP_SECURE` unset or `"false"`; port 465 needs `"true"`. |
| *Missing in .env* | `SMTP_HOST` and `MAIL_FROM` are both required. |

Notes: Gmail allows roughly 500 messages a day, plenty for development and a demo. Never commit `.env` (it is in `.gitignore`); if an App password leaks, delete it in your Google Account and make a new one. If sending ever fails under `npm run dev`, the code is shown on screen as a fallback and the terminal says why; in production a failed send shows "Resend code" instead and never reveals the code. Password-reset requests fall back to the admin-assisted flow.

### Google sign-in

Optional. With both keys set, the **Google** button on `/login` and `/register` works; without them it stays muted and the rest of the app is unaffected.

1. In [Google Cloud Console](https://console.cloud.google.com/) create a project, then **APIs & Services → OAuth consent screen** (External is fine for testing; add your own Google address as a test user).
2. **Credentials → Create credentials → OAuth client ID → Web application.** Under *Authorised redirect URIs* add one entry per place you run LOOP, exactly:
   - `http://localhost:3000/api/auth/callback/google` (use your real port if it differs, e.g. 3001)
   - `https://YOUR-APP.vercel.app/api/auth/callback/google`
3. Put the client ID and secret in `.env` (and in Vercel → Settings → Environment Variables):
   ```
   AUTH_GOOGLE_ID="....apps.googleusercontent.com"
   AUTH_GOOGLE_SECRET="..."
   ```
4. Restart `npm run dev`. `AUTH_URL` must match the address in your browser.

How accounts work: Google must report the email as verified, otherwise sign-in is refused. A **new** email gets its own workspace and becomes its Admin (same as registering). An email that **already exists** (for example a teammate an admin added) signs into that same account and keeps its role and workspace. Google users have no LOOP password; if one is ever wanted, an admin can issue a temporary password from Administration.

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
| `npm run reset-password -- <email>` | Set a new temporary password for an account (recovery when no admin can log in) |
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
- Themes and sentiment come from the seed until AI classification and clustering are built.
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
