# AGENTS.md

Ikki ERP — Bun monorepo. Apps: `apps/server` (Elysia + Drizzle API), `apps/web` (React 19 + Vite + TanStack), `apps/e2e` (Playwright). No `packages/*` exist yet despite the workspace glob.

This file is the single source of truth for conventions and commands. Load skill `ikki-server` before any `apps/server` work. Note: several commands (`bun run verify`, `bun run build`, `db:*`) do NOT exist at the repo root — they are per-app.

## Start here

1. Read the last ~20 entries of `WORKLOG.md`.
2. Load the matching skill from **Skills router** before editing.
3. Domain words: `CONTEXT.md`. Read `DESIGN.md` before any UI work. Web docs: `docs/web/`.

Precedence: this file beats any skill and any global rule. If code and docs disagree, the code wins; fix the doc.

## Hard rules

- Language: reply to the owner in Indonesian. Code, comments, commits and docs are concise English. User-facing UI copy is Indonesian.
- Bun only (`bun add`, `bun run`, `bunx`); never npm/npx/yarn/pnpm. Lint is oxlint, format is oxfmt; never eslint/prettier/jest.
- Smallest correct diff: no drive-by refactors, renames or reformatting outside the task. Pre-release: replace, never add compat shims.
- Elysia/validation is Zod, never TypeBox. Base UI uses the `render` prop, never `asChild`.
- Money and quantities use `Money`/`Qty` value objects (`CONTEXT.md`), never JS `number`.
- No hex/oklch literals in components; semantic tokens only (`DESIGN.md`).
- Never edit `*.gen.ts`. Never print or commit plaintext secrets (`scripts/secrets.sh`).
- Never touch production DBs or deploy unless the owner asks in this conversation. Verify the DB target before any reset.
- Do not claim checks you did not run. Report what ran and what did not.

## Skills router

Load before editing. One procedure per skill; skills point to this file instead of copying it.

| Task                                              | Skill             |
| ------------------------------------------------- | ----------------- |
| Component discovery, tables, forms, design system | `ui-components`   |
| Anything in `apps/server`                         | `ikki-server`     |
| Commit message, branch, push                      | `ikki-git`        |
| Browser automation, screenshots, UI QA            | `ego-browser`     |
| Hard bug or regression                            | `diagnosing-bugs` |

## Definition of done

1. Server work: `bun run verify` and `bun run test` pass in `apps/server`. Web work: `bun run verify` passes in `apps/web`.
2. The changed path was exercised: UI in a real browser (`ego-browser`), endpoints with one real call.
3. A line is appended to `WORKLOG.md`.

## Worklog

- Worklog line: `- YYYY-MM-DD <agent> [<area>]: what changed and why. Open: <follow-up>.` Append at the end only; never rewrite others' entries. Typos and formatting need no entry.

## Toolchain quirks

- Linter is **oxlint**, formatter is **oxfmt** — NOT eslint/prettier. Config: `.oxlintrc.json`, `.oxfmtrc.json`.
- Server lint is type-aware (`oxlint --type-aware`); web/root is not.
- TypeScript uses `allowImportingTsExtensions` + `verbatimModuleSyntax`. Use `import type` for type-only imports.
- Server path aliases (see `apps/server/tsconfig.json`): `@/*` → `apps/server/src/*`, plus `@/db`, `@/infra/*`, `@/shared/*`, `@/modules/*`.

## Commands

Run per-app commands with `bun --filter @ikki/server <script>` or from the app dir.

Root:

- `bun run dev:server` / `bun run dev:web`
- `bun run lint` / `bun run format` / `bun run check` (lint + format:check + knip)
- `bun run test:e2e` (Playwright, needs server + web running)

Server (`apps/server`):

- `bun run verify` — lint + typecheck + knip + check-deps (the real gate; run before finishing server work)
- `bun run typecheck` (`tsc --noEmit`)
- `bun run test` — `NODE_ENV=test bun test --bail --timeout 30000`. Tests live in `src/tests/`. Integration tests need a migrated + seeded DB (`bun run test:db:reset`) and run concurrently (`bunfig.toml`): build fixtures with unique codes (`src/tests/helpers/fixtures.ts`, `uniqueSuffix()`), never assert global counts.
- `bun test src/tests/integration/location.test.ts` — run a single file
- `bun run build` — compiles `dist/server` + `dist/migrate` (+ `dist/migrations`); `bun run start` runs the binary
- `bun run check-deps` — circular dependency check via dpdm

Web (`apps/web`):

- `bun run verify` — lint + typecheck + vitest (the gate; run before finishing web work)
- `bun run test` — vitest
- `bun run typecheck`

## Secrets (age-encrypted)

Env files and sensitive configs are stored in the repo **encrypted** with [age](https://github.com/FiloSottile/age) — ciphertext (`*.age`) committed, plaintext gitignored. Managed via `scripts/secrets.sh {encrypt|decrypt|status}`. See `secrets/README.md` for setup and workflow. Machine-local scratch (incl. the private key `.local/age.key`) lives in `.local/`, which is fully gitignored — see `.local/README.md`.

## Generated files

- `apps/web/src/routeTree.gen.ts` is TanStack Router generated — never edit by hand.

There is currently **no server→web contract codegen**. `apps/web/src/config/endpoint.ts` is hand-written. DTOs are defined per-slice in the web app.

## Server

Architecture, slice anatomy, coding standards, transactions, RBAC, database and testing rules live in `docs/server/`. Load skill `ikki-server`; it routes to the right file. Reset and seed scripts are guarded and silently no-op on the wrong DB; see `docs/server/06-database.md` before running them.

## Deploy / CI

- CI (`.github/workflows/ci.yml`) runs server format check, `verify`, migrate+seed, tests and build on PRs and pushes to `dev`/`main`. Server deploys to Fly.io only after CI succeeds on `main` (`deploy-server.yml`, `workflow_run`). Build context is repo root (allowlist `.dockerignore`); Dockerfile/config at `apps/server`. Probes: `/health` (liveness), `/ready` (DB).
- Active dev branch is `dev`; `main` triggers deploys.

## Agent skills

### Issue tracker

Issues are tracked in GitHub Issues (`Ikki-Group/erp`) via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Default triage vocabulary: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `CONTEXT.md` + `docs/adr/` at the repo root. See `docs/agents/domain.md`.

### UI Components & Design System

Use the `ui-components` skill when building UI features, forms, tables, or ensuring design consistency. It provides component discovery, usage patterns, and critical design rules (e.g., numbers are right-aligned, use cell components in tables).

**Quick links:**

- Live examples: http://localhost:4002/design-system
- Full guide: apps/web/COMPONENT_GUIDE.md
- Skill: .agents/skills/ui-components/SKILL.md
