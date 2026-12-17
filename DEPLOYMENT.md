# Deploying LOOP

> **Status: these steps have never been run.** LOOP was built and tested in an environment with no access to Vercel, Neon or OpenAI, so nothing here has been verified against the real services. Treat it as a careful checklist, do it on a throwaway project first, and expect to adjust.

## 1. Prerequisites

- A GitHub repository containing this project (see [CONTRIBUTING.md](CONTRIBUTING.md)). `.env` must **not** be committed. It is git-ignored.
- A hosted PostgreSQL with the **pgvector** extension: [Neon](https://neon.tech) or [Supabase](https://supabase.com) (both free tiers work).
- A [Vercel](https://vercel.com) account.
- An AI provider key: a free [Gemini](https://aistudio.google.com/apikey) key (recommended for a demo), OpenAI (paid), or stay on `AI_PROVIDER=mock`. See "AI provider" below.

## 2. Database

1. Create a project and a database (for example `loop`).
2. Copy the **direct (non-pooled)** connection string. Migrations do not work through a connection pooler.
   - Neon: **Connect → turn "Connection pooling" off**. Add `?sslmode=require` if it is missing.
   - Supabase: use the **direct connection** (port 5432), not the transaction pooler.
3. Enable pgvector if the migration cannot (it normally can). In the SQL editor: `CREATE EXTENSION IF NOT EXISTS vector;`
4. Apply migrations **from your own machine**, pointing at the hosted database:

   ```bash
   # macOS / Linux
   DATABASE_URL="postgresql://…" npx prisma migrate deploy
   # Windows PowerShell
   $env:DATABASE_URL="postgresql://…"; npx prisma migrate deploy
   ```

   Expected: all three migrations (`…_init`, `…_search_and_vector_indexes`, `…_rate_limit`) applied, no errors.
5. Optional: verify there is no schema drift (see the README "Database" section).
6. Optional demo data: `DATABASE_URL="…" npm run db:seed`. It resets only the workspace with slug `northwind-demo` and prints the demo logins.

**Pooled connections.** On serverless, many concurrent invocations can exhaust a database's connection limit. If you hit that, use the provider's *pooled* URL for the running app (Neon: add `?pgbouncer=true&connection_limit=1`), and keep the *direct* URL only for running migrations. Prisma's `directUrl` setting is not configured in this schema, so switch the `DATABASE_URL` value when migrating.

## 3. Vercel project

1. **Add New → Project →** import the GitHub repository. Framework preset: **Next.js** (auto-detected). Leave the install command alone: `postinstall` runs `prisma generate`.
2. **Environment Variables** (Production; set Preview separately, see §6):

   | Name | Value |
   |---|---|
   | `DATABASE_URL` | the connection string from §2 |
   | `AUTH_SECRET` | `openssl rand -base64 32` (a new value; never reuse a dev one) |
   | `AI_PROVIDER` | `mock`, `gemini`, `openai` or `anthropic` |
   | `GEMINI_API_KEY` | if `gemini`. Also `GEMINI_MODEL` (keep a `-lite` model on the free tier), `GEMINI_CHAT_RPM`, `GEMINI_TIER` (see `.env.example`) |
   | `OPENAI_API_KEY` / `ANTHROPIC_API_KEY` | only for the provider you use |
   | `EMBEDDING_PROVIDER` | `openai` or `gemini` if `AI_PROVIDER=anthropic` |
   | `CRON_SECRET` | 16+ random characters (see §5) |
   | `AUTH_URL` | only if you use a custom domain and login misbehaves: `https://your-domain` |

3. **Build command:** keep the default (`next build`). Do **not** run migrations inside the build: every preview build would then migrate your database. Run them deliberately, as in §2.
4. Deploy. The first build takes a few minutes.

## 4. Function time limits

The AI routes (`/api/ai/*`, report generation, `/api/cron/classify`) declare `maxDuration = 60` seconds. Check what your Vercel plan allows. If it is lower, requests that do a lot of work may time out. Reduce the batch sizes the UI sends (`limit` on `/api/ai/classify`, 1 to 25) or upgrade. Manual classification of one item and normal pages are quick.

## 4b. AI provider

- **Gemini free (suggested for a demo).** Limits are per project and per model, small, and change without notice; a recent measurement found about 10 to 15 requests a minute and 500 a day on Flash-Lite models, and about 20 a day on regular Flash. Keep a `-lite` chat model. LOOP spaces its requests (`GEMINI_CHAT_RPM`, default 8), classifies in batches of about 4 per request, stops a batch at the first rate limit or after 45 seconds, and leaves anything it did not reach queued. The throttle is per server process: several serverless instances running at once can still exceed a limit, which is why a 429 never counts against an item. Google may use free-tier prompts to improve its products, so **use demo or simulated data only**.
- **OpenAI.** No free tier; prepaid billing. Set a monthly spending limit in the OpenAI dashboard.
- **Verify before relying on it:** with the production variables in a local `.env`, run `npm run ai:check`. It exercises every AI feature with a handful of tiny requests and explains any failure (wrong key, wrong model name, exhausted quota, bad output shape).
- **After switching providers** (for example from the demo seed's mock embeddings): Settings → **Generate missing embeddings**, or Ask LOOP will say the feedback is not indexed.

## 5. Scheduled worker

`vercel.json` calls `GET /api/cron/classify` once a day. Vercel sends `Authorization: Bearer $CRON_SECRET` automatically when a `CRON_SECRET` environment variable exists. Without it the endpoint answers 503 (disabled) and the **Classify now** button still works. The Hobby plan only allows daily crons; check the current limits in Vercel's docs.

## 6. Preview deployments

Give Preview a **separate database** (Neon branches make this cheap) and its own `AUTH_SECRET`. Otherwise a preview of an unreviewed branch can read and write production data.

## 7. Post-deploy checklist

- [ ] `https://your-app/` loads; response headers include `X-Frame-Options: DENY` and `Strict-Transport-Security`, and no `X-Powered-By`.
- [ ] Register a new workspace, land on the dashboard, log out, log back in.
- [ ] Log out really logs out: visit `/dashboard` and you are sent to `/login`.
- [ ] Responses carry a `Content-Security-Policy` header with a nonce, and the browser console shows **no CSP errors** on the landing, login, dashboard, inbox, themes, Ask LOOP and report pages.
- [ ] Rate limiting works: six wrong passwords in a row for a throwaway email show "Too many failed attempts".
- [ ] If seeded: log in as each demo role (admin / analyst / viewer). The viewer has no write controls.
- [ ] Settings → AI shows the provider you expect. With `mock` the "Demo AI" notice appears everywhere.
- [ ] Add a feedback item; it is classified. Import `docs/demo/demo-import.csv`; click **Classify now**.
- [ ] Ask LOOP: ask an on-topic question (cited answer) and a nonsense one (honest refusal).
- [ ] Generate a report and download the PDF.
- [ ] Open Insights and Customers; open an item and check "Similar feedback" appears (after embeddings exist) and that a viewer does not see the reply drafter.
- [ ] In the inbox, filter and use "Export … as CSV"; open the file in Excel or Sheets (accents should display correctly).
- [ ] Optional full browser pass on a **demo** instance (it creates data): `BASE_URL=https://your-demo npm run e2e`.
- [ ] If you switched to a live AI provider: Settings → **Generate missing embeddings**, then re-test Ask LOOP.

## 8. Before real customers (not optional)

1. **Remove or re-password the demo accounts.** Their passwords are public in the README.
2. **Rate limiting relies on `X-Forwarded-For`.** Vercel sets it. On any other host, put LOOP behind a proxy that overwrites it, or clients can forge it to evade the per-address limits.
3. Check the **CSP** on your deployed site (it is verified in Chromium locally). If you add third-party scripts, fonts or images, extend `src/lib/csp.ts`.
4. Password reset and email verification (not implemented), and a real invitation flow.
5. Database **backups / point-in-time recovery** enabled at the provider, and a restore tested.
6. A spending limit on the AI provider account. The in-app limits cap per-user use but are not a billing safeguard.
7. Review the privacy implications of sending customer feedback to the AI provider.

## 9. Rollback

- **App:** in Vercel, promote a previous deployment.
- **Database:** migrations are forward-only. Never edit a migration that has been applied; add a new one. Test destructive changes on a Neon branch first.
- **Secrets:** rotating `AUTH_SECRET` signs everyone out (sessions become invalid), which is the right response to a suspected leak.

## 10. Troubleshooting

| Symptom | Likely cause |
|---|---|
| Build fails on `prisma generate` | Dependency install was skipped or cached incorrectly: clear the Vercel build cache and redeploy |
| `extension "vector" is not available` | Provider lacks pgvector. Enable it in the dashboard or use Neon/Supabase |
| `P1001 Can't reach database` at runtime | Wrong `DATABASE_URL`, missing `sslmode=require`, or an IP allow-list |
| "Too many connections" | Use the pooled URL for the app (§2) |
| Login loops / `UntrustedHost` | Set `AUTH_URL` to the exact public URL; keep `AUTH_SECRET` identical across deployments |
| AI endpoints return 503 `AI_NOT_CONFIGURED` | The provider is named but its key is missing (or Anthropic lacks `EMBEDDING_PROVIDER`) |
| AI calls answer 429 `AI_RATE_LIMITED`, or "Classify now" says the rate limit was reached | The provider's own quota (free tiers are small). Wait, lower `GEMINI_CHAT_RPM`, or use a paid key. Queued items are not lost |
| `HTTP 404 ... model ... not found` in a classification error | Wrong model name. `npm run ai:check` lists the models your key can use |
| Ask LOOP says "not indexed" | Embeddings come from a different model than the active provider. Run **Generate missing embeddings** |
| `/api/cron/classify` answers 503 | `CRON_SECRET` not set (or shorter than 16 characters) |
| Everyone is locked out of login ("Too many failed attempts") | Clients share one address (the proxy is not forwarding `X-Forwarded-For`), or an attack is in progress. Wait 15 minutes, or clear counters: `DELETE FROM "RateLimit";` |
| The page loads but nothing is interactive, with CSP errors in the console | Something is injecting an inline script or loading a third-party resource. Extend `src/lib/csp.ts` deliberately, never with `'unsafe-inline'` for scripts |
