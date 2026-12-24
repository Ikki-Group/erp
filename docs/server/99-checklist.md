# Checklists

Tick through the one that matches. Details live in the numbered docs.

## New slice

- [ ] Reference chosen: `location` (CRUD), `iam` / `menu` (richer), `inventory` / `pos` (complex). Domain terms checked in `CONTEXT.md`.
- [ ] Schema in `src/db/schema/<domain>.ts` and migration generated and read (`06-database.md`).
- [ ] Contract: Zod, spread-shape, `zp`/`zc`/`zq`, money as decimal strings (`02`, `03`).
- [ ] `*.internal.ts` error factories with `UPPER_SNAKE` codes.
- [ ] Repo: `IXxxRepo`, finders return DTO or `undefined`, optional `db?: DbContext` everywhere.
- [ ] Service: `handle*` methods, writes via `mutate()`, `stampCreate`/`stampUpdate`, conflicts checked inside the transaction, no side effects in the callback (`04`).
- [ ] Authorization: permission strings added to `shared/auth/permissions.ts`; `actor.assertCan(record.locationId)` on id loads; `inScope` on lists with a location filter (`05`).
- [ ] Route: `permission`, `detail.summary`, one tag from `TAG_GROUPS` (new tag added if needed), `zRes` response (`07`).
- [ ] Module descriptor: correct `layer` and `dependsOn`; `index.ts` barrel; registered in `src/app.ts` (`01`).
- [ ] Seeds updated if a role should get the new permissions or the slice needs seed rows.
- [ ] Tests: happy path, main failures, location-access case when scoped, unique fixtures (`08`).

## Changed endpoint

- [ ] Contract, repo mapper, and service updated together; no compat shim (pre-release).
- [ ] Permission and location scoping unchanged or deliberately updated, with a test.
- [ ] OpenAPI summary and tag still correct; `openapi.test.ts` passes.
- [ ] Web consumer updated: `apps/web/src/config/endpoint.ts` and the per-slice DTOs are hand-written, there is no codegen.
- [ ] Affected cache namespaces invalidated after commit.

## Schema change

- [ ] Migration generated with a descriptive name, SQL read, hand-fixed if needed.
- [ ] Seeds and test DB reset (`bun run test:db:reset`).
- [ ] DB target verified before any reset (`NODE_ENV`, `DATABASE_URL`).

## Done

- [ ] `bun run verify` and `bun run test` pass in `apps/server`, and `bun run check:rules` at the root (bans TypeBox).
- [ ] The changed path was called once for real.
- [ ] One line appended to `WORKLOG.md`.
- [ ] Committed per the `ikki-git` skill.
- [ ] Anything not run is reported as not run.
