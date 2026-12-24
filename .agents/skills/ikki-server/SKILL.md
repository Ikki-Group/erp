---
name: ikki-server
description: "Use for any change in apps/server: a module, slice, route, service, repo, contract, permission, migration, seed, DB reset, cache, transaction or integration test."
---

# Ikki server

Rules live in `docs/server/`. Read only the files your task needs, then work. Code wins over docs; fix a doc that is wrong.

| Task                                                                | Read                             |
| ------------------------------------------------------------------- | -------------------------------- |
| New module, layer, `dependsOn`, cross-module call                   | `docs/server/01-architecture.md` |
| New or changed slice (contract, repo, service, route, module)       | `docs/server/02-slice-anatomy.md` |
| Any server code (types, Zod, Money/Qty, errors, naming)             | `docs/server/03-coding-standards.md` |
| Writes, transactions, audit, cache, stock locking                   | `docs/server/04-transactions-cache.md` |
| Permission, location scope, multi-location operation                | `docs/server/05-authz-rbac.md`   |
| Schema, migration, seed, DB reset                                   | `docs/server/06-database.md`     |
| New or changed route in the OpenAPI spec                            | `docs/server/07-api-docs.md`     |
| Integration or unit test                                            | `docs/server/08-testing.md`      |
| Finishing: new slice, endpoint change, schema change                | `docs/server/99-checklist.md`    |

Domain words: `CONTEXT.md`. Decisions: `docs/adr/`. Golden-path code: `apps/server/src/modules/location/`.

A typical new slice reads 01, 02, 03, 04, 05, then 08 and 99. A bug fix usually needs only 03 and 08.
