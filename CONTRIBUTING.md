# Contributing to LOOP

This project is built by a small team on one shared GitHub repository. These rules keep `main` stable and the product safe.

## Branches

| Branch | Purpose |
|---|---|
| `main` | Always deployable. Protected: no direct pushes, merge by reviewed pull request only |
| `develop` | Integration branch; feature branches merge here first |
| `feature/<topic>` | One topic per branch, for example `feature/auth`, `feature/database`, `feature/feedback`, `feature/dashboard`, `feature/ai`, `feature/reports` |
| `fix/<topic>` | Bug fixes |

Suggested GitHub settings for `main`: require a pull request, require **1 approving review**, require the **CI** check to pass, and dismiss stale approvals.

## Commits and pull requests

- Meaningful, present-tense commit messages: `feat(reports): export PDF`, `fix(auth): logout sticks`, `test: cover CSV duplicates`, `docs: …`.
- Keep pull requests small and focused. Fill in the template. Another team member reviews every PR touching auth, permissions, tenant data, AI output handling or migrations.
- **Never commit** `.env` files, API keys, passwords, `node_modules` or build output. If a secret is ever committed, **rotate it immediately**. Deleting the commit is not enough.

## Before you open a PR

```bash
npm run typecheck && npm run lint && npm test && npm run build
```

`npm test` needs a database whose name contains `_test` (see README → Testing). CI runs the same checks.

## Rules that protect users

1. **Every tenant-owned table has `workspaceId`**, and every query on it filters by the caller's `workspaceId`. `workspaceId` comes from the session, never from the request. A static test fails the build if you forget.
2. **New tenant-owned child tables use composite foreign keys** `(parentId, workspaceId)`, like `FeedbackTheme` and `Embedding`, so the database rejects cross-workspace links.
3. **Every API route is wrapped in `withAuth("<permission>", …)`** with the narrowest permission that works. Add new permissions to `src/lib/permissions.ts` and its tests. UI hiding is never the control.
4. **Validate all input with Zod** at the boundary. No `any`.
5. **Raw SQL** belongs in `src/lib/vector.ts` or a service, must include `workspaceId`, and must use tagged templates (never string concatenation).
6. **AI output is untrusted.** Parse it with Zod, and verify it against facts in code before storing or showing it. Never put customer text into the system prompt.
7. **Business logic lives in `src/services`**, not in React components or route handlers.
8. Client components must not import server modules or read `process.env`. A test enforces it.
9. **Anything that spends AI budget or creates accounts must be rate limited**: add a rule in `src/lib/rate-limit-rules.ts` and call `await enforce(RULE, ctx.userId)` at the top of the handler. A test fails if an AI route lacks it.
10. **Forms that collect a password must use `method="post"` and keep their submit button disabled until hydrated** (`useHydrated`). A test enforces it: an early native submission otherwise puts the password in the URL.
11. **Anything that downloads customer text as CSV must go through `toCsv`** so formulas are neutralised.
12. **Do not weaken the CSP.** Never add `'unsafe-inline'` or `'unsafe-eval'` to `script-src`; if something is blocked, fix the cause or extend `src/lib/csp.ts` for a specific origin.

## Tests

- Fix a bug → add a test that fails without the fix.
- New endpoint → tests for 401, 403 (wrong role), cross-workspace 404, and invalid input 400.
- Prefer expected values computed independently (a direct SQL query, a hand calculation) over echoing the code under test.
- Checking a guard really works: temporarily break it and confirm a test fails.

## Database changes

```bash
npm run db:migrate          # creates a migration from schema.prisma changes
```

Never edit a migration that has already been applied anywhere; add a new one. Hand-written SQL (extensions, special indexes) goes in its own migration. Test migrations on a scratch database, and run the drift check from the README.

## Adding a feature checklist

Schema + migration → service → route with `withAuth` → UI → tests (including isolation and permissions) → README/API table if the surface changed.
