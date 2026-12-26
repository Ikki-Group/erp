# Context

Domain and structural glossary for Ikki ERP. This file is a **glossary only** — no implementation details, no specs. When a term is sharpened during design, it is recorded here.

Decisions (the reasoning behind a choice) live in `docs/adr/`, not here.

## Structural terms

| Term                  | Definition                                                                                                                                                                                 |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Module**            | A vertical slice of the backend under `apps/server/src/modules/<module>/`, owning one area of the domain. Presents a small outward surface (its `Api`) and hides its internals.            |
| **Simple module**     | A module for one entity with plain CRUD. Lives as a single flat file set in the module root. Reference: `location`.                                                                        |
| **Complex module**    | A module with sub-entities, a cross-module atomic effect, or a heavy read query. Split into one sub-folder per sub-entity. Reference: `menu`, `iam`.                                       |
| **Service**           | The orchestration object of a module (`XxxService`), exposing `handle*` methods as its public entry points. Coordinates repo, rules, audit, and cache; holds no pure business math itself. |
| **Repo**              | The data-access object of a module (`IXxxRepo` interface + `XxxRepo` class). The only place that touches the database. Every method accepts an optional transaction handle.                |
| **Rules**             | Pure invariants and state-transition guards (`assert*`), free of any I/O — unit-testable without a database.                                                                               |
| **Calculator**        | Pure money/quantity math over value objects, free of `Number(string)`. Required whenever a module does monetary or quantity computation.                                                   |
| **Api**               | A module's only outward surface — the statically-typed set of operations neighbouring modules may call. Modules never reach past it into each other's internals.                           |
| **Module descriptor** | The declarative registration of a module (name, layer, dependencies, wiring), composed into the app by the module registry.                                                                |

## Value & precision terms

| Term          | Definition                                                                                                                                                                             |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Money**     | The value object for a currency amount, backed by exact decimal arithmetic. The only representation of currency in the domain — a JS `number` for money is forbidden.                  |
| **Qty**       | The value object for a quantity or conversion factor, at high precision. The only representation of quantities/factors in the domain.                                                  |
| **Amount**    | A `Money` in its currency role (subtotal, total, price, payment) — persisted at 0 decimal places (IDR has no subunit).                                                                 |
| **Unit cost** | A `Money` in its per-unit-cost role (weighted-average `cost_price`) — persisted at 4 decimal places.                                                                                   |
| **Quantity**  | A `Qty` value — persisted at 6 decimal places.                                                                                                                                         |
| **Boundary**  | The edge where `Money`/`Qty` are constructed (from DB numeric strings or validated input) and serialized back (to numeric strings). Rounding happens only here, never mid-calculation. |

## Access-control terms

| Term                | Definition                                                                                                                                                                                                                                    |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Permission**      | A `<slice>.<action>` string (e.g. `location.read`, `order.void`) required by a route. `<slice>` is the smallest entity; `<action>` is CRUD or a first-class domain verb.                                                                      |
| **Slice**           | The smallest entity a permission scopes to — the module itself for a simple module, a sub-entity for a complex one (`order`, `shift`, `stock`).                                                                                               |
| **Role**            | A named bundle of permissions. System roles (Owner, Manager, Cashier, Warehouse Staff, Accountant) ship by default; custom roles combine any catalog permissions.                                                                             |
| **Assignment**      | A user↔role↔location grant. Location-scoped or global; determines which permissions apply in the active location.                                                                                                                             |
| **Owner**           | The role that bypasses all permission checks. At least one user must hold it; it cannot be restricted.                                                                                                                                        |
| **Active location** | The location context of a request, carried as a `locationId` on each request (not stored server-side); validated per request against the user's access map.                                                                                   |
| **Access map**      | The materialized authorization state for a user: `isOwner`, global permissions, and per-location permission sets. Returned whole by `GET /me`; cached per user; the sole source the per-request auth path reads.                              |
| **Session store**   | The cache-first lookup for sessions (`SessionStore` port — memory-backed by default, Redis-backed when `REDIS_URL` is set); `sessions` in Postgres is the source of truth behind it, enabling per-user session listing/revocation (ADR-0018). |

