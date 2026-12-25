# Contributing

Facetta is early. Open an issue before starting a large change.

```
bun install
bun run vendor    # downloads agentgateway, verifies its checksum
bun run check     # typecheck
bun test
bun run build
```

- Keep code small and readable. Prefer deleting to adding.
- Facetta's name lives in one constant (`APP_NAME` in `src/server/config.ts`).
- The contract between backend and UI is `src/shared/api.ts`. Change it deliberately and keep changes additive.
- After changing dependencies, run `bun scripts/notices.ts` and commit `NOTICES.md`.
- Never call real model APIs from tests.
- Security issues: see SECURITY.md, not the issue tracker.

By contributing you agree your work is released under the MIT licence.
