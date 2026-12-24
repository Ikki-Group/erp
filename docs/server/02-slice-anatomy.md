# Slice anatomy

A slice is a folder (or a flat set of files in a small module) of layered files. Reference: `src/modules/location/` (simple CRUD). Larger examples: `iam`, `menu`, `inventory`.

```
location.contract.ts   Zod DTOs
location.internal.ts   errors, unique-field lists, module-private helpers
location.repo.ts       ILocationRepo + createLocationRepo(db)
location.service.ts    LocationService (handle* entry points)
location.route.ts      createLocationRoute(service)
location.module.ts     ModuleDescriptor (layer, dependsOn, create)
index.ts               barrel: descriptor, Api type, DTOs
```

Build in this order: contract, repo, service, route, module, then register in `src/app.ts`.

## `*.contract.ts`

- Zod only. Never TypeBox.
- Compose with spread-shape: `...LocationMutationDto.shape`, `...zc.AuditBasic.shape`. The update DTO is `{ id: zp.id, ...MutationDto.shape }`.
- Input fields use `zc.*` (trimmed). Output fields use `zp.*` (no coercion). Query params use `zq.*` (coerced); filters spread `zq.pagination.shape`.
- Export a Zod const and a same-named type: `export const XDto = ...; export type XDto = z.infer<typeof XDto>`.
- Keep the shared mutation base unexported when only create/update use it.
- Money/quantity fields in DTOs are decimal strings (`zp.decimal`), never numbers (see `03-coding-standards.md`).

## `*.internal.ts`

- Error factories: `{ ...defineEntityErrors('Location', 'LOCATION'), codeExists: () => new ConflictError(...) }`. Codes are `UPPER_SNAKE` prefixed by the entity.
- `defineEntityErrors` gives `notFound`, `createFailed`, `updateFailed`, `deleteFailed`.

## `*.repo.ts`

- Define `IXxxRepo` and `createXxxRepo(baseDb: DbContext)`. Services depend on the interface.
- Finders return the DTO or `undefined`, never `null`. `insert`/`update`/`remove` return an `EntityRef` (`{ id }`) or `undefined`.
- Every method takes an optional trailing `db?: DbContext` (default `baseDb`) so the service can pass a transaction.
- A row→DTO mapper (`toDto`) lives in the repo. DTOs never expose raw rows.
- Simple entities compose `createCrudRepo({ db, table, toDto, softDelete })` (`@/infra/database/crud.repo.ts`), spread it, and override or add methods. It supplies `findById`, `findByIds`, `findMany`, `insert`, `update`, `remove`, and `paginate`.
- Query helpers come from `@/infra/database`: `allOf`, `eqIf`, `searchAcross`, `inScope`, `takeFirst`. Prefer them over hand-built `and(...)` chains.
- Append-only, large lists also expose a keyset `…/cursor` endpoint (`@/infra/database/keyset.ts`).

## `*.service.ts`

- Public entry points are `handle*` methods. Other modules call `getById`/`getByIds`/`getAll`-style read methods.
- Constructor takes a `deps` object (`repo`, `uow`, `cache`, `audit`, plus other modules' services). Build a `MutationScope` once in the constructor.
- Every write goes through `mutate()` (`04-transactions-cache.md`). It returns `{ result: EntityRef, audit: {...} }` from the callback.
- Inside `mutate`: load existing, check conflicts (`assertNoConflict`), call the repo with `tx`, throw the `*Error` factory when the repo returns `undefined`.
- Stamp audit columns by spreading `stampCreate(actor.id)` / `stampUpdate(actor.id)` (`@/shared/audit/stamp.ts`) into the data passed to the repo: `repo.insert({ ...data, ...stampCreate(actor.id) }, tx)`. `createCrudRepo` does not stamp. Reference: `iam/role/role.service.ts`.
- Authorization: call `actor.assertCan(record.locationId)` on records loaded by id (`05-authz-rbac.md`).
- Reads of hot reference data go through `cache.getOrSet*`; see `04-transactions-cache.md`.

## `*.route.ts`

- `export function createXxxRoute(service)` returns an Elysia instance.
- Simple CRUD: `crudRoutes({ prefix, resource, tag, entity, service, schemas })` (`@/server/crud-route.ts`) gives `/list`, `/detail`, `/create`, `/update`, `/remove` with permission `<resource>.read|create|update|delete`. Override `/detail` with `detail: { response, handle }` when the detail DTO differs, or `detail: false` to omit it.
- Slice-specific routes chain onto the returned instance, or use `new Elysia({ prefix, tags: [...] }).use(rbac.as('scoped'))` for hand-written routes.
- Every route declares `permission`, `detail.summary`, and a response schema. Wrap output with `res.ok`, `res.created`, `res.paginated`. Details: `05-authz-rbac.md`, `07-api-docs.md`.

## `*.module.ts` and `index.ts`

```ts
export const locationModule: ModuleDescriptor = {
	name: 'location',
	layer: 1,
	dependsOn: [],
	create(ctx, deps) {
		const service = new LocationService({ repo: createLocationRepo(ctx.db), uow: ctx.uow, cache: ctx.cache, audit: ctx.auditPort })
		const api: LocationApi = { service, getById: service.getById.bind(service), /* … */ }
		return { route: createLocationRoute(service), api }
	},
}
```

- `ctx` supplies `db`, `uow`, `cache`, `cacheClient`, `sessionStore`, `auditPort`. Dependencies arrive as `deps[name].api`.
- Expose only the methods other modules need on `api`.
- `index.ts` exports the descriptor, the `Api` type, and the DTOs other modules consume. Nothing else.
- Add the descriptor to `ALL_MODULE_DESCRIPTORS` in `src/app.ts`. Its layer and `dependsOn` are validated at startup (`01-architecture.md`).

## When not to use `crudRoutes`/`createCrudRepo`

Complex domains stay hand-written: POS order, inventory movements, production. They have state machines, multi-line writes, and cross-module effects that the CRUD helpers would obscure. Copy structure from `inventory/*` or `pos/*` for those.
