# Transactions, audit and cache

Decisions: ADR-0002 (atomic effects), ADR-0005 (audit), ADR-0006 (stock concurrency).

## One write, one transaction

- A write opens exactly one Unit of Work, at the top-level `handle*` method. Nested transactions are not supported (`uow.run` maps to `db.transaction` with no savepoints).
- Anything that must roll back with the write runs inside that transaction and receives its `tx`. That includes cross-module effects: the other module's `Api` method takes a `tx` and never opens its own UoW.
- Every repo method takes `db?: DbContext`; pass `tx` for every call inside the transaction, including reads you will act on.
- Never swallow an error inside the transaction (`try/catch` that logs and continues). Let it throw so the transaction rolls back.

## `mutate()` for standard writes

`mutate(scope, actor, work, options?)` (`@/shared/service/mutate.ts`) runs `work(tx)`, records the audit entry in the same transaction, then invalidates caches after commit.

```ts
return mutate(this.mutation, actor, async (tx) => {
	const existing = await this.deps.repo.findById(id, tx)
	if (!existing) throw LocationError.notFound(id)
	const written = await this.deps.repo.update(id, { ...data, ...stampUpdate(actor.id) }, tx)
	if (!written) throw LocationError.updateFailed(id)
	return {
		result: written,
		audit: { action: 'update', summary: `Updated location "${data.name}"`, oldValues: {…}, newValues: {…} },
	}
})
```

- Build the `MutationScope` once in the constructor: `{ uow, audit, module, entity, invalidate }`.
- `work` returns `{ result: EntityRef, audit }`. `audit.entityId` defaults to `result.id`.
- `audit` carries `action`, a human `summary`, and `oldValues` / `newValues` with only the fields that matter. Never put secrets or password hashes in them.
- Complex flows (POS order, inventory, production) call `uow.run` directly and write the audit entry themselves with `auditPort.record(entry, tx)`. Use `mutate()` whenever the shape fits.

## Transaction callbacks must be re-runnable

`uow.run` retries the whole callback up to 3 times on deadlock or serialization failure (`isRetryablePgError`). So inside the callback:

- No cache writes or invalidation, no network calls, no emails, no logging that implies "done".
- No reliance on mutable state outside the callback that the first attempt already changed.
- Generate ids and timestamps inside the callback or make them idempotent.

Side effects go after the transaction returns. `mutate()` invalidates after commit for you.

## Cache

One BentoCache instance (`@/infra/cache`): L1 memory, plus Redis L2 and a bus when `REDIS_URL` is set, so invalidations reach every machine. L1 holds at most 1000 entries (`maxItems`) and 64 MiB (`maxSize: '64mb'`, summed over the serialized UTF-8 entries; the driver's `maxSize` is bytes, and a bare number means bytes). An entry over 64 MiB is not kept in L1. Use BentoCache tags for grouped invalidation. Never track keys in-process.

Two access styles exist; follow the one the neighbouring slice uses:

| Style          | Where                                   | Read                                                   | Invalidate                          |
| -------------- | --------------------------------------- | ------------------------------------------------------ | ----------------------------------- |
| `CachePort`    | `ctx.cache`, e.g. `location`            | `cache.getOrSet(ns, key, factory)`, `getOrSetOptional` | `cache.invalidate(ns, id)`, `invalidateKeys`, `invalidateTag` |
| `CacheService` | `ctx.cacheClient`, e.g. `role`, `recipe` | `getOrSet({ key, factory })`, `getOrSetWithSkip`       | `invalidateStandard(id?)` (list, count, byId) |

- Keys are `<namespace>:list`, `<namespace>:count`, `<namespace>:byId:<id>`. Keep the namespace equal to the entity name.
- Cache read-mostly reference data (locations, UoM, roles). Do not cache transactional state such as balances inside a write path.
- A cached finder returns `undefined` on a miss: use `getOrSetOptional` / `getOrSetWithSkip` so `undefined` is not stored.
- Invalidate every namespace a write affects, not just its own (a recipe change may stale a material or menu view).
  Example: a modifier-group update or delete reads its assigned item ids inside `work` (before the cascade) and passes `mutate(..., { invalidate })` that clears `modifier-group` standard keys, `modifier-group:detail:<id>` and each `menu-item-detail:byId:<itemId>`.
- Invalidation always runs after commit, never inside the callback.

## Stock rules

- Multi-line stock movements lock balances with `lockBalances(keys, tx)` in `(locationId, materialId)` order to avoid deadlocks. Always lock through that helper, never row by row in caller order.
- Sales may drive stock negative and never fail on low stock (ADR-0006). Transfer-out (ship) still requires enough stock and throws a 409-class domain error. Manual adjustments are unrestricted.
- Opname is snapshot-based and does not block movements.
- POS order create is idempotent on `externalRef`: look it up first and return the existing order.
- "One active X" rules (open shift per cashier, active opname per location) are partial unique indexes in the schema, not application locks.

## Audit

- Every mutation writes an audit entry in the same transaction (ADR-0005). The audit module is read-only over HTTP.
- Audit columns on rows (`createdBy`, `updatedBy`, `createdAt`, `updatedAt`) come from `stampCreate` / `stampUpdate` (`@/shared/audit/stamp.ts`), not hand-set.
