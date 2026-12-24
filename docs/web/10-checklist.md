# Checklists

Tick through the one that matches. Details live in the numbered docs.

## New page or route

- [ ] Page type chosen from the templates in `DESIGN.md` ("Page templates"). No hand-built header, location gate, stat row or form card.
- [ ] Route file is thin (`05-routing.md`); feature code lives in `features/<module>/` (`02-project-structure.md`).
- [ ] Endpoint added to `config/endpoint.ts` and `features/<module>/api.ts`; DTO added to `dto/index.ts` and matches the server contract (`03-api-layer.md`).
- [ ] Query uses a freshness tier and `createResourceKeys` (`locationScoped` when the data is per location).
- [ ] Loading, empty, filtered-empty and error states exist; error is checked before empty, with retry (`07-design-system.md`).
- [ ] Location-sensitive pages render `LocationRequiredPage` when no location is active.
- [ ] Permission gate matches the server permission string.
- [ ] Added to the sidebar and command palette if it is a top-level destination.

## New form

- [ ] Follows `08-form-design.md`: labels above, hints between label and control, submit never disabled for invalid input, "(opsional)" on optional fields.
- [ ] Built on `useAppForm`, `useEntityForm`, `useEntityEditor` and `EntityEditorPage` (`09-component-guide.md`). Do not duplicate their error handling or unsaved-changes guard.
- [ ] Quantities and money stay decimal strings end to end. Money uses `CurrencyField`; quantity with a unit uses `NumberInputGroupField`.
- [ ] Relation fields use the shared lookup fields, not a first-page fetch.

## Any UI change

- [ ] Reused an existing component (`components/ui`, `components/reui`, `components/shared`, `components/data-table`) before writing a new one.
- [ ] Semantic tokens only; no hex, rgb or oklch literals; no `rounded-2xl` and up; no `font-bold`.
- [ ] Numbers right-aligned with `font-mono tabular-nums`; codes in `font-mono`.
- [ ] User-facing copy is Indonesian; code, comments and docs are English. Verbs on buttons.
- [ ] Base UI `render` prop, never `asChild`.

## Browser check (mandatory before calling UI work done)

Load skill `ego-browser`. Start the apps with `bun run dev:server` and `bun run dev:web` from the repo root (API on 4001, web on 4002; DB target per `docs/server/06-database.md`).

- [ ] Exercise the changed interaction in the real page, not only a screenshot. Use a seed login (`owner` / `password123` on a dev DB).
- [ ] Desktop 1474x986 and phone 390x844, light and dark.
- [ ] Keyboard: tab order, visible focus ring, dialogs trap and restore focus.
- [ ] Long, empty, zero and failed-request states.
- [ ] If you added or changed a shared component, check its page in `/design-system`.
- [ ] Say which of these you did not run.

## Done

- [ ] `bun run verify` passes in `apps/web`, and `bun run check:rules` at the root (bans `asChild`, `font-bold`, `rounded-2xl` and up, color literals in components).
- [ ] A line is appended to `WORKLOG.md`.
- [ ] Committed per skill `ikki-git`.
