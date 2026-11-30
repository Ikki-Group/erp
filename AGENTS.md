# AGENTS.md

Ikki ERP — Bun monorepo. Apps: `apps/server` (Elysia + Drizzle API), `apps/web` (React 19 + Vite + TanStack), `apps/e2e` (Playwright). No `packages/*` exist yet despite the workspace glob.

This file is the single source of truth for conventions and commands. `CLAUDE.md` only routes here. Read the **Server architecture** section below before building server features. Note: several commands (`bun run verify`, `bun run build`, `db:*`) do NOT exist at the repo root — they are per-app.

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

| Task                                                        | Skill               |
| ----------------------------------------------------------- | ------------------- |
| Any `apps/web` UI change (includes mandatory browser check) | `ikki-web-ui`       |
| Component discovery, tables, forms, design system           | `ui-components`     |
| Server module, slice, route, service, repo, contract        | `ikki-server-slice` |
| Drizzle schema, migration, seed, reset                      | `ikki-db-change`    |
| Browser automation, screenshots, UI QA                      | `ego-browser`       |
| Hard bug or regression                                      | `diagnosing-bugs`   |

## Definition of done

1. Server work: `bun run verify` and `bun run test` pass in `apps/server`. Web work: `bun run verify` passes in `apps/web`.
2. The changed path was exercised: UI in a real browser (`ikki-web-ui`), endpoints with one real call.
3. A line is appended to `WORKLOG.md` and committed with the work.

## Git and worklog

- Commit after each completed unit of work, atomic, only your own files; conventional prefix with emoji (see Deploy / CI). Push and deploy only when asked.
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

## Database (from `apps/server`)

- `bun run db:generate --name <descriptive_name>` (from schema changes) → `bun run db:migrate`
- Production migrations run via the compiled `scripts/migrate.ts` (`/app/migrate`, Fly `release_command`) before new machines start.
- DB driver is `pg` (node-postgres pool, `DB_POOL_MAX`). On Neon use the pooled (`-pooler`) endpoint.
- `bun run db:studio`, `bun run db:seed`
- **Destructive scripts are guarded**: reset/seed only run if `NODE_ENV=test` + `DATABASE_URL` contains `test-user`, OR `NODE_ENV=development` + URL contains `dev-user` (`scripts/db-scripts-helper.ts`). Point env at the right DB or they silently no-op.
- **Pre-release: no backward compatibility.** The app is still in research/development; there is no production data to preserve. Breaking API/schema changes are fine. If existing data conflicts with a migration (or migration history diverges), reset the database (`NODE_ENV=development DATABASE_URL=… bun run scripts/db-scripts-helper.ts all` = drop + migrate + seed) instead of writing data-preserving migrations.

## Agent config (omp)

- `.omp/config.yml` — team-wide omp settings (skill filtering, LSP diagnostics on edit). Model roles stay per-user in `~/.omp/agent/config.yml`.
- `.omp/lsp.json` — language servers: `tsgo` (TypeScript 7 `tsc --lsp` from `apps/web`; the root `typescript` is 6.x, which has no `--lsp`), `oxlint --lsp`, `oxfmt --lsp` (format on write). omp only auto-detects servers from cwd, so start omp at the repo root.
- `.agents/rules/*.md` — stream rules that fire only when an edit/command matches (repo `null` returns, npm/eslint). Test with `omp ttsr test --rule <file> ...`. Add a rule for a repeated agent mistake instead of growing this file. Generated files (`routeTree.gen.ts`) are already blocked by omp's built-in `edit.blockAutoGenerated`.

## Secrets (age-encrypted)

