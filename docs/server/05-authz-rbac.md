# Authorization (RBAC per location)

Decisions: ADR-0004 (RBAC), ADR-0007 (auth/IAM). Code: `server/plugins/rbac.plugin.ts`, `shared/auth/{permission,actor,permissions}.ts`. Tests: `src/tests/integration/location-access.test.ts`, `rbac.test.ts`.

## Model

- A user holds role assignments, each either **global** (`locationId: null`, company-wide) or tied to **one location**.
- A permission string is `<resource>.<action>`. It holds at a location if the user has it globally or at that location. Owners (`isOwner`) pass every check. The `auth.*` utility permissions pass for any authenticated session.
- The active location comes from the request: a `locationId` in the query or body, otherwise the `x-location-id` header. With neither, only global grants apply.

## Adding a permission

1. Add the string to `PERMISSIONS` in `shared/auth/permissions.ts`. IAM role mutations only accept names in that list.
2. Reference it on the route: `permission: 'stock.adjust'`.
3. Seed it into the relevant roles in `scripts/seeds/iam.ts` if a default role should have it.
4. For standard CRUD, `crudRoutes({ resource: 'recipe' })` already requires `recipe.read|create|update|delete`; add the four strings.

## The route guard

`permission: 'x.y'` (macro from `rbac`) does three things:

1. Authenticates the request (`authPlugin`).
2. Checks the permission at every `locationId` the query and/or body name (the header never widens access). If none is named, it checks at the header's location, or globally when there is no header.
3. Resolves an `actor` into the handler context, bound to that permission.

Pass the actor to the service: `service.handleCreate(body, actor)`. Hand-written route groups must `.use(rbac.as('scoped'))`.

The guard only sees locations the request names. Everything below is the service's job.

## What the service must do

| Situation                                              | Required                                                                    |
| ------------------------------------------------------ | --------------------------------------------------------------------------- |
| Record loaded by id that belongs to a location         | `actor.assertCan(record.locationId)` before returning or changing it        |
| List with an optional location filter                  | Filter with `inScope(actor.allowedLocations(), table.locationId)`           |
| Operation that spans locations (transfer)              | Assert the acting side: create/ship at source, receive at destination, read from either end (`inScope(scope, from, to)`) |
| Company-wide write (roles, users, global assignments)  | `actor.assertCan(null)`                                                      |
| Checking a different permission than the route's       | `actor.can(locationId, 'other.permission')`                                 |

- `actor.allowedLocations()` returns `null` for "all locations" and `number[]` otherwise. An empty array matches nothing; `inScope` handles all three.
- Do not trust a `locationId` in the body for a record you load by id. Authorize against the stored record's location.
- A read model that combines several permissions, or must work in the web's All-locations mode (no location named), uses `permission: 'auth.me'` on the route and checks each real permission in the service with `actor.assertCan(locationId, perm)` / `actor.allowedLocations(perm)`. Examples: `GET /company/trends` (`order.read`), `GET /company/notifications` (one permission per kind, ADR-0020).
- Never skip the check because the route guard "already did it".
- Names joined into a document are part of that document. A user who may read a goods receipt (`receiving.read`) or a transfer (`transfer.read`) sees the supplier and location names on it (`supplierName`, `locationName`, `fromLocationName`, `toLocationName`) and the material names on its lines, without `supplier.read`, `location.read` or `material.read`. Owner decision, 2026-12-28. Those permissions still gate the supplier, location and material endpoints themselves.

## Device-authenticated routes (tablets)

A paired tablet calls with `Authorization: Device <token>`, not a user session (ADR-0023 §1). Such routes declare `device: true` from `deviceAuth` (`server/plugins/device-auth.plugin.ts`, before any `.use(rbac)` in the instance) and receive `{ device, location }` (the device's Store). Unknown or replaced credential: 401 `DEVICE_UNAUTHORIZED`; revoked device: 403 `DEVICE_REVOKED`; deactivated Store: 403 `DEVICE_LOCATION_INACTIVE`. Every call touches `last_seen_at`. Scope everything to `device.locationId`; a user acting through the tablet (cashier) is checked per action by the sync routes. `device.read|pair|revoke` are owner grants; `device.kiosk` is owner and manager. `order.review` (owner, manager) marks a flagged order reviewed (`POST /pos/orders/:id/review`, checked at the order's Store) and gates the `flagged_order` notification (ADR-0023 §6, §11).

`POST /pos/sync/push` (`modules/pos/sync/sync.push.ts`) checks every entry in its own unit of work: it locks the device row (`FOR SHARE`; a revoke that commits mid-batch stops it with `DEVICE_REVOKED`), loads the entry's cashier fresh from the database (active user, assignments at the device's Store or global; unknown or deactivated: `SYNC_CASHIER_UNKNOWN`), and asserts the handler's permission at the Store (`PERMISSION_DENIED`, so a removed assignment stops the batch). The cashier is the audit actor. A new entry kind is one `SyncPushKindEnum` value plus one handler with its `permission`; the handler's `prepare` validates the payload and reads cached reference data before the unit of work, and returns the step that runs inside it (so a transaction never waits for a second pool connection). `order.upsert` needs `order.create`, plus `payment.create` when it carries payments and `discount.apply` when a newly stored order carries a manual or line discount (or a revision of an open order changes its order discount or appends a discounted line); every void names its authorizer (`voidedBy`, the cashier or a manager who entered their PIN on the tablet), loaded fresh at the Store and checked for `order.void` (unknown or deactivated: `SYNC_VOIDER_UNKNOWN`), and that user is the void's audit actor; another Store's item, table (on a new order or a move of an open one; a completed or voided order keeps its stored table) or another device's shift is refused (a payment method only when unknown: one disabled at or no longer assigned to the Store is accepted, ADR-0023 §6), and the receipt number must carry the device's own code.

## Active location

- `X-Location-ID` is optional and identifies the active location for audit entries and for routes that name no `locationId`.
- A deactivated location reads as absent for new writes (`LocationService.handleGetById`), but stays openable for admins (`handleGetDetail`).

## Tests required for scoped features

Add a case to `location-access.test.ts` (or a sibling) proving: a user with the permission at location A can act there, and gets 403 for a record at location B. Use `loginAs(SEED_USERS.cashier.username)` and the warehouse user from `tests/helpers/seed.ts`.

## Errors

- 401 unauthenticated, 403 `PERMISSION_DENIED` with `{ required, locationId }` in context, 403 `INVALID_LOCATION` for a non-integer `locationId`.
- Do not return 404 to hide a record the user may not see; use 403 so behaviour matches the rest of the API.
