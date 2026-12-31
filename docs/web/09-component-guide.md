# Component guide

Use this guide to choose components. Visual authority is `DESIGN.md` at the repo root; token values live in `apps/web/src/styles.css`. The live `/design-system` catalog is the reference for rendered behavior in both themes. Product constraints live in `apps/web/PRODUCT.md`.

## Foundations

**Base:** shadcn base style (zinc) with Geist Variable, and ReUI status colors (success, warning, info, invert). Inline surfaces use borders; shadows identify floating overlays. Titles stop at semibold. Use monospace and tabular figures for quantities, money, and exact identifiers.

- Desktop controls stay compact: default buttons and inputs are 32px (`h-8`).
- Coarse-pointer controls expand to at least 44px without overlapping invisible hit areas. This is input-device based, not only a viewport breakpoint.
- Right-align numbers in inputs, table headers/cells, and summaries. Text stays left-aligned.
- Tailwind's spacing unit is 4px: `gap-2` = 8px, `space-y-4` = 16px, `p-6` = 24px. Do not interpret `p-24` as 24px.
- Use semantic utilities, never component-local palette values. Solid `bg-X` pairs with `text-X-foreground`; soft `bg-X/10` pairs with `text-X`.
- Use Base UI's `render` composition, not Radix's `asChild`.

## Choose by task

| Task                                  | Component                                                                          | Catalog                                                                                |
| ------------------------------------- | ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Search, compare, paginate records     | `useResourceList` + `EntityListPage` (on `ResourceGrid`) + `TableToolbar`          | `/design-system/tables`                                                                |
| Small static or editable row set      | `Table` primitives + cell renderers                                                | `/design-system/tables#simple-table`                                                   |
| Create/edit an entity                 | Feature hook using `useEntityEditor` + `EntityEditorPage` + `FormSection`s (two-column on `lg+`, no aside, no Back button) | Materials / Suppliers / UOM / Locations / IAM / Recipes / Menu Items / Payment Methods |
| Quantity with a fixed/selectable unit | `NumberInputGroupAddonField` / `NumberInputGroupField`                             | `/design-system/forms`                                                                 |
| Monetary entry                        | `field.CurrencyField`; standalone `CurrencyInput` outside forms                    | `/design-system/forms`                                                                 |
| Workflow state                        | `StatusBadge`                                                                      | `/design-system/data-display`                                                          |
| Category/type/count label             | `Badge`                                                                            | `/design-system/buttons`                                                               |
| Dashboard panel / metric              | `DataCard` (dashboard and chart panels, no icon) / `KpiStrip` + `KpiTile` (no icon; `tone`, `trend`, `sparkline`, `isError` + `onRetry`) | `/design-system/data-display`                                                          |
| Waiting-work list in the header       | `NotificationsMenu` (via `AppShell headerActions`)                                 | `/design-system/navigation`                                                            |
| Open a record over its list           | `RecordSheet` + `StatusFlow`                                                       | `/design-system/overlays`                                                              |
| Detail page (label beside value)      | `DetailPage` + `DetailSection` + `SettingsGroup`/`SettingsRow` (12rem label column); edit page uses `FormSection`s with the same titles | `/design-system/data-display`                                                          |
| Empty, loading, failure               | `EmptyState` (whole list or page only), `PageSkeleton`, `PageError`; empty inside a section is one muted line with its action | `/design-system/feedback`                                                              |
| Consequential action                  | `useWorkflowAction` over `confirm`; `confirmInput` for typed confirmation          | `/design-system/overlays#confirm`                                                      |
| One focused quick-edit task           | `formDialog`                                                                       | `/design-system/overlays`                                                              |
| Trends and comparisons                | `AreaChart`, `LineChart`, `BarChart` + exact-value table                           | `/design-system/charts`                                                                |
| Select related records                | Feature-owned Material/Supplier/UOM/Location/Category/Role/Menu Item lookup fields | Entity and operational forms                                                           |
| Edit document rows                    | `LineItemEditor` with feature-owned fields                                         | Receiving / transfer wizards / Recipes / Modifier options                              |
| Supplier price relations              | `PricingTable` + feature `PricingForm`                                             | Suppliers → Pricing                                                                    |
| Material location relations           | `LocationAssignment` + feature workflow hook                                       | Materials → Locations                                                                  |

Catalog search accepts task keywords such as quantity, error, or inventory. Overview includes ERP composition recipes for lists, receiving, transfers, and stock counts. Catalog values are illustrative, never operational records.

## Tables and numbers

Import cell renderers from `@/components/data-table`:

```tsx
{
  accessorKey: 'quantity',
  header: rightAlignedHeader('Quantity'),
  cell: ({ getValue }) => <NumericCell value={getValue()} unit="kg" />,
}
```

- `NumericCell`: right-aligned, monospace, `id-ID` digit grouping; null/undefined becomes an em dash, not zero.
- `CurrencyCell`: same alignment; uses `CurrencyDisplay` for Rupiah. Integer prices have no decimals; fractional costs retain up to two decimals.
- `TextCell`: use `mono` for identifiers. Use `truncate` only with a bounded width; overflowing strings reveal a tooltip on hover or keyboard focus, and remeasure on resize.
- `DateCell`: localized dates; `withTime` adds time.
- Keep wide tables in named, keyboard-focusable horizontal scroll regions. Never hide inaccessible columns with overflow clipping.
- Every query-backed list needs loading, error/retry, record-empty, and filtered-empty states. Check error before empty. Keep the header and toolbar available.
- A filter chip must describe the filter actually applied to the query/table. Reset pagination when the filter changes.

Prefer `createEntityColumns<T>()` for standard code/text/quantity/money/date/status columns. It packages cell conventions while retaining TanStack overrides. `useResourceList` derives initial/refresh/error/empty states and preserves typed URL filters; `EntityListPage` consumes `list` and reuses one `createAction` in its header and record-empty state. See `06-ui-patterns.md` for the complete interface.

## Forms

Use `useAppForm` for local state, `useEntityForm` for validation/error handling, and `useEntityEditor` for a feature-owned create/edit mutation lifecycle. `EntityEditorPage` supplies form context, inline errors, and the unsaved-changes guard; do not duplicate these around it. Materials, Suppliers, UOM, Locations, Users, and custom Roles are reference consumers. System roles remain read-only presentation. See `06-ui-patterns.md` for mapping, partial-save handling, initialization, and adoption rules.

```tsx
<form.AppField name="name">
	{(field) => <field.TextField label="Name" description="The material's display name." />}
</form.AppField>
```

Field adapters generate unique IDs, associate labels/hints/errors, and preserve explicit ID overrides. Give raw controls a visible label or an accessible name. Placeholders supplement labels, not replace them.

Relation fields consume `number | null` directly inside AppField. Prefer `UomLookupField`, `CategoryLookupField`, `MaterialLookupField`, `SupplierLookupField`, `LocationLookupField`, and `RoleLookupField` over fetching and mapping the first page inside every form. They resolve existing selections separately, support server search/load more, and distinguish errors from empty results. Assignment fields can exclude IDs used by other rows without hiding the current selected label.

### Quantity with UOM

Use the imported adapter; compound inputs need two distinct field instances. Calling `useFieldContext` twice inside the inner field reads the same field twice.

```tsx
import { NumberInputGroupField } from '@/lib/form/fields/number-input-group-field'
;<form.AppField name="quantity">
	{(quantityField) => (
		<form.AppField name="uomId">
			{(uomField) => (
				<NumberInputGroupField
					label="Quantity"
					quantityField={quantityField}
					uomField={uomField}
					uomOptions={uomOptions}
					step="any"
				/>
			)}
		</form.AppField>
	)}
</form.AppField>
```

An empty quantity is null; zero is an entered value. Changing UOM changes its ID only, not the quantity; conversion is a separate domain operation. For a fixed unit, render imported `NumberInputGroupAddonField` inside the quantity `AppField` with `label` and `uomLabel`.

## Actions and recovery

Use one primary action per task. Outline/ghost actions are secondary; destructive actions use the destructive variant. Icon-only controls require meaningful accessible names. Loading actions must prevent duplicate submission and announce their result.

`confirm({ title, description, onConfirm })` keeps the dialog open during an async action. On failure it shows an inline alert with **Cancel** and **Try Again**. `confirmInput` adds an exact confirmation phrase. Explain consequences; don't use confirmation dialogs for routine reversible edits.

Use `useWorkflowAction` when repeating availability → confirmation → mutation → success feedback. It rechecks availability before execution and prevents duplicate dialogs/submissions. Features supply consequences and mutation; server authorization and API cache invalidation remain authoritative.

Use `toast` from `@/components/ui/toast` for transient success feedback. Mutation errors belong inline with the affected work, not only in a disappearing toast. Preserve entered values after failure. Complex forms belong on a full page, not inside a small dialog.

Recipes use full-page editors and location-scoped material/menu lookups. The editor pins its starting location: switching the header preserves the draft but blocks saving until restored. Quantities remain decimal strings. Company Settings stays on-page after save using `useEntityEditor.baselineAfterSave`; it preserves edits made during the request and guards subsequent unsaved changes. Failed/missing singleton reads never create an empty writable form.