Env files and sensitive configs are stored in the repo **encrypted** with [age](https://github.com/FiloSottile/age) — ciphertext (`*.age`) committed, plaintext gitignored. Managed via `scripts/secrets.sh {encrypt|decrypt|status}`. See `secrets/README.md` for setup and workflow. Machine-local scratch (incl. the private key `.local/age.key`) lives in `.local/`, which is fully gitignored — see `.local/README.md`.

## Generated files

- `apps/web/src/routeTree.gen.ts` is TanStack Router generated — never edit by hand.

There is currently **no server→web contract codegen**. `apps/web/src/config/endpoint.ts` is hand-written. DTOs are defined per-slice in the web app.

## Server architecture

Vertical slices under `apps/server/src/modules/<module>/`. A module groups related slices, each slice is a folder of layered files:

- `*.contract.ts` — Zod DTOs (request/response). Compose with spread-shape: `...UserMutationDto.shape`, `...zc.AuditBasic.shape`. Shared primitives come from `@/shared/schema` (`zp`, `zq`, `zc`).
- `*.repo.ts` — Drizzle data access behind an `IXxxRepo` interface. Finders return the DTO or `undefined` (never `null`); `insert`/`update` return an `EntityRef` (`{ id }`) or `undefined`. Every method takes an optional `db?: DbContext` for transactions.
- `*.service.ts` — business logic. Public entry points are `handle*` methods. They check conflicts (`checkConflict`), stamp audit fields (`stampCreate`/`stampUpdate` from `@/shared/audit`), and write through `mutate()` (`@/shared/service/mutate.ts`): it runs the work + audit record in one UoW transaction, then **invalidates cache** after commit. UoW retries on deadlock/serialization failure, so transaction callbacks MUST be re-runnable — no cache/network side effects inside them.
- Simple CRUD slices compose `createCrudRepo` (`@/infra/database/crud.repo.ts`, + `paginate()`), `crudRoutes` (`@/server/crud-route.ts`, standard `/list` `/detail` `/create` `/update` `/remove`) and `defineEntityErrors` (`@/shared/errors/entity-errors.ts`). Complex domains (pos order, inventory, production) stay hand-written. Large append-only lists also expose keyset `/…/cursor` endpoints (`@/infra/database/keyset.ts`).
- Stock: multi-line movements lock balances in `(locationId, materialId)` order (`lockBalances`) to avoid deadlocks. POS order create is idempotent on `externalRef`.
- Authorization is per location (`@/server/plugins/rbac.plugin.ts`). `permission: 'x.y'` requires the permission at the `locationId` named in the query and/or body (else at the `x-location-id` header; no header = global grants only) and resolves an `actor` bound to that permission into the handler. Services MUST call `actor.assertCan(record.locationId)` on records loaded by id, and lists with an optional location filter MUST filter by `inScope(actor.allowedLocations(), table.locationId)` (`@/infra/database`). Multi-location operations assert the acting side in the service (transfers: create/ship at the source, receive at the destination, read from either end). Company-wide writes (roles, users, global assignments) call `actor.assertCan(null)`. Covered by `src/tests/integration/location-access.test.ts`.
- API docs: Scalar at `/openapi` (spec `/openapi/json`, off in production), configured in `@/server/openapi.ts`. **Authorize** logs in through `POST /auth/token` (OAuth2 password grant) and keeps the token; `X-Location-ID` is a security scheme. Every route MUST have `detail.summary` and exactly one tag from `TAG_GROUPS` (instance `tags`, or per-route `detail.tags` when an instance mixes resources); `crudRoutes` takes `tag` + `entity` and writes its own summaries. Add `description` only for non-obvious behaviour; never restate the permission (the RBAC macro appends it). Requests render in Zod input mode, `zRes` envelopes in output mode. Enforced by `src/tests/integration/openapi.test.ts`.
- `*.internal.ts` — module-private helpers, error factories, unique-field lists.
- Module wiring: `*.module.ts`, `*.route.ts` (Elysia), `index.ts` (barrel exporting a `ModuleDescriptor`, registered in `src/app.ts`; `dependsOn` is validated eagerly and layers may only depend downward).

Shared building blocks live in `apps/server/src/shared/` (`auth`, `cache`, `errors`, `http`, `schema`, `uow`, `audit`, ...) and infrastructure in `apps/server/src/infra/` (`database`, `cache`, `redis`, `session`, `audit`). One BentoCache instance (`@/infra/cache`): L1 memory, plus Redis L2 + bus when `REDIS_URL` is set so invalidations reach every machine; use BentoCache tags for grouped invalidation, never in-process key tracking. Postgres errors are mapped centrally (`@/infra/database/pg-errors.ts`: 23505/23503 → 409, 23514 → 422). Audit stamps (`createdBy`/`updatedBy`/`createdAt`/`updatedAt`) are applied through the stamp helpers, not by hand.

## Deploy / CI

- CI (`.github/workflows/ci.yml`) runs server format check, `verify`, migrate+seed, tests and build on PRs and pushes to `dev`/`main`. Server deploys to Fly.io only after CI succeeds on `main` (`deploy-server.yml`, `workflow_run`). Build context is repo root (allowlist `.dockerignore`); Dockerfile/config at `apps/server`. Probes: `/health` (liveness), `/ready` (DB).
- Active dev branch is `dev`; `main` triggers deploys.
- Commit style: conventional prefixes, frequently with emoji (e.g. `✨ feat:`, `🔧 fix:`, `♻️ refactor:`).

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
