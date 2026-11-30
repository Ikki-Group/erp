---
name: ikki-server-slice
description: Use when adding or changing a server module, slice, route, service, repo or contract in apps/server (new entity, CRUD, endpoint, permission).
---
# Ikki server slice
The architecture rules are in `AGENTS.md` > Server architecture and `CONTEXT.md`. Do not restate them; follow them.
## Steps
1. Read the last ~20 lines of `WORKLOG.md`. Pick the reference: simple CRUD = `location`; complex = `menu`, `iam`.
2. Contract first (`*.contract.ts`, Zod, `@/shared/schema`), then repo (`IXxxRepo`, finders return DTO or `undefined`), then service (`handle*`, `mutate()`, `stampCreate/Update`, `actor.assertCan`), then route (`crudRoutes` or hand-written) and `index.ts` descriptor registered in `src/app.ts`.
3. Route: `permission: 'x.y'`, `detail.summary`, exactly one tag from `TAG_GROUPS`. Lists with an optional location filter use `inScope(...)`.
4. Schema change: use skill `ikki-db-change`.
5. Tests in `src/tests/` with `uniqueSuffix()` fixtures; never assert global counts. Add a location-access case when scope applies.
## Done when
- `bun run verify` and `bun run test` pass in `apps/server`; the changed endpoint was called once (Scalar `/openapi` or curl with a seed token).
- If the web needs it, the hand-written DTO/endpoint in `apps/web` is updated.
- `WORKLOG.md` line appended and committed with the work.
