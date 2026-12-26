# ADR-0020: Derived Notifications (No Notifications Table)

**Status:** Accepted
**Date:** 2026-12-26
**Depends on:** ADR-0004 (RBAC per location), ADR-0011 (inventory), ADR-0013 (POS), ADR-0019 (post-commit side effects)

## Context

The app shell needs a notifications popover: a short list of things that wait for someone at a location they work at. Every candidate is already a fact in the database:

- stock balances that are negative, out (zero) or low against the material's min stock (the stock status rule, `stockStatusOf`);
- transfers in transit towards a location;
- draft receipts and draft stock counts (opname);
- cashier shifts still open from before today's business day.

Each item has a permission that acts on it (`stock.read`, `transfer.receive`, `receiving.confirm`, `opname.complete`, `shift.close-other`), and a user may hold it at some locations only. In the web's All-locations mode the request names no location, so a route guard on one of these permissions would reject every user without a global grant.

## Options

1. **Derived counts (chosen).** `GET /company/notifications` runs one grouped count per kind over existing tables, scoped per kind with `actor.allowedLocations(permission)` and active locations only. The route uses `permission: 'auth.me'`; the service gates each kind.
2. **Notifications table with writers.** Every service that creates or resolves a waiting state inserts or closes a notification row in its UoW. Gives read/unread state and history, but needs a migration, a writer in five modules, a backfill, and a way to keep rows in sync when the underlying record changes outside the writer (opname completion, stock moving back above min). Two sources of truth for one fact.
3. **Audit-log feed.** Show recent audit entries. No new table, but it lists what happened, not what is waiting, cannot express "stock is low" (no audit entry exists for crossing a threshold), and would show records the user can no longer act on.

## Decision

Option 1. Notifications are a read model in the company module, next to the overview and trends. Each item is `{ kind, locationId, locationName, count }` with `count > 0`, ordered by kind (most urgent first) then location name. An optional `locationId` narrows the result; a location the caller may not act on yields no items, not a 403.

The stock kinds repeat the stock status rule in SQL inside the company module (it is layer 0 and cannot import inventory); the comment there points at `stockStatusOf`.

## Consequences

- No migration, no writers, no backfill. A count is always as fresh as the data it is derived from; it drops to zero the moment the work is done.
- There is no read/unread or dismiss state. A notification disappears only when the underlying record is resolved. The header badge shows the number of waiting items, not "new since last look".
- The web polls the endpoint (volatile freshness tier) instead of receiving a push. Cost is five grouped counts per poll per user, acceptable for a small UMKM deployment.
- Adding a kind means one grouped query and one permission in `notifications.service.ts`, plus copy and a link on the web.
- Trigger to revisit: per-user state (read, snooze), delivery outside the app (email, push), or events that are not a current fact in the database. Those need a table and, per ADR-0019, possibly an outbox.
