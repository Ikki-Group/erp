# 03. Split the stock-deduction flow out of OrderService

## Problem
`OrderService` is 664 lines and depends on LocationService, MaterialService, RecipeService, UomService, inventory API, cache, audit, uow and repo. Stock deduction on completion is mixed with order lifecycle.

## Evidence
- `apps/server/src/modules/pos/order/order.service.ts` (664 lines): imports Location/Material/Recipe/Uom services (lines 18-23); completion calls `deps.inventoryApi.invalidateCache()` at ~567 and ~640.
- `apps/server/src/modules/pos/order/order.deduction.ts` (197 lines): already holds deduction logic, importing `MaterialService`, `RecipeService`, `UomService`, `resolveConversion`, `UomConversionDto`.
- `apps/server/src/modules/pos/order/order.module.ts` wires the four services.

## Scope
1. Introduce one narrow collaborator in `order.deduction.ts`, e.g. `StockDeductor` with a single method used by `OrderService` for completion (and the reverse for void, if the current code has it), that takes `(order lines, locationId, tx)` and returns the movements. Constructor takes Recipe/Material/Uom APIs (typed via barrels after spec 01).
2. `OrderService` receives the deductor through `OrderDeps` and no longer imports or calls `RecipeService`, `MaterialService`, `UomService` directly. Keep `LocationService` only if still needed for non-deduction work.
3. Move helper code from `order.service.ts` into the deductor only if it is used solely by deduction. No renames of public routes, DTOs or DB rows.

Design choice: a class collaborator in the same slice, not a new module. Rationale: ADR 0001 flat-hybrid slices; deduction is POS-specific and a new module would add wiring and an api surface for one caller.

## Acceptance criteria
- Behavior unchanged: all existing `pos/order` tests pass without edits (or with edits limited to constructor wiring).
- `order.service.ts` imports none of Recipe/Material/Uom service types; its dependency count drops by at least 3.
- `order.service.ts` is shorter than today (target under 550 lines; not a hard gate).

## Verification
In `apps/server`: `bun test src/modules/pos/order`, then `bun run verify` and `bun run test`.

## Open questions
- Whether to also split payments/void out of `OrderService`. Not in scope; revisit after this lands.