## Audit terms

| Term             | Definition                                                                                                                                                     |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Actor**        | The authenticated user performing an operation, carrying `id` and `name`. Every mutation records the actor; a blank actor name is never allowed.               |
| **Audit stamp**  | The `created_by`/`updated_by`/`created_at`/`updated_at` columns on a mutable table — the quick "who last touched this".                                        |
| **Audit log**    | The append-only record of every user mutation, with old/new values, written inside the operation's transaction (atomic — never lost).                          |
| **Audit action** | The verb on an audit entry: CRUD (`create`/`update`/`delete`) or a domain verb (`complete`, `void`, `ship`, …), drawn from the same vocabulary as permissions. |

## Concurrency & stock terms

| Term                     | Definition                                                                                                                                                                                                                                |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Permissive stock**     | The principle that a sale never blocks on insufficient stock; a balance may go negative. Negative stock is a restock signal, not an error. (Transfer-out still requires sufficient stock.)                                                |
| **Snapshot opname**      | A stock count that records system quantities at its start and lets sales continue while it runs; variance is computed against the snapshot on completion. Non-blocking.                                                                   |
| **One-active invariant** | A rule that at most one record of a kind is active at once (one open shift per cashier, one active opname per location, one open order per table), enforced by a partial unique index — it blocks impossible state, not normal operation. |
| **Stock status**         | The state of one balance against its material's min stock, computed by the server: `negative` (qty < 0), `out` (qty = 0), `low` (min stock set and qty below it), `ok` otherwise. Disjoint, so the counts add up to all balances.         |
| **Stock value**          | Sum of quantity × cost price over a location's positive balances, rounded to 0 dp. Negative balances add no value.                                                                                                                        |

## Domain terms

Sharpened as each core-operations module is grilled. The AI-generated `docs/product/11-glossary.md` is raw input to press, not yet canonical.

