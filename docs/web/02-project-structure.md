# Project Structure

Folder conventions, feature module layout, and route file organization for `apps/web`.

> **Status:** Matches the current `apps/web`. The tree below shows the main folders, not every file.

## Top-Level Layout

```
apps/web/src/
├── components/
│   ├── ui/            shadcn/Base UI primitives (owned, ~50)
│   ├── reui/          ReUI composites (data-grid, filters, stepper, timeline)
│   ├── shared/        app-level building blocks (EntityListPage, EntityEditorPage, DataCard, confirm, …)
│   ├── data-table/    cell renderers and table helpers
│   ├── ikki/          project wrappers on registry parts (app-shell/, PageHeader, ResourceGrid, EmptyState, KpiStrip, RecordSheet, …); PATCHES.md
│   ├── charts/  brand/
├── config/            endpoint.ts (all API URLs), constant.ts (API_URL, IS_MOCK_API)
├── features/<module>/ business UI and API per module (see below)
├── hooks/             shared hooks (use-mobile, use-page-tabs)
├── lib/
│   ├── api/           fetch client, defineQuery/defineMutation/defineResource, keys, freshness, errors
│   ├── form/          useAppForm, field adapters, useEntityForm, useEntityEditor, lookup fields
│   ├── validation/    shared Zod schemas and response wrappers
│   ├── mock/          in-memory API for VITE_API_MODE=mock
│   └── utils.ts       cn()
├── providers/         auth-provider, location-provider, theme-provider
├── routes/            TanStack Router file routes (+ design-system catalog)
├── main.tsx  router.tsx  routeTree.gen.ts (generated, never edit)  styles.css
```

## Feature Module Structure

Each feature module lives in `src/features/{module}/` and follows this internal layout:

```
features/location/
├── dto/index.ts             ← Zod schemas and types for the server contract (hand-written)
├── api.ts                   ← endpoint definitions (defineResource / defineQuery / defineMutation)
├── use-location-delete.ts   ← feature hooks (use-*.ts) that compose endpoints and workflows
├── components/              ← module-specific UI (location-form.tsx, location-table.tsx, …) and their tests
└── *.ts                     ← pure helpers next to the hook that uses them (e.g. receiving-amounts.ts)
```

### Rules

1. **dto/** holds the web copy of server contracts. There is no codegen; keep them in step with `apps/server` by hand (`docs/server/99-checklist.md`, "Changed endpoint").
2. **api.ts** defines all endpoints for the module using `defineQuery`/`defineMutation`/`defineResource`. This is the single file that knows the HTTP details.
3. Custom hooks (`use-*.ts`) sit beside `api.ts` when they compose several endpoints or a workflow.
4. **components/** holds UI specific to this module. Shared UI goes in `src/components/`.
5. Module-specific transforms and formatters are plain `.ts` files in the feature folder, with a `*.test.ts` next to them.

### Naming

| Item           | Convention               | Example                    |
| -------------- | ------------------------ | -------------------------- |
| Feature folder | kebab-case (module name) | `features/payment-method/` |
| DTO file       | `{entity}.dto.ts`        | `material.dto.ts`          |
| Component file | kebab-case               | `material-form.tsx`        |
| API file       | always `api.ts`          | `features/material/api.ts` |
| Hook file      | `use-{name}.ts`          | `use-stock-alerts.ts`      |

## Route File Organization

Routes use TanStack Router's file-based convention. Route files are **thin** — they define the route config, optional loaders, and render a page component (inline for simple pages, imported from features for complex ones).

```
routes/
├── __root.tsx                       ← root layout (providers, devtools)
├── _auth/
│   ├── route.tsx                     ← pathless layout: public auth shell
│   └── login.tsx                     ← /login
└── _authenticated/
    ├── route.tsx                     ← layout: auth guard + app shell
    ├── index.tsx                    ← dashboard
    ├── settings/
    │   ├── company.tsx
    │   ├── users.tsx
    │   └── roles.tsx
    ├── master/
    │   ├── locations.tsx
    │   ├── materials.tsx
    │   ├── uom.tsx
    │   ├── suppliers.tsx
    │   ├── menu.tsx
    │   ├── recipes.tsx
    │   └── payment-methods.tsx
    ├── pos/
    │   ├── orders.tsx
    │   ├── tables.tsx
    │   ├── shifts.tsx
    │   └── vouchers.tsx
    └── inventory/
        ├── stock.tsx
        ├── transfers.tsx
        ├── receiving.tsx
        └── opname.tsx
```

### Route File Thickness

- **Simple pages** (CRUD list + detail): inline page component in the route file. No separate feature component needed.
- **Complex pages** (POS order creation, multi-step forms, dashboards): route file imports the page component from `features/{module}/components/`.

```tsx
// Simple — inline
export const Route = createFileRoute('/_authenticated/master/locations')({
	component: LocationsPage,
})

function LocationsPage() {
	// small enough to live here
}
```

```tsx
// Complex — import from feature
import { PosOrderPage } from '@/features/pos/components/pos-order-page'

export const Route = createFileRoute('/_authenticated/pos/orders')({
	component: PosOrderPage,
})
```

## Module Scope Classification

Routes are organized by whether they are global or location-sensitive:

| Route Group              | Location-Sensitive? | Notes                           |
| ------------------------ | ------------------- | ------------------------------- |
| `settings/*`             | No                  | Company, IAM are global         |
| `master/locations`       | No                  | Managing locations themselves   |
| `master/uom`             | No                  | Global conversion system        |
| `master/materials`       | Partial             | List global, assignment per-loc |
| `master/suppliers`       | No                  | Suppliers serve all locations   |
| `master/menu`            | **Yes**             | Menus are per-location          |
| `master/recipes`         | **Yes**             | Tied to location menus          |
| `master/payment-methods` | **Yes**             | Per-location config             |
| `pos/*`                  | **Yes**             | All POS ops are per-location    |
| `inventory/*`            | **Yes**             | Stock is per-location           |

Location-sensitive pages read the active location from `useLocationContext()`. The header `X-Location-ID` and the `{ loc }` query-key segment do the scoping; the URL carries no location parameter.

## Shared Directories

See the tree above. Rules:

- `components/ui` and `components/reui` are primitives and composites. Extend them in place; do not fork one into a route file.
- `components/shared` holds app-level templates and building blocks used by several features.
- Feature-specific UI stays in `features/<module>/components/`.
- `config/endpoint.ts` is the only place API URLs are written. Features reference it.

## Import Aliases

| Alias | Resolves to     |
| ----- | --------------- |
| `@/`  | `apps/web/src/` |

Use `@/` for all imports. Never relative paths beyond the current feature module.

---

**Next:** [03-api-layer.md](./03-api-layer.md) — HTTP client and endpoint factory patterns.
