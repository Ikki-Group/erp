# Web Frontend Documentation

Architecture, patterns, and conventions for `apps/web` — the Ikki ERP frontend built with React 19, TanStack Router, and TanStack Query.

> **Status:** These docs describe the implemented `apps/web`. When code and a doc disagree, the code wins; fix the doc.

## Layout

| Document                                             | Purpose                                                         |
| ---------------------------------------------------- | --------------------------------------------------------------- |
| [01-architecture.md](./01-architecture.md)           | Tech stack, layer diagram, key decisions                        |
| [02-project-structure.md](./02-project-structure.md) | Folder conventions, feature modules, route files                |
| [03-api-layer.md](./03-api-layer.md)                 | HTTP client, endpoint registry, query/mutation factories        |
| [04-state-management.md](./04-state-management.md)   | Auth context, location context, server state via TanStack Query |
| [05-routing.md](./05-routing.md)                     | Router setup, layout routes, auth guards, search params         |
| [06-ui-patterns.md](./06-ui-patterns.md)             | Component sources, forms, tables, error/loading states          |
| [07-design-system.md](./07-design-system.md)         | `/design-system` catalog, numeric and table conventions, stat cards |
| [08-form-design.md](./08-form-design.md)             | Form rules with cited sources                                   |
| [09-component-guide.md](./09-component-guide.md)     | Which component to use for which task                           |
| [10-checklist.md](./10-checklist.md)                 | New page, new form, UI change, browser check, done              |

## Quick Reference

| Task                               | Read first                          |
| ----------------------------------- | ------------------------------------ |
| Understanding overall architecture | `01-architecture.md`                |
| Adding a new feature module        | `02-project-structure.md`           |
| Wiring an API endpoint             | `03-api-layer.md`                   |
| Auth or location context           | `04-state-management.md`            |
| Adding routes or pages             | `05-routing.md`                     |
| Building UI (forms, tables, etc.)  | `06-ui-patterns.md`                 |
| Colors, tokens, visual conventions | `DESIGN.md` (repo root)             |
| Picking a component                | `09-component-guide.md`             |
| Finishing UI work                  | `10-checklist.md`                   |
| Product requirements               | `docs/product/01-vision.md`         |

## Principles

1. **Server is source of truth.** Contracts, DTOs, and endpoint URLs originate in `apps/server`. Web consumes them.
2. **Feature-first organization.** Business logic lives in `src/features/{module}/`, not scattered across generic folders.
3. **Thin routes.** Route files handle loading/layout. Business logic stays in features.
4. **ReUI-first components.** Use ReUI registry for complex UI. Shadcn/base-ui as fallback for primitives.
5. **Location-aware by design.** Pages are either global or location-scoped. The location context drives data filtering.

---

**Next:** [01-architecture.md](./01-architecture.md) — Tech stack and architectural decisions.
