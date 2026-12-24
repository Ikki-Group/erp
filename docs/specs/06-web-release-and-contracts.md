# 06. Web release and contracts

Items a to c are implemented; d is documentation only.

## Problem
The deployed web bundle may point at localhost, may ship a mock client, and uses a different TypeScript than the root; types are not shared with the server.

## Evidence
- `.github/workflows/deploy-web.yml`, step "Build web app": no `VITE_API_URL`. `apps/web/src/config/constant.ts:2`: `API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:4001'`. WORKLOG 2026-12-24 already flags this.
- `apps/web/src/lib/api/client.ts:3,60`: static `import { createMockClient } from '@/lib/mock/client.ts'`, used under `IS_MOCK_API`. `apps/web/vite.config.ts` has no define or alias for it. A static import is kept in the bundle unless tree-shaking proves `IS_MOCK_API` constant, which it cannot because `API_MODE` is read from `import.meta.env` at build and the fixtures module may have side effects.
- TypeScript pins: root `package.json` `^6.0.3`; `apps/web/package.json` and `apps/server/package.json` both `^7.0.2` (the root is the outlier, not the web alone).
- `packages/` is in root workspaces but empty. Web has its own DTO/api types under `apps/web/src`.

## Scope
### a. VITE_API_URL in the web deploy
In `deploy-web.yml` build step add `env: VITE_API_URL: ${{ vars.VITE_API_URL }}` (a GitHub repository variable; it is public config, not a secret). Document the variable in `docs/release/01-pipeline.md` and `docs/release/02-release-and-rollback.md` (set once in repo settings, must be the server's public https URL). Do not write a real URL. Add a build-step guard: fail if `VITE_API_URL` is empty (`test -n "$VITE_API_URL"`). Do not touch Cloudflare or Fly secrets.

### b. Mock client not shipped
First confirm: `bun run build` in `apps/web` and search `dist/assets` for a distinctive mock string (e.g. a fixture name from `lib/mock/fixtures`). If present, change `client.ts` to load the mock with a dynamic `import()` only when `IS_MOCK_API`, and keep the production path synchronous (e.g. resolve the client once at startup before render in mock mode only). If absent, record the check in the WORKLOG and change nothing.

### c. TypeScript version
Align the root `typescript` to `^7.0.2` (matches both apps) if root `bun run check` and both apps' `typecheck` pass; otherwise document why the root stays on 6 in `docs/web/` or AGENTS toolchain notes. Pick alignment first because two apps already agree.

### d. Shared contracts (documentation only, decision for user)
Write the options and recommendation in this file's section below; implement nothing.
- Option 1, Eden Treaty: web imports `type App` from the server and gets typed routes. Pros: no hand-written DTOs, route and body types stay in sync automatically. Cons: web depends on server source types (bundler/tsc cost, Zod-to-Elysia schema fidelity, ADR 0017 server-authoritative money needs string types preserved), couples build order.
- Option 2, `packages/contracts`: Zod schemas and DTO types move to a workspace package imported by both. Pros: explicit, runtime-validatable, matches the existing Zod-per-slice contracts (`*.contract.ts`). Cons: migration of every contract file, a build/export config for a new package.
- Recommendation: Option 2, starting with one slice (e.g. `location`) as a pilot, because contracts already live in Zod `*.contract.ts` files and Money/Qty string handling needs to be explicit on both sides. Eden is the cheaper start only if routes are not registered by dynamic composition (`shared/module/compose.ts` builds the app dynamically, which weakens inferred `App` types).

## Acceptance criteria
- a: workflow YAML references `vars.VITE_API_URL`, fails fast if empty, docs updated, no real URL committed.
- b: a build artifact check shows the mock marker string absent from `dist` when `VITE_API_MODE` is unset (after the fix if needed); mock mode (`VITE_API_MODE=mock`) still works.
- c: root and apps agree, or a documented reason exists; `bun run typecheck` in web and server, and root `bun run check`, pass.
- d: this section exists; no packages created.

## Verification
Web: `bun run verify`, `bun run build`, grep `dist`. Server: `bun run verify`. Root: `bun run check`. YAML: view the diff; do not trigger the workflow.

## Open questions
- User decision (d): Eden Treaty vs `packages/contracts`.
- What is the production API URL? The owner sets it as repository variable `VITE_API_URL`; this work does not.
