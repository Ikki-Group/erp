# AGENTS.md

Ikki ERP: Bun monorepo. `apps/server` (Elysia + Drizzle), `apps/web` (React 19 + Vite + TanStack), `apps/e2e` (Playwright). No `packages/*` yet.

## Start here

1. Read the last ~20 lines of `WORKLOG.md`.
2. Load the matching skill below before editing. Domain words: `CONTEXT.md`.

If code and docs disagree, the code wins; fix the doc. This file beats any skill and global rule.

## Skills

| Task                          | Skill             |
| ----------------------------- | ----------------- |
| Anything in `apps/web`        | `ikki-web`        |
| Anything in `apps/server`     | `ikki-server`     |
| Commit, branch, push          | `ikki-git`        |
| Browser automation, UI QA     | `ego-browser`     |
| Playwright, `apps/e2e`        | `ikki-e2e`        |
| Review a diff, branch or PR   | `ikki-review`     |
| Release, deploy, CI, rollback | `ikki-release`    |
| Hard bug or regression        | `diagnosing-bugs` |

Rules live in `DESIGN.md`, `docs/web/`, `docs/server/`, `docs/e2e/` and `docs/release/`; the skills route to them.

## Hard rules

- Reply to the owner in Indonesian. Code, comments, commits and docs: concise English. UI copy: Indonesian.
- Bun only (`bun`, `bunx`), never npm/npx/yarn/pnpm. oxlint and oxfmt, never eslint/prettier/jest.
- Smallest correct diff. Pre-release: replace code, never add compat shims.
- Validation is Zod, never TypeBox. Base UI uses `render`, never `asChild`.
- Money and quantities use `Money`/`Qty`, never JS `number`. Components use semantic tokens, no color literals.
- Never edit `*.gen.ts`. Never print or commit plaintext secrets (`scripts/secrets.sh`, age-encrypted).
- Never touch production DBs or deploy unless the owner asks in this conversation. Verify the DB target before any reset.
- Do not claim checks you did not run.

## Definition of done

1. `bun run verify` passes in the app you changed (`apps/server` also needs `bun run test`).
2. The changed path ran for real: UI in a browser, endpoints with one call.
3. A line is appended to `WORKLOG.md`: `- YYYY-MM-DD <agent> [<area>]: what and why. Open: <follow-up>.` Append only; typos need no entry.

## Commands

`verify`, `build`, `db:*` exist per app, not at the root.

- Root: `bun run dev:server`, `bun run dev:web`, `bun run lint`, `bun run check` (lint, format, `check:rules`, knip), `bun run test:e2e` (resets the test DB and starts its own server and web).
- Server: `bun run verify`, `bun run test`, `bun test <file>`, `bun run test:db:reset`.
- Web: `bun run verify`.

## Deploy

CI (`.github/workflows/ci.yml`) runs on PRs and pushes to `dev`/`main`. Pushes to `main` deploy the server to Fly.io after CI passes. Work on `dev`.

## Agent skills config

Issues: GitHub (`Ikki-Group/erp`) via `gh`, see `docs/agents/issue-tracker.md`. Triage labels: `docs/agents/triage-labels.md`. Domain docs: `docs/agents/domain.md`.
