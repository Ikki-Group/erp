# Design system audit — 2026-12-01

Scope: `apps/web` (36 static routes, 1474x986 and 390x844, light and dark spot checks) and `apps/server/src/db/schema`. Method: ego-browser sweep per route (overflow, `h1` count, text under 12px, unlabeled controls, off-screen elements, screenshots) plus code greps. Templates and rules live in `DESIGN.md` (Page templates) and `docs/web/08-form-design.md`.

## Fixed in this pass

| Area | Change |
| --- | --- |
| Form template | `FormSection` (card with icon header, built on `DataCard`) and `FormAside`; `FormPage` `aside` slot widens to `max-w-5xl`. Location, material, supplier forms migrated. |
| Form behaviour | Submit no longer disabled while invalid (`FormPage`, `FormDialogFooter`); only in-flight requests disable it. Top back link reads "Kembali". Sticky footer flush with the viewport, solid background. Optional fields say "(opsional)" in the label; `autoComplete`/`inputMode` on contact fields. |
| Page template | `PageHeader` stacks title and actions on phones. `level`/`embedded` gives one `h1` per page (access control had two). `StatGrid` replaces two copies of the stat row: two per row on phones. |
| DRY | Six routes hand-built the "pick a location" state; all use `LocationRequiredPage` now. |
| Text | Badge text 11px → 12px (`text-xs`), audit badge 10px override removed. English edit descriptions ("Update details for …") translated. |
| Database | 11 single-column indexes dropped where a composite index or unique constraint already starts with that column (migration `0014`, not applied yet). |

## Second pass (same day)

| Item | Result |
| --- | --- |
| Dev server stalls | Not reproducible after stopping overlapping ego-browser sessions: 16 cold loads took 340–1140 ms. The ~60 s stalls coincided with two automation sessions driving one tab while files changed (HMR reloads). Re-open if seen with a single session. |
| Remaining forms | Users, roles, company, uom, menu item, modifier group, recipe, payment method, table, voucher now use `FormSection`. Table and voucher editors moved from hand-composed `AppForm` + `FormPage` + guard to `EntityEditorPage`. |
| Retry workaround | "Coba lagi simpan" buttons (company, payment method, users) removed; the submit button retries because it is no longer gated on validity. |
| Primary verbs | Create buttons name the object ("Buat bahan", "Buat pengguna", …). Phones get full-width form actions. |
| Headings | Secondary list sections (Kategori, Konversi) use `PageSection`. POS new order has an `h1`. |
| Mobile toolbar | Menu category filter takes its own row on phones. |
| Unlabeled controls | False positive: Base UI hidden inputs (`aria-hidden`, `tabindex=-1`). |
| Database | Migrations `0014` and `0015` applied to dev and test. `stock_movements.type`/`reference_type` are enums; `orders.billing_mode`/`customer_id` dropped; `vouchers` usage ≤ limit check; `opname_status` is `draft`/`completed`. |
| Bug | Dashboard "Opname Aktif" queried `in_progress`, a status no code writes, so it always showed 0. Now counts drafts. |

### Still open

- `serial` → identity/`bigint` primary keys: touches every table and FK; do it together with the next planned reset.
- Two tab patterns (`PageTabs` vs `Tabs` in a card on the menu page).
- Server tests: 219 pass, 2 fail, both from the test DB, not code. `company` reads a name the e2e suite overwrites ("PT. Ikki Test"). `order lines with modifiers` gets `50000.00` because the test DB still has scale 2 money columns although `0012_align_money_precision` is recorded as applied. Fix by resetting the test DB; `test:db:reset` skips because its guard expects `test-user` in `DATABASE_URL` and the test URL does not contain it.

## First-pass backlog (status above)

### High

1. **Dev server stalls up to ~60 s on cold navigations.** Route chunks, `/logo.png` and fonts stay pending for ~57 s while the boot screen shows "Menyiapkan ruang kerja". API calls are fast (`/auth/me` ~150 ms). The dev server answered `curl` instantly between stalls, so it is intermittent; suspect `bunx --bun vite` or the TanStack devtools SSE (`/__tsd/console-pipe/sse`, always pending). Try `vite` on Node or disable devtools to confirm. Dev-only, but it slows every agent browser check.
2. **Remaining full-page forms not on `FormSection`:** users (WIP in working tree), roles, company edit, uom, menu item, modifier group, recipe, payment method, table, voucher. `user-form.tsx` hand-builds the same card + aside; switch it to `FormSection` + `FormPage aside`.
3. **Primary verbs:** create pages use "Buat"; Rule 4 asks for the verb plus object ("Buat bahan"). Set `submitLabel` per page.

### Medium

4. **Section headings:** 8 different `h2`/`h3` class strings in routes/features. Use `PageSection`/`DetailSection`/`DataCard` titles instead of ad-hoc headings.
5. **Two tab patterns:** access control uses `PageTabs` (page-level, URL-synced), menu uses `Tabs` inside a card. Pick `PageTabs` for page-level switching.
6. **Mobile toolbars:** search + filter on the menu list overlap at 390px; `TableToolbar` should wrap filters below the search on phones.
7. **Unlabeled controls** reported by the sweep: Base UI select hidden inputs (fine), but also date-range filter inputs and some combobox inputs in wizards (`supplierId`, `fromLocationId`, `lines[0].materialId`). Check each has an accessible name.
8. **POS new order** has no `h1`. Add a visually hidden one.

### Database (needs a decision, then a reset per AGENTS.md)

9. `serial` (int4) primary keys everywhere (`_helpers.ts`). Switch to `integer().generatedAlwaysAsIdentity()`; use `bigint` for append-only tables (`stock_movements`, `audit_logs`, `order_lines`, `payments`).
10. Free-text columns that hold a closed set: `stock_movements.type`, `stock_movements.reference_type`, `orders.billing_mode`. Make them `pgEnum`s.
11. `orders.customer_id` has no FK and no `customers` table. Drop it until customers exist.
12. `opname_status` has `in_progress` that no code writes; the "one active opname per location" partial index only covers `draft`. Remove the value or widen the index.
13. `vouchers`: no check that `usage_count <= usage_limit`.

## Not checked

- Detail routes with ids (`$materialId`, `$supplierId`, …) beyond the material edit page.
- Touch targets under `(pointer: coarse)`: emulation did not set a coarse pointer, so the 24–28px heights measured are desktop sizes.
- Server tests after the index migration (test DB is remote Neon, migration not applied).
