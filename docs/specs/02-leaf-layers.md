# 02. server/ and shared/ as leaf layers

## Problem
`server/` and `shared/` should not depend on `modules/`, and `infra/numbering` should not reach a global DB singleton. Both break dependency direction and make the code harder to test.

## Evidence
- `apps/server/src/server/plugins/auth.plugin.ts` imports `SessionRepo` from `@/modules/auth/session/session.repo.ts`, builds `new SessionRepo(db)` at module scope, and uses `findById` and `touchLastSeen` in `resolveSession` / `touchLastSeen`.
- `apps/server/src/shared/auth/session.port.ts` defines `SessionStore` (`get/create/delete/deleteAllForUser`) with no DB fallback. The plugin does cache lookup then DB fallback (ADR 0018: DB is the source of truth).
- `apps/server/src/infra/numbering/index.ts` imports `db` from `@/infra/database/index.ts` and `GenerateNumberInput.database?: DbContext` defaults to it.
- Callers of `generateNumber`: `modules/pos/order/order.service.ts:144`, `modules/inventory/opname/opname.service.ts:83`, `transfer/transfer.service.ts:88`, `receiving/receiving.service.ts:87`, `modules/production/production.service.ts:277`.
- `ModuleContext` in `apps/server/src/shared/module/registry.ts` currently has `db, uow, cache, cacheClient, sessionStore, auditPort`.

## Scope
### A. Session lookup behind a port
Design: add a second port in `shared/auth/session.port.ts`, `SessionLookup { findById(id): Promise<SessionData | undefined>; touchLastSeen(id): Promise<void> }`, and give the auth plugin a factory taking `{ sessionStore, sessionLookup }`. `app.ts` (composition root) builds `SessionRepo` and passes it in. Rationale: `SessionStore` is a cache port (memory/Redis); the DB fallback is a different responsibility, so widening `SessionStore` would force the memory and Redis adapters to know about the DB. `SessionRepo` is only constructed in the composition root, so `server/` imports nothing from `modules/`.
- Remove the `@/modules/...` import and module-scope `new SessionRepo(db)` from `auth.plugin.ts`.

### B. NumberingPort
- Add `NumberingPort { generate(input: GenerateNumberInput, db: DbContext): Promise<string> }` in `shared/` (e.g. `shared/numbering/numbering.port.ts`). `db` (the active transaction) is a required argument; remove `database?` and the `db` import from `infra/numbering/index.ts`.
- Add `numbering: NumberingPort` to `ModuleContext`; wire the infra implementation where `ModuleContext` is built (`app.ts`, and the test harness in `tests/`).
- Update the five callers to use `ctx.numbering` passed through module deps, passing their `tx`.

## Acceptance criteria
- `grep -rn "@/modules" apps/server/src/server apps/server/src/shared apps/server/src/infra` returns nothing (tests excluded).
- `infra/numbering` has no import of `infra/database/index.ts` default `db`.
- Numbering still gives the same format (`PREFIX-LOC-YYYYMMDD-NNN`) and is transaction-scoped; numbers are unique under concurrent creates in existing tests.
- Auth plugin tests (session cache miss falls back to DB, touch throttle) unchanged and green.
- Add a `check-rules` rule banning `@/modules` imports under `server/`, `shared/`, `infra/` (empty allowlist).

## Verification
In `apps/server`: `bun run verify` and `bun run test`; root `bun run check:rules`.

## Open questions
- None blocking. Execute after spec 01, since both touch module wiring.
