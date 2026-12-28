# Design system catalog and conventions

The `/design-system` catalog and the table, numeric and card conventions for `apps/web`. Component contracts are in `06-ui-patterns.md`; visual rules are in `DESIGN.md`.

Live preview: **`/design-system`** — a multi-page catalog shell (its own left nav, independent of the app shell) with every token and component rendered live. Toggle the theme button (top left of the catalog nav) to check both light and dark. Treat this route as the source of truth for "does this look right" — screenshots in this doc will drift, the route won't.

### Catalog structure — adding a new page

`routes/design-system/route.tsx` is the shell layout (the left nav + `<Outlet />`); each category is its own child route under `routes/design-system/`:

| Route | Covers |
| --- | --- |
| `/design-system/foundations` | Type scale, control height, comfortable density, primary, spacing, radius, elevation |
| `/design-system` (index) | Component selection guide, ERP recipes, input-aware density, theme tokens, typography |
| `/design-system/buttons` | Button variants/sizes, button states (rest, hover, focus, pressed, loading, disabled), Outline vs Secondary vs Ghost, dense icon-only actions, raw Badge, Loading Button, Action Menu, Dropdown Menu, Permission Gate |
| `/design-system/workspaces` | The three workspaces: operations dashboard (data sets, scope, loading, error, cashier-limited), POS checkout (menu states, persistent cart), transaction document (goods receipt) |
| `/design-system/forms` | Form-engine fields, raw Checkbox/Radio/Switch, Date Range Filter, Async Combobox, Currency Input, File Upload, CSV import and reconciliation, Validation & Form Layout (`FormPage` + `FormSection`) |
| `/design-system/data-display` | KPI Tiles, Icon Tiles, Card, Data Card, Detail List, Settings Rows, Status Flow, Status Badges, Segmented Bar, Currency Display, Relative Time, Audit Trail, Avatar |
| `/design-system/tables` | Resource Grid (status tabs, loading, no-results, error), Cell Templates, Compact layout (pinned columns), Empty states, Bulk actions, Table Toolbar, Advanced Filters, Simple Table, Editable stock count, Entity List Page (pattern) |
| `/design-system/feedback` | Inline Alerts, Inline Tip, Toast, Empty State, Page Error, Page Skeleton |
| `/design-system/overlays` | Confirm Dialog, Confirm/Confirm Input (react-call), Form Dialog, Unsaved Changes Dialog, Tooltip, Popover, Record Sheet, Stock-transfer approval and exceptions, Command Palette (`CommandMenu`) |
| `/design-system/navigation` | Page Tabs, Breadcrumb, App Header, Sidebar (both tones: `dark` default and `theme`) |
| `/design-system/charts` | Area/Line/Bar/stacked charts, Chart Switch |

To add a page: create `routes/design-system/<name>.tsx` (own `PageHeader` + one or more `PageSection`s) and add one entry to the `NAV_GROUPS` array in `routes/design-system/route.tsx` — the shell itself never needs another change. Keep each page's mock data colocated: in the route file, or for a large interactive example in `routes/design-system/-demos/<name>.tsx` (the `-` prefix keeps it out of the route tree). Don't thread shared mock data through the shell.

The sidebar marks only the exact route with `aria-current` (`/design-system` is a prefix of every catalog route, so links use `activeOptions={{ exact: true }}`). `SidebarInset` is the page's one `main`; the skip link targets a plain `div` inside it.
The catalog sidebar searches component names and task keywords. Foundation sections and ERP recipe links provide deep links to examples. Catalog data is illustrative. Interactive examples must demonstrate the behavior they claim: category filters affect rows, quantities and units remain independent, and chart-type switches preserve datasets.

## Visual rules

Direction, tokens, colour roles, the status `-foreground` rule, radius and elevation, typography tiers, dialog anatomy and the no-backdrop rule live in `DESIGN.md` at the repo root. They are not repeated here. This file covers the catalog, table and numeric conventions, and the KPI tiles and data cards.

## Numeric & table conventions (Inventory pilot)

Reference implementation: `src/features/inventory/components/stock-table.tsx` and `movement-history.tsx`.

- **Right-align numeric columns** (quantity, min stock, cost price) — both the header (`header: () => <div className="text-right">...</div>`) and the cell. Text columns (code, name) stay left-aligned.
- **`font-mono` + `tabular-nums`** on numeric cells so digits line up across rows.
- Quantities carry their UOM inline (`34.880 kg`), muted relative to the number itself.
- Currency uses `Rp` + `id-ID` grouping through `CurrencyDisplay`: no fraction for integer prices, up to two digits for fractional costs.
- Status is always the last column, rendered with `StatusBadge` — never a plain colored cell.

### Loading, empty, and error — all three, every table

Every query-backed table needs all three branches; a table that silently shows nothing on a failed fetch is a bug, not an edge case.

- **Resource lists** — pass the `useResourceList` model to `EntityListPage list={list}`. It derives initial loading/error, background refresh/error, record-empty, and filtered-empty states. Header and toolbar remain available; refresh failures retain loaded rows. Supply `createAction` once for the header and initial empty prompt.
- **Standalone tables** — pass loading to `ResourceGrid`; check error before empty and provide retry. Keep prior rows during background refresh when appropriate.
- **Detail/edit pages** — `DetailBoundary` retains loaded children through a failed refresh, preserving editor state. `EntityEditorPage` owns form context, inline submit errors, and the dirty-navigation guard. See `06-ui-patterns.md` for lifecycle and field lookup contracts.

## Typography

