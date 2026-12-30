# AGENTS.md

Ikki ERP: Bun monorepo. `apps/server` (Elysia + Drizzle), `apps/web` (React 19 + Vite + TanStack), `apps/e2e` (Playwright). No `packages/*` yet.

`mobile/` (when present) is the POS tablet app, a separate Flutter git repo (`ikki-pos`) ignored by this one. Git commands run inside it act on that repo, its rules are in `mobile/AGENTS.md`, and its checks are Flutter's (`flutter analyze`, `flutter test`), not `bun run check`.

## Start here

1. Read the last ~10 lines of `WORKLOG.md` (`tail -n 10 WORKLOG.md`).
2. Load the matching skill below before editing. Skills live in `.agents/skills/<name>/SKILL.md`. Domain words: `CONTEXT.md`.
3. Other agent sessions may be working in the same tree. `git status` can show changes you did not make; leave them alone (see `ikki-git`).

If code and docs disagree, the code wins; fix the doc. This file beats any skill and global rule.

## Skills

| Task                          | Skill          |
| ----------------------------- | -------------- |
| Anything in `apps/web`        | `ikki-web`     |
| Anything in `apps/server`     | `ikki-server`  |
| Commit, branch, push          | `ikki-git`     |
| Browser testing, UI QA        | `ikki-browser` |
| Playwright, `apps/e2e`        | `ikki-e2e`     |
| Review a diff, branch or PR   | `ikki-review`  |
| Release, deploy, CI, rollback | `ikki-release` |
| Secrets, env values, fnox     | `ikki-secrets` |

Installed public skills (`tdd`, `diagnosing-bugs`, `triage`, `to-spec`, `to-tickets`, `domain-modeling`, `grill-with-docs`, `handoff`, `writing-for-agents`) are in the same folder; use one when its description fits.

Rules live in `DESIGN.md`, `docs/web/`, `docs/server/`, `docs/e2e/`, `docs/release/` and `docs/secrets/`; the skills route to them.

## Hard rules

- Bun only (`bun`, `bunx`), never npm/npx/yarn/pnpm. oxlint and oxfmt, never eslint/prettier/jest.
- Money and quantities use `Money`/`Qty`, never JS `number`. Components use semantic tokens, no color literals.
- Ask before anything destructive, remote or shared: production or deployed databases, deploys, pushes to `main`, secrets stores (Fly, GitHub, fnox production), force-pushes, deletes. Never print secret values.
- Do not claim a check you did not run. Say what ran and what did not.

## Definition of done

1. `bun run verify` passes in the app you changed (`apps/server` also needs `bun run test`).
2. `bun run check` passes at the root. This is the only check for docs, scripts and workflow changes.
3. A line is appended to `WORKLOG.md`: `- YYYY-MM-DD <agent> [<area>]: what and why. Open: <follow-up>.` Append only; typos need no entry.

## Commands

`verify`, `build`, `db:*` exist per app, not at the root.

- Root: `bun run dev:server`, `bun run dev:web`, `bun run lint`, `bun run check` (lint, format, `check:rules`, knip), `bun run test:e2e` (resets the test DB and starts its own server and web).
- Server: `bun run verify`, `bun run test`, `bun test <file>`, `bun run test:db:reset`.
- Web: `bun run verify`.

## Deploy

CI (`.github/workflows/ci.yml`) runs on PRs and pushes to `dev`/`main`. A push to `main` deploys the server (Fly.io) and the web app (Cloudflare Pages) after CI passes. Work on `dev`; see `ikki-release`.

## Issue tracker and triage

Issues and specs are local markdown files in `.scratch/` (gitignored; no GitHub Issues, no `gh issue`). See `docs/agents/issue-tracker.md`. Triage statuses: `docs/agents/triage-labels.md`. Domain docs: `docs/agents/domain.md`.
