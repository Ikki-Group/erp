# 04. ADR: post-commit side effects (documentation only)

## Problem
After a transaction commits, services call `cache.invalidateStandard(...)` and `inventoryApi.invalidateCache()`. If the process dies or Redis fails between commit and invalidation, caches stay stale until TTL. There is no outbox or event mechanism. ADR 0002 covers atomic effects inside a transaction but not post-commit ones.

## Evidence
- `apps/server/src/shared/service/mutate.ts:65`: `target.invalidateStandard(result.id)` after the mutation.
- `apps/server/src/infra/cache/index.ts:78`: `invalidateStandard`.
- Direct calls: `modules/pos/order/order.service.ts` (lines ~203, 315, 381, 434, 493, 567, 570, 640), `modules/recipe/recipe.service.ts` (158, 213, 240), `modules/iam/user/user.service.ts` (108-288).
- `docs/adr/0002-transaction-atomic-effects.md`, `docs/server/04-transactions-cache.md`.

## Scope
Write one ADR, `docs/adr/0019-post-commit-side-effects.md`, following the format in `docs/adr/README.md` (check its table and existing ADR headings first) and add it to the README index. The ADR is written in phase 2; this spec only defines its content. Do not build an outbox.

The ADR compares:
1. **Post-commit invalidation (status quo)**: cheap, no new tables; failure window is stale cache until TTL; BentoCache with Redis bus gives cross-machine invalidation.
2. **Outbox table + worker**: durable and retryable; needs a table, a poller, idempotent handlers, and ops for a small UMKM app with one server.
3. **Invalidate-before-and-after or short TTL**: mitigation of (1) without new infrastructure.

Recommendation (to record): keep post-commit invalidation, make it best-effort with logging on failure, and rely on TTL as the safety net, because the cached data is derived from the DB (source of truth, ADR 0018) and ADR 0006 already accepts permissive consistency for stock. Revisit an outbox when a side effect that cannot be re-derived appears (email, webhook, external system).

## Acceptance criteria
- ADR file exists with Context, Options, Decision (Proposed), Consequences, and an "Open question" naming the user decision: is an outbox wanted at all.
- README index updated; no code changed.

## Verification
Read-through against `docs/adr/README.md` format; `bun run check` (format check on markdown, if applicable).

## Open questions
- User decision: is an outbox wanted at all (for example for future notifications or integrations)?
