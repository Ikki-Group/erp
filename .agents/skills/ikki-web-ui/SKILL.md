---
name: ikki-web-ui
description: Use for any UI change in apps/web (routes, forms, tables, layout, shell, styles, copy), including the mandatory browser check before calling it done.
---
# Ikki web UI change
Scope: `apps/web`. Rules: `DESIGN.md` (direction + conventions), `apps/web/COMPONENT_GUIDE.md`, skill `ui-components` (component catalog). Web docs: `docs/web/`.
## 1. Orient
1. Read the last ~20 lines of `WORKLOG.md`, then the route and components you will touch.
2. Name the existing component you reuse (`components/ui`, `components/shared`, `components/data-table`, `components/reui`). Live examples: http://localhost:4002/design-system.
Done when you can name the files to change and the component you reuse.
## 2. Implement
- Semantic tokens only (`bg-sidebar-accent`, `text-muted-foreground`); no hex/oklch literals. New token needs a `.dark` counterpart.
- Base UI `render` prop, never `asChild`. Never hand-edit `routeTree.gen.ts`.
- Prefer low-contrast, quiet surfaces: tint with `/50`-style token opacity over borders + white fills. Reserve strong contrast for primary actions and active state.
- Numbers right-aligned (`NumericCell`, `CurrencyCell`). Forms: label above, error below. Tables: skeleton, `ui/empty`, inline error.
- UI copy Indonesian; code, comments, commits English.
Done when the change follows this list and `bun run typecheck` (from `apps/web`) passes.
## 3. Verify in a real browser (mandatory)
Use skill `ego-browser` (run `ego-browser skill` first); no ad-hoc Playwright.
1. `lsof -i :4001 -i :4002`; if nothing listens, start `bun run dev` (repo root) in the background. Reuse a running one.
2. Sign in with a seed user (`owner` / `password123`, seeded by `bun run db:seed` in `apps/server`; dev DB only).
3. Open the changed page at 1474x986, then 390x844. Check light and dark.
4. Click through the changed interaction, screenshot, read the PNG.
5. Console errors empty; `document.documentElement.scrollWidth - innerWidth` is `0`.
6. Check loading, empty, error and success states when the change touches data.
Done when the screenshots look right, console is clean, overflow is 0 and the interaction worked. Report what you did not check.
## 4. Gate and commit
1. `bun run verify` (from `apps/web`) passes.
2. Update the doc that states the rule if you changed one (`docs/web/*`, `DESIGN.md`, `COMPONENT_GUIDE.md`).
3. Append one line to `WORKLOG.md` and commit (see `AGENTS.md` Git and Worklog).