Five deliberate text tiers covering structural headings down to field labels, applied consistently everywhere — `font-heading` is a semantic marker (currently equal to `font-sans`; swap it centrally in `styles.css` if a distinct display face is ever added). Demoed live under Typography on `/design-system` (Overview):

| Tier | Class | Used for |
| --- | --- | --- |
| Page title | `font-heading text-xl font-semibold tracking-tight` | `PageHeader` h1 (rendered by `FormPage`/`DetailPage`/`WizardPage`/`PageShell`) — one per page |
| Section/panel title | `font-heading text-sm font-semibold tracking-tight` | `FormSection`/`DetailSection`, `PageSection`, `CardTitle`, `DialogTitle`, `AlertDialogTitle`, `FrameTitle`, `AlertTitle`, `DataCard`, `EmptyState`/`PageError` titles, and any ad-hoc `<h2>`/`<h3>` grouping a form/panel |
| Body | `text-sm` prose, controls and cells | Paragraph text, table cells, form controls |
| Micro | `text-xs` (12px) | kbd hints, chart ticks only |
| Caption/meta | `text-xs text-muted-foreground` | Descriptions under a title, field hints, timestamps |
| Field label/legend | `text-xs/sm font-medium` (via `Field`/`FieldLegend`) | Form field labels — intentionally lighter than a title; don't bump these to semibold |

The rule that matters: **anything that functions as a title — regardless of HTML tag — is `font-semibold tracking-tight`,** never `font-medium`. `font-medium` is reserved for labels, legends, and emphasized body/data text (e.g. `DetailList`'s value column), which are a different tier and shouldn't be confused with a title by matching its weight. Before adding a new ad-hoc section heading in a feature file, check whether `PageSection` already fits instead of hand-rolling another `<h2 className="...">`.

## KPI tiles

`KpiTile` (`components/ikki/kpi-strip.tsx`, inside a `KpiStrip`) takes these optional props beyond `label`/`value`/`description`. It has no icon; the label names the metric. Give it a `description` caption only when the caption adds a fact ("2 arriving today"), not a restatement.

- `tone`: `'default' | 'success' | 'warning' | 'info' | 'destructive'` — tints the value when it is not `default` (and not errored). Use it only when the number itself needs attention (low stock, negative stock); most tiles stay `default`.
- `isLoading`: shows skeleton bars in place of value/description. Prefer this over embedding a loading sentinel (`'…'`) in the `value` string.
- `isError` / `onRetry`: the source failed. The tile shows "—" and "Could not load" instead of a value that looks healthy; with `onRetry` it adds a ghost `xs` "Try again" button (refetch the source query). While `isError`, `onClick` is ignored so the retry button never nests in a tile button.
- `onClick`: makes the whole tile a keyboard-operable button (`role="button"`, `tabIndex`, Enter/Space, focus-visible ring) — the same accessibility pattern already used for clickable table rows (`reui/data-grid`). Use it to link a metric to its detail list; don't wrap `KpiTile` in a second interactive element.
- `trend`: `{ label, direction: 'up' | 'down' | 'flat', caption? }` — a signed change with an arrow under the value (`+3 vs yesterday`, `−3.0% vs prior 7 days`). The label carries the meaning; the success/destructive/muted tint only reinforces it. Percent changes come from the server as strings (`/company/trends`); `features/company/trends.ts` turns them into a trend without number math.
- `sparkline`: `readonly number[]` (two points or more) — a decorative `ui/chart` area in `--primary` under the value, `aria-hidden`, no axes or tooltip. Money series become chart coordinates only (ADR-0017); the value and trend carry the exact figures.

`KpiStrip columns` is `4`, `5` or `6` (`6` = three per row on laptops, six on wide screens).

`DataCard` (`components/shared/data-card.tsx`) is the titled card for dashboard and chart panels: `title`, optional muted `description`, optional `actions` on the right, then content. It has no icon or tone. Form and detail pages use `FormSection`/`DetailSection`, not `DataCard`.

## Dashboard

The dashboard (`routes/_authenticated/index.tsx`, `features/dashboard/*`) shows sales hero figures, a "Needs attention" queue, a sales trend, a location comparison and recent activity. It follows two rules, covered by `routes/_authenticated/index.test.tsx`:

- A count (a queue row, the sales figures in All locations mode) shows when its permission is held at any location. A per-location read (the stock, transfer, stock count and receipt list totals) runs only with the permission at the active location, so it never answers 403.
- A count that could not load shows an error with "Try again", never 0 or "Nothing needs attention". At a location a list total stands in for a failed `/company/overview`; a kind with no list running there takes the overview's error. Retry refetches the overview and every failed list. The one 0 left is the case with no source at all (no `company.read`, All locations), where no request is made.

## Verifying a change

1. `/design-system` — walk the left nav, eyeball every page's tokens/components in both themes.
2. `bun run typecheck` / `bun run lint` / `bun run test` (`apps/web`) — must stay clean.
3. Spot-check one real page (not just the catalog) — e.g. `/inventory/stock`, `/master/materials/new` — since the catalog uses mock data and can hide truncation/overflow issues real data triggers.
4. Tab through a form or the sidebar — confirm the focus ring is visible on both the sidebar and page surfaces.

## Design-system refinement

- Quantity/UOM examples bind distinct TanStack field instances and show independent values; changing the unit does not convert the quantity.
- Category filters in the catalog now filter rows and reset pagination; clearing restores all example records.
- Failed confirmations retain Cancel beside Try Again and announce errors inline.
- Form adapters generate unique IDs across forms, associate descriptions/errors, and label numeric increment/decrement and UOM controls.
- Overflowing TextCell strings are reachable by keyboard and remeasure on resize.
- Chart examples have names, exact-value tables, and a switch that preserves its dataset.