| Term                               | Definition                                                                                                                                                                                                   |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Location**                       | The operational unit everything scopes to. One entity with a `type`; has a unique, immutable `code`. Cannot be deactivated while it holds stock.                                                             |
| **Store**                          | A `Location` of type store — has POS, inventory, and menu. Backend enforces store-only operations (orders, menu).                                                                                            |
| **Warehouse**                      | A `Location` of type warehouse — inventory only, no POS or menu.                                                                                                                                             |
| **Company**                        | The singleton settings record for the whole business (Ikki Group): name, tax rate (single, company-wide), currency (IDR). Only the Owner edits it.                                                           |
| **Document number**                | An immutable, per-location, daily-reset identifier `{PREFIX}-{LOCATION_CODE}-{YYYYMMDD}-{SEQ}` assigned at creation time, generated by an atomic sequence counter.                                           |
| **Material**                       | A raw or semi-finished ingredient in the global catalog, shared across locations. Has one base UoM (the stock source of truth) and optional default display UoMs. Cost is per-location, not on the material. |
| **Assignment** (material→location) | The grant that a material may exist at a location. Required for receiving/transfer (a hard constraint); a POS sale never blocks on a missing assignment.                                                     |
| **Base UoM**                       | The unit a material's stock balance is stored in — the source of truth for quantity.                                                                                                                         |
| **UoM chain**                      | The graph of unit conversions (with factors) that resolves multi-hop conversions (karton→L→ml) purely, within one measurement category.                                                                      |
| **Supplier**                       | A vendor supplying materials; reference data including payment terms and reference per-material prices (actual purchase price may differ).                                                                   |
| **Cost price**                     | The per-location weighted-average unit cost of a material, held on its stock balance (base UoM). Changes only on receiving/transfer-received; holds the last known value even when quantity is negative.     |
| **Weighted average**               | The cost method: on inbound with positive on-hand, blend old and incoming cost by quantity; when on-hand ≤ 0, reset cost to the incoming unit cost.                                                          |
| **HPP**                            | Harga Pokok Penjualan (COGS) for a sold item — the location's cost price applied across the recipe's material usage; uses last known cost when stock is negative.                                            |
| **Stock balance**                  | The current quantity + cost price of a material at a location. Written only through `recordMovement`.                                                                                                        |
| **Stock movement**                 | An immutable ledger row for every stock change (sale, receipt, transfer, adjustment, opname, return). The single source of a stock change's trace.                                                           |
| **Transfer**                       | The two-step movement of stock between locations: ship (out of source, checked) then receive (into destination, permissive); goods in between are in transit, in no balance.                                 |
| **Opname**                         | A snapshot-based physical count: records system quantities at start, lets sales continue, and creates adjustment movements for variances on completion.                                                      |
| **Menu item**                      | A sellable product at a store, per-location, with a base price. Modifiers adjust its price; its active recipe drives stock deduction and HPP.                                                                |
| **Sold out**                       | A menu item temporarily unavailable at the POS, separate from active/inactive: it cannot be added or gain quantity on an order; existing lines stay. Toggled with `item.availability`.                       |
| **Modifier**                       | A per-location customization (group + options) that changes an item's price. In Phase 1 it affects price only, not the recipe/stock.                                                                         |
| **Recipe / BOM**                   | The one active bill of materials for a menu item: the global materials and quantities that produce it. Drives base-recipe deduction and HPP.                                                                 |
| **Price snapshot**                 | The copy of prices (base + modifier adjustments + names) stored on an order line at transaction time, so later menu price changes never alter past orders.                                                   |
| **Order**                          | A customer's purchase at a store: lines + payments, moving open → completed → voided. Completing it atomically deducts stock and increments vouchers. Belongs to a cashier shift.                            |
| **Split bill**                     | Paying one order with multiple payment records (different methods/amounts). Item-level split is backlogged.                                                                                                  |
| **Void**                           | Cancelling an order (full) or a line (partial). If the order was completed, it reverses stock (permissive, cost-neutral) and voucher usage.                                                                  |
| **Cashier shift**                  | A cashier's work session at a location (one open at a time). Every order belongs to a shift; closing reconciles expected vs actual cash.                                                                     |
| **Table**                          | Dine-in seating at a store with a status; holds at most one open order. Orders can move between tables (merge is backlogged).                                                                                |
| **Semi-finished material**         | A material produced internally (not purchased) from other materials, tracked like any material. Restocked via a production order.                                                                            |
| **Production order**               | A record of producing a batch of a semi-finished material: consumes inputs (permissively) and produces output, deriving the output's cost from the inputs — all atomic.                                      |

## Web data-fetching terms

Vocabulary for the `apps/web` data-fetching layer. Decisions (the reasoning) live in `docs/adr/0015`–`0016`.

| Term                         | Definition                                                                                                                                                                                                                                                                                                                                                                                 |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Query-key factory**        | The single canonical builder (`createResourceKeys(feature, resource)`) of TanStack Query keys, producing a structured `[feature, resource, kind, params]` tuple. The only sanctioned way to make a key; prefix structure makes partial-match invalidation unambiguous.                                                                                                                     |
| **Location-scoped endpoint** | A query endpoint whose data belongs to the active location. Its key folds the active `locationId` in as a `{ loc }` segment, so each location's data caches separately (instant switch-back) and a location switch is a natural cache-miss — no blanket invalidation. The folded location is a cache concern; `locationId` is still sent as a server param where the contract requires it. |
| **Freshness tier**           | A named staleness level (`static` / `standard` / `volatile` / `realtime`) an endpoint opts into, instead of a raw `staleTime`. Maps to concrete `staleTime`/`gcTime`/`refetchInterval` in one place, making "how fresh must this be?" an explicit, reviewable choice.                                                                                                                      |