`useEditorLocationScope(fixedLocationId?)` is shared by Recipes and Menu Items. For edits, Menu Items pin `item.locationId`, not the header. Category lookups remain scoped to that location and resolve existing selections beyond the first 100 records. Keep the return-to-location action outside disabled fields. Payment Methods use the same editor lifecycle without location pinning, with pending-safe retry and list/detail/by-location cache invalidation.

Callable dialogs do not inherit authenticated route providers. Resolve permissions before opening and pass capability props to the content. Supplier pricing and material/location assignment are the reference examples: both keep failed fetches distinct from empty data, preserve prior rows on refresh failure, and handle write errors inline. Relation toggles retry a desired state after a fresh read, never invert an uncertain last result.

Menu Categories are focused dialogs with a live permission getter and pinned location checked again at submission. Modifier Groups are full-page editors with stable option rows, record-owned scope, and draft-preserving refetch behavior. Keep signed adjustments as decimal strings and preserve all options, including inactive/default flags and sort order; saving replaces the full option set. Both workflows provide explicit pending-safe retry.

Location Staff uses the active header location and `location-staff.read`; Assigned Users on location detail uses the route's location ID and independently requires `iam.read`. Both use shared typed staff columns, search/status filters, pagination, and stale-row recovery. Ambient staff query keys must include the active location.

Devices on a Store's location detail (`features/pos/components/devices-section.tsx`) also uses the route's location ID: `device.read|pair|revoke` are checked at that Store, not the header location. Pairing shows the one-time code once in a dialog after the name form; re-issue and revoke confirm first (re-issue on a paired tablet is destructive, it signs the tablet out). The list polls (`volatile`) so a pending tablet flips to Paired while the owner watches.

Order history (`/pos/orders`) shows a Flags column (`features/pos/components/order-flags.tsx`): one `StatusBadge` per flag, warning while it waits for review, neutral with "Reviewed" after. The "Flagged" tab sets `flagged=true` in the URL (the header notification links there) and lists flagged orders waiting for review. "Mark reviewed" (`order.review`, icon after Void) opens `confirm` with one sentence per flag; success refreshes the order lists and the notifications.

Goods Receipts and Stock Transfers use shared list/detail states with URL-backed status, dates and selected records. Confirm/ship/receive actions re-read authoritative detail inside their retryable confirmation, recheck location and permission, and reconcile completed writes after a lost response. Transfer receipt sends exact remaining quantities; receipt detail totals use decimal-string arithmetic. Related-record names come from the list/detail DTOs (server joins), not per-row detail queries or capped lists.

Stock Count uses the server's draft-to-completed lifecycle (`opname.complete`), not approval. Its pinned on-page editor keeps zero counts/reasons and exact decimal variance, saves only changed lines, and preserves drafts through failures and refetches. Completion is blocked by unsaved or unreviewed server counts; fresh detail is checked again inside the retryable confirmation. Explicitly loading newer saved counts starts a new baseline. Completion reconciles a lost response without repeating an already-completed write and refreshes stock, movement, document and audit readers.

Audit Log is a read-only shared-list/detail reference. Search, module/action, dates, pagination and open detail ID live in the URL. Failures expose retry and preserve loaded audit content. Detail JSON uses labelled horizontal scroll regions inside a `RecordSheet`. Both route and sheet enforce `audit.read`; the server audit feed is not filtered by the active location, and its timestamp/ID order is fixed.

## Charts

Supply `aria-label` describing the measure and scope. Keep chart/card containers shrinkable. Use an exact-value table alongside charts; catalog examples disclose it through “View exact values.” Switching chart type must preserve the dataset and units. Stacking is meaningful only when series share a unit.

## Verification

1. Exercise the changed interaction in `/design-system`; don't stop at a screenshot.
2. Check light/dark, desktop, and a real or emulated coarse pointer at phone/tablet widths.
3. Check keyboard focus, names, field associations, errors, and long/missing/zero values.
4. Spot-check a production consumer when available; the catalog doesn't replace an authenticated workflow check.
5. Run `bun run verify` in `apps/web`.

## References

- `DESIGN.md` (repo root): identity, visual hierarchy, tokens and density policy.
- `apps/web/src/styles.css`: actual theme values and coarse-pointer rules.
- `07-design-system.md`: catalog structure and component conventions.
- `06-ui-patterns.md`: form, table, and mutation composition.
- `apps/web/src/routes/design-system/`: runnable examples.
