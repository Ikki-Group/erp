# ADR-0019: Post-Commit Side Effects (Outbox vs Best-Effort Invalidation)

**Status:** Proposed
**Date:** 2026-12-24
**Depends on:** ADR-0002 (atomic effects), ADR-0006 (permissive stock), ADR-0018 (DB is the source of truth for sessions and cache)

## Context

ADR-0002 covers effects that must roll back with the write (called inside the UoW with `tx`). It names cache invalidation as "post-commit" but does not say how reliable that step must be, and its event bus (§5) and outbox are not built.

Today, after `uow.run` commits, services call `cache.invalidateStandard(...)` (`shared/service/mutate.ts`, `infra/cache/index.ts`) and `inventoryApi.invalidateCache()` (`pos/order/order.service.ts`, `recipe/recipe.service.ts`, `iam/user/user.service.ts`). If the process dies, or Redis fails, between commit and invalidation, the write is durable but the cache keeps the old value until its TTL expires. Nothing retries the invalidation.

Every cached value is derived from the database, so a stale entry is repairable by re-reading.

## Options

1. **Post-commit invalidation (status quo).** No new tables. Failure window: stale cache until TTL. With Redis, the BentoCache bus propagates invalidation to other machines.
2. **Outbox table + worker.** Write an event row in the same transaction, a poller delivers it and retries. Durable. Needs a table, a poller, idempotent handlers and operational monitoring. This is heavy for one small server whose only post-commit effect is a re-derivable cache.
3. **Invalidate before and after, or shorter TTL.** Mitigates option 1 without new infrastructure. Invalidating before the commit can let a concurrent reader re-cache the old row, so the "after" call remains required; a shorter TTL bounds the stale window at the price of more DB reads.

## Decision (Proposed)

Keep option 1. Make post-commit invalidation best-effort: a failure is logged with the cache key and entity and does not fail the request (the write already committed). TTL is the safety net. Tune TTLs per cache if a stale window proves too long (option 3). Do not build an outbox.

Reasons: the cached data is derived from the DB (ADR-0018), and ADR-0006 already accepts permissive consistency for stock.

Trigger to revisit: a side effect that cannot be re-derived from the database appears, such as email, webhook, notification delivery or a call to an external system.

## Consequences

- No new tables, workers or ops.
- A crash or Redis outage between commit and invalidation leaves stale reads until TTL. This is accepted.
- The code does not yet log invalidation failures in every call site. Making `mutate.ts` and the direct callers best-effort with logging is a follow-up code change, not part of this ADR.
- ADR-0002 §5 stays a design option. Nothing here changes atomic effects inside the UoW.

## Open question

Is an outbox wanted at all, for example for planned notifications or integrations? If yes, say which side effects must survive a crash, and this ADR is replaced by an outbox design. If no, accept this ADR.
