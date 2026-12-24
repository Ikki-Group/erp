# Server docs (`apps/server`)

Rules for building the Elysia + Drizzle API. Each file answers one question and stands alone. Load the one that matches your task; the `ikki-server` skill routes you here.

When code and a doc disagree, the code wins — fix the doc (`AGENTS.md` precedence rule).

| File                       | Read it when you are …                                               |
| -------------------------- | ------------------------------------------------------------------- |
| `01-architecture.md`       | placing a module, setting its layer, or wiring `dependsOn`          |
| `02-slice-anatomy.md`      | adding or changing a slice (contract, repo, service, route, module) |
| `03-coding-standards.md`   | writing any server code (types, Zod, Money/Qty, naming, imports)    |
| `04-transactions-cache.md` | writing a mutation, a transaction, or cache invalidation            |
| `05-authz-rbac.md`         | adding a permission, a location filter, or a multi-location op      |
| `06-database.md`           | changing schema, writing a migration, seeding, or resetting a DB    |
| `07-api-docs.md`           | adding a route to the OpenAPI spec (tags, summaries)                |
| `08-testing.md`            | writing an integration test                                         |
| `99-checklist.md`          | finishing a new slice or an endpoint change                         |

Golden-path reference: the `location` slice (`src/modules/location/`) — simple CRUD. Complex references: `iam`, `menu`, `inventory`.
