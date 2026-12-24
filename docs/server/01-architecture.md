# Architecture

## Layout

```
apps/server/src/
  app.ts            module registry + Elysia composition
  server.ts         process entry (listen)
  db/               Drizzle schema + migrations (see 06-database.md)
  infra/            adapters: database, cache, redis, session, audit, logger, otel, numbering
  shared/           ports and building blocks: auth, audit, cache, errors, http, schema, uow, domain
  server/           HTTP plumbing: plugins (auth, rbac, error, rate-limit), crud-route, openapi
  modules/<name>/   vertical slices (the business code)
  tests/            integration + unit tests
```

- `shared/` holds ports (`CachePort`, `AuditPort`, `UnitOfWork`, `SessionStore`) and pure helpers. `infra/` holds the adapters that implement them. Modules depend on ports, never on adapters, and receive them through `ModuleContext`.
- `server/` is request plumbing. Modules import `crudRoutes` and `rbac` from it; it never imports a module.

## Modules and slices

A module groups related slices under `modules/<name>/`. A simple module is flat (`location`). A larger one has a folder per slice (`inventory/{stock,receiving,transfer,opname}`, `pos/{order,shift,table,voucher}`) plus a module-level `*.module.ts`, `*.route.ts` and `index.ts` that compose them. Slice anatomy: `02-slice-anatomy.md`.

## Layers

Each module declares `layer` (0–3) and `dependsOn` in its `ModuleDescriptor`. `composeModules` (`shared/module/compose.ts`) validates this at startup and throws on an unknown dependency, a cycle, or an upward dependency (a module may only depend on the same or a lower layer).

| Layer | Meaning                                  | Modules today                                                       |
| ----- | ---------------------------------------- | ------------------------------------------------------------------- |
| 0     | Foundations with no business dependencies | `audit`, `company`                                                  |
| 1     | Master data and identity                  | `location`, `uom`, `iam`, `material`, `supplier`, `payment-method`, `menu`, `recipe` |
| 2     | Cross-cutting use of master data          | `auth`, `inventory`                                                 |
| 3     | Transactional flows                       | `pos`, `production`                                                 |

Choose the lowest layer that satisfies your `dependsOn`: one above the highest dependency. Register the descriptor in `ALL_MODULE_DESCRIPTORS` in `src/app.ts`.

## Cross-module access

- A module reaches another only through `deps[name].api` in `create(ctx, deps)`. It never imports the other module's repo, service file or schema internals.
- `api` is a small object of bound service methods plus `service`. Export its type from the owning module's `index.ts` (`LocationApi`) and narrow `deps[...]?.api` with a type guard, as `material.module.ts` does.
- Import another module only through its `index.ts` barrel (types and DTOs). Type-only imports count too: depend on `XApi['service']`, not `x.service.ts`. `bun run check:rules` enforces it (`no-cross-module-deep-import`, empty allowlist).
- Every cross-module dependency must be in `dependsOn`; otherwise `deps` will not contain it.
- No import cycles. `bun run check-deps` (`dpdm`) and `import/no-cycle` enforce this.

## Where logic lives

| Concern                              | Lives in                                       |
| ------------------------------------ | ---------------------------------------------- |
| Request/response shape, validation   | `*.contract.ts` (Zod)                          |
| SQL and row↔DTO mapping              | `*.repo.ts`                                    |
| Rules, conflicts, authorization, audit | `*.service.ts`                               |
| HTTP binding, permission, docs       | `*.route.ts`                                   |
| Money/quantity math, costing         | `shared/domain/` (`Money`, `Qty`, `costing`)   |

Routes stay thin: parse input (Elysia does it), call one `handle*` method, wrap with `res.ok/created/paginated`. No SQL in routes or services; no HTTP concepts in repos.

## Further reading

Decisions behind these rules are in `docs/adr/` (0001 module standard, 0002 transaction atomicity, 0003 money precision, 0004 RBAC, 0005 audit, 0006 stock concurrency). Domain terms: `CONTEXT.md`.
