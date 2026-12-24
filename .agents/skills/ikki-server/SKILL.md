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

## Hard rules

- Validation is Zod, never TypeBox.
- Smallest correct diff. Pre-release: replace code, never add compat shims.
- Never touch production DBs or deploy unless the owner asks in this conversation. Verify the DB target before any reset or seed; the guarded scripts silently no-op on the wrong DB.
- Never print or commit plaintext secrets. Secrets live encrypted in `fnox.toml`; load skill `ikki-secrets` before touching them.
- Do not claim checks you did not run. Server work is done when `bun run verify` and `bun run test` pass in `apps/server` and the changed endpoint was called once for real.
