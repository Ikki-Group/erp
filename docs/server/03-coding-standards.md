# Coding standards

Only rules that tools do not enforce. `oxlint --type-aware`, `tsc`, `knip` and `dpdm` (all in `bun run verify`) already catch formatting, unused code, import cycles and type errors; do not restate them in reviews.

## Language and tooling

- Bun only: `bun add`, `bun run`, `bunx`. Never npm, npx, yarn, pnpm.
- Lint is oxlint, format is oxfmt. Never eslint, prettier, jest.
- Validation is Zod. Never TypeBox (`elysia-no-typebox`).
- Comments, identifiers, commit messages: concise English. Comment the why, not the what.

## TypeScript

- Strict config: `exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`, `verbatimModuleSyntax`. Use `import type` for type-only imports and keep the `.ts` extension in relative imports.
- No type assertions (`as`). `typescript/no-unsafe-type-assertion` is an error. When one is unavoidable, add `// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- <reason>` as the code does (`crud.repo.ts`, `rbac.plugin.ts`).
- Prefer `undefined` over `null` for "absent" in TypeScript. `null` appears only where the DB/DTO models a nullable column.
- Path aliases: `@/db`, `@/infra/*`, `@/shared/*`, `@/modules/*`, `@/*`. Inside a slice use relative imports (`./location.contract.ts`).
- Export a Zod schema and its inferred type under the same name.

## Money and quantity

- Never a JS `number` for money or quantity. Use `Money` and `Qty` (`@/shared/domain/money.ts`, `qty.ts`), backed by `decimal.js`.
- `decimal.js` is imported only inside the `Money`/`Qty` implementations.
- No `Number(string)` for amounts. Do the math with the value objects, in `shared/domain/` calculators, not inline in services.
- Persisted precision (see `CONTEXT.md`): Amount 0 dp, Unit cost 4 dp (`numeric(18,4)`), Quantity 6 dp (`numeric(18,6)`).
- On the wire, money and quantity are decimal strings (`zp.decimal`), not numbers.
- Server computes totals; the client never supplies a trusted total (ADR-0017).

## Data access

- Repos return the DTO or `undefined`, never `null`. Writes return an `EntityRef` or `undefined`.
- Every repo method accepts an optional `db?: DbContext`; the service passes the `tx` when inside `mutate()`.
- Parameterized queries only (Drizzle builders and `sql` tagged templates). Never concatenate input into SQL.
- Lists are paginated (`zq.pagination`, `crud.paginate`) and capped at `limit` 100. Large append-only lists add a keyset `/cursor` endpoint.
- Postgres errors map centrally (`@/infra/database/pg-errors.ts`): 23505 and 23503 become 409, 23514 becomes 422. Do not catch and re-map them per slice, except to give a unique violation a domain code.

## Errors

- Throw `HttpError` subclasses (`NotFoundError`, `ConflictError`, `ForbiddenError`, `UnprocessableEntityError`, …) from `@/shared/errors/http-error.ts`. Each carries a stable `code`.
- Codes are `UPPER_SNAKE`, prefixed by the entity: `LOCATION_CODE_EXISTS`. Build them in `*.internal.ts` factories, never inline in services.
- Throw in services and repos' `assertNoConflict`. Routes do not catch; `errorPlugin` renders the response.
- 404 for a missing record, 409 for a conflict, 422 for a business-rule violation, 403 for authorization.

## Naming

- Files: `<slice>.<role>.ts` (`location.service.ts`). Slice folders and files are lower-case, kebab for multi-word (`payment-method`).
- Types: `XxxDto`, `XxxCreateDto`, `XxxUpdateDto`, `XxxFilterDto`, `IXxxRepo`, `XxxService`, `XxxApi`. Factories: `createXxxRepo`, `createXxxRoute`.
- Service entry points: `handleList`, `handleGetById`, `handleCreate`, `handleUpdate`, `handleDelete`, then verbs for state changes (`handleConfirm`, `handleShip`, …).
- Permission strings: `<resource>.<action>` (`location.read`, `stock.adjust`). Register in `shared/auth/permissions.ts`.
- DB: `snake_case` columns, plural table names, the schema file named after the domain (`core.ts`, `inventory.ts`).

## Pre-release policy

The app has no production data. Replace code instead of adding compatibility shims. Breaking API or schema changes are fine. Do not write data-preserving migrations; reset the DB (`06-database.md`).

## Scope discipline

Smallest correct diff. No drive-by refactors, renames, or reformatting outside the task. No new dependency if the standard library or an installed package covers it. No abstraction nobody asked for.
