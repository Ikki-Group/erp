---
name: ikki-web
description: "Use for any change in apps/web: a page, route, form, table, component, style, copy, or feature API hook. Includes the mandatory browser check before calling UI work done."
---

# Ikki web

Rules live in `DESIGN.md` (repo root) and `docs/web/`. Read only what your task needs, then work. Code wins over docs; fix a doc that is wrong.

| Task                                                          | Read                                   |
| ------------------------------------------------------------- | -------------------------------------- |
| Any UI: look, tokens, density, page templates                 | `DESIGN.md`                            |
| Picking a component, table cells, forms, confirm dialogs      | `docs/web/09-component-guide.md`       |
| New feature module, folders, naming                           | `docs/web/02-project-structure.md`     |
| Endpoint, DTO, query or mutation, freshness tier, cache keys  | `docs/web/03-api-layer.md`             |
| Auth, active location, server state                           | `docs/web/04-state-management.md`      |
| Route, loader, search params, auth guard                      | `docs/web/05-routing.md`               |
| Form, table, status display contracts                         | `docs/web/06-ui-patterns.md`           |
| Form rules and wording                                        | `docs/web/08-form-design.md`           |
| `/design-system` catalog, numeric and table conventions       | `docs/web/07-design-system.md`         |
| Finishing: new page, new form, UI change, browser check       | `docs/web/10-checklist.md`             |

Overall picture: `docs/web/01-architecture.md`. Domain words: `CONTEXT.md`. Server contract: `docs/server/`. Product context: `apps/web/PRODUCT.md`.

A new page usually reads `DESIGN.md`, 09, 03, 05, then 10. A style fix usually needs only `DESIGN.md`. Load skill `ikki-browser` for the browser check.

## Hard rules

- Base UI uses the `render` prop, never `asChild`. Semantic tokens only, no color literals.
- UI copy is Indonesian. Code, comments and docs are English.
- Never edit `*.gen.ts` (`routeTree.gen.ts` is generated).
- Smallest correct diff. Pre-release: replace code, never add compat shims.
- Do not claim checks you did not run. UI work is done when `bun run verify` passes in `apps/web` and the changed path ran in a real browser (`docs/web/10-checklist.md`).
