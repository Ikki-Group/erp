# 07. Smaller cleanups

## Problem
Three small gaps: `Number(` usage versus the Money/Qty rule, missing audit stamps in some CRUD services, and a stale CONTEXT.md title.

## Evidence
### a. Number( / parseFloat(
`grep -rnE "Number\(|parseFloat\(" apps/server/src/modules apps/server/src/shared` (non-test) matches 11 lines. Nine are the substring `...ByLocationAndNumber(` / `generateNumber(` (`pos/table/table.repo.ts`, `table.service.ts`, `inventory/*/…service.ts`, `production.service.ts`, `pos/order/order.service.ts`): not conversions. Two are real calls:
- `modules/iam/assignment/assignment.repo.ts:149`: `Number(result?.count ?? 0)` on a SQL count (an integer row count, not money or qty: legitimate).
- `shared/auth/permission.ts:51`: `Number(locationId)` parsing an object key into an id (an integer id: legitimate).
Neither is a Money/Qty violation. Re-run the grep at execution time since code may have moved.

### b. createdBy/updatedBy stamping
`stampCreate`/`stampUpdate` are used in location, iam role/user, recipe, supplier, material, uom, menu item/category/modifier, payment-method, voucher, inventory opname/transfer/receiving, production, pos order. Services with no `stampCreate` at all:
- CRUD candidates: `modules/company/company.service.ts`, `modules/pos/table/table.service.ts`, `modules/pos/shift/shift.service.ts`.
- Probably out of scope (not plain CRUD or no audit columns): `auth.service.ts`, `audit.service.ts`, `inventory/stock/stock.service.ts`, `iam/composed`, `menu/composed`, `menu/assignment`, `iam/assignment`, `company/overview`.
Pattern: `modules/location/location.service.ts` and `modules/iam/role/role.service.ts` (WORKLOG 2026-12-24 "LocationService now stamps ...").

### c. CONTEXT.md
`CONTEXT.md:3` says "for the Ikki ERP backend redesign". `docs/adr/README.md:3` repeats the phrase.

## Scope
- a: add a one-line comment (`// integer row count, not Money/Qty`; `// integer id from object key`) at the two sites. Fix nothing else unless the re-run finds a conversion on money or quantity.
- b: for each candidate, check the table has `createdBy`/`updatedBy` columns (`apps/server/src/db/schema`). Where it does, apply `stampCreate`/`stampUpdate` the way `location.service.ts` does, including `remove` if it soft-deletes. Where the table lacks the columns, skip and list it. Do not add migrations in this spec; if a table needs columns, record it as an open question.
- c: change the CONTEXT.md title/intro to "Ikki ERP" (domain glossary); leave the ADR README wording unless the same edit is trivial.

## Acceptance criteria
- a: both sites annotated; no new `Number(` on money/qty.
- b: for each stamped service, a new integration test creates then updates a row and asserts `createdBy`/`updatedBy` equal the acting user, and fails when the stamp is removed.
- c: CONTEXT.md no longer says "backend redesign".

## Verification
In `apps/server`: `bun test <new test files>`, `bun run verify`, `bun run test`. Root `bun run check`.

## Open questions
- Do `company`, `pos_tables` and `pos_shifts` tables have audit columns? If not, should a migration add them?
