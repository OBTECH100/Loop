## What and why

<!-- One or two sentences. Link the issue or task. -->

## Checklist

- [ ] `npm run typecheck && npm run lint && npm test && npm run build` pass locally
- [ ] New or changed endpoints use `withAuth` with the narrowest permission
- [ ] Tenant data is scoped by `workspaceId` from the session (never from the request)
- [ ] Tests added: 401 / 403 / cross-workspace 404 / invalid input 400, as relevant
- [ ] Schema change has a migration, and no applied migration was edited
- [ ] AI output is validated (Zod) and verified before it is stored or shown
- [ ] No secrets, `.env` files, or personal data committed
- [ ] README / API table updated if the public surface changed
- [ ] Screenshots attached for UI changes (desktop and mobile)

## Notes for the reviewer

<!-- Risks, trade-offs, anything you were unsure about. -->
