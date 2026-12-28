# Design

Visual authority for `apps/web`: a dense, calm back-office tool for F&B operators. Token values live in `apps/web/src/styles.css`, taken from the shadcn base style (base-mira, zinc base color) and the ReUI styling guide; if this file and the CSS disagree, the CSS wins. Component choice: `docs/web/09-component-guide.md`. Product context: `apps/web/PRODUCT.md`. Live catalog: `/design-system` (http://localhost:4002/design-system).

This is an ERP application UI (dashboards, tables, forms), not a marketing site. Optimize for clarity, density and consistency; no hero animations or editorial layout.

## Viewports

Primary: 1474x986 desktop (back office). Secondary: 390x844 (phone or tablet). Check light and dark.

## Overview

**Foundation: shadcn base style (base-mira) with the zinc base color and the ReUI status tokens**

Ikki ERP is a quiet, dense operations tool. Surfaces are neutral (zinc), one emerald primary marks actions, the active nav item, focus and selection, and status colors (success, warning, info, invert) come from the ReUI extended set. Depth is flat by construction: working surfaces (cards, panels) carry a hairline border and no shadow. Shadow appears only on things that float above the page: dialogs, menus, toasts.

**Source of tokens:** colors, radius and shadows come from the shadcn base style and the ReUI styling guide. Do not add project color or size tokens without a rule in this file.

**Component source:** `components/ui` and `components/reui` hold the latest registry versions and are not edited. Project changes go in `components/ikki/` as wrappers, and patches applied on top of registry code are listed in `components/ikki/PATCHES.md`.

**Confirmed anti-references:** glassmorphism, oversized or padded dashboard cards, decorative shadows on inline content.

**Key Characteristics:**

- Neutral zinc surfaces; white working surfaces on a light background, and the reverse in dark mode.
- One emerald primary (`emerald-700` in light mode, `emerald-500` in dark mode) for primary actions, the active nav item, focus and selection.
- Flat by default; shadow is reserved for floating overlays.
- Shadcn type scale: `text-sm` for controls and table cells, `text-xs` for captions.
- Document and reference identifiers render in monospace.

## Colors

Built in OKLCH from the shadcn zinc base color (light and dark values in `styles.css`). Status colors come from the ReUI extended tokens.

### Primary

- **Primary** (`var(--color-emerald-700)` light with near-white foreground, `var(--color-emerald-500)` dark with `emerald-950` foreground): primary buttons, the active nav item, focus ring and selection. Light mode uses `emerald-700` because white on `emerald-600` is 3.8:1 and fails AA. `--ring` is `emerald-600` light and `emerald-500` dark. `--sidebar-primary`, `--sidebar-primary-foreground` and `--sidebar-ring` mirror these values. Dark `--sidebar-primary-foreground` is `emerald-950` (owner-approved addition to the accent tokens) because near-white on `emerald-500` fails AA. Used for the action, not for decoration.

### Neutral

- **Background** (`oklch(1 0 0)` light, `oklch(0.141 0.005 285.823)` dark) and **Card** (same as background in light mode, `oklch(0.21 0.006 285.885)` in dark mode).
- **Border / Input** (`oklch(0.92 0.004 286.32)` light; `oklch(1 0 0 / 10%)` and `/ 15%` dark): the edge treatment on inline surfaces.
- **Muted** and **Secondary** surfaces, with their matching foreground tokens.

### Status colors (ReUI extended tokens)

- **Success** (`emerald-500`), **Warning** (`yellow-500`), **Info** (`violet-500`), **Destructive** (shadcn zinc destructive, with `destructive-foreground` from `red-800` light / `red-600` dark).
- **Invert** (`zinc-900` light / `zinc-700` dark) with `invert-foreground` (`zinc-50`): inverted surfaces such as the login hero panel.

### Named Rules

**The `-foreground` Rule.** `X-foreground` is the text/icon color for when the background IS a solid `X`. A soft 5–10%-opacity wash (badges, inline tips, alerts) uses the base color directly as text instead (`bg-destructive/10 text-destructive`), never `text-destructive-foreground` on a soft background.

**The One-Primary Rule.** The emerald primary is used only for primary actions, the active nav item, focus and selection. Status colors mark meaning, and are never used as decoration.

## Typography

**Display/Body/Label Font:** Geist Variable (variable weight sans-serif), with a system-sans fallback. Identifiers and numeric columns use Geist Mono Variable (`font-mono`); slashed zero and tabular figures apply only there and on `tabular-nums`. `font-heading` is an alias for `font-sans`, kept distinct in code so a future display face can be swapped centrally.

**Character:** Plain and quiet. The one firm rule is weight, not face: anything that _functions_ as a title is `font-semibold tracking-tight`, regardless of its HTML tag.

### Hierarchy

- **Page title** (`font-semibold`, `text-xl`/20px at every breakpoint, `tracking-tight`): one per page, always through `PageHeader`, which `FormPage`, `DetailPage`, `WizardPage` and `PageShell` render. A catalog demo embedded in another page passes `level={2}` (`h2`, `text-base`). The 404 numeral in `NotFound` is the one `text-2xl` exception.
- **Section/panel title** (`font-semibold`, `text-sm`/14px, `tracking-tight`): `FormSection`/`DetailSection`, `PageSection`, card/dialog/alert titles, and any ad-hoc grouping heading.
- **Body** (`text-sm`/14px for prose, buttons, inputs, menu items and table cells): paragraph text, table cells, form controls.
- **Micro** (`text-xs`/12px): kbd hints, chart ticks and captions. No arbitrary `text-[..]` sizes.
- **Caption/meta** (`text-xs`, `text-muted-foreground`): descriptions under a title, field hints, timestamps.
- **Field label** (`text-xs`–`text-sm`, `font-medium`): intentionally lighter than a title — never bumped to semibold.

### Named Rules

**The Title-Weight Rule.** `font-semibold tracking-tight` is reserved for things functioning as titles. `font-medium` is reserved for labels, legends, and emphasized data (e.g. a detail list's value column) — a different tier that must not be confused with a title by matching its weight.

**The Standard-Scale Rule.** Use the shadcn text scale only. Controls and table cells use `text-sm`; captions and chart ticks use `text-xs`. Do not add project sizes.

## Layout

Controls use the shadcn size scale: buttons and inputs default to `h-8` (32px), with `h-6` (24px), `h-7` (28px) and `h-9` (36px) for the smaller and larger variants, and cards use a `--card-spacing` custom property (16px default, 12px in the `sm` card variant) that every card-adjacent part (header/content/footer) shares, so tightening a card's density is one variable change. Numeric table columns are right-aligned with `font-mono tabular-nums`; text columns stay left-aligned. The sidebar is a fixed 16rem (18rem on mobile, as an overlay sheet), collapsible to a 3rem icon rail. Dialogs cap at `sm` max-width (desktop) and go full-width minus a 2rem gutter below that — there is no wide/full-screen dialog variant in the current system.

**Page width.** Two widths, both left-aligned with the page header and the app header edge (never centered with `mx-auto`). Readable is `max-w-4xl` (56rem): forms, detail and settings pages (`FormPage`, `DetailPage` default `width="readable"`). Wide is the full content width: lists, tables and dashboards (`DetailPage width="wide"` for a detail page that is mostly a table). Two pages cap wide at `max-w-6xl`, still left-aligned: the dashboard and the goods-receipt document editor. The dashboard is also the one page that renders its own `h1` (a greeting header) instead of `PageHeader`.

**Spacing scale.** Layout uses five steps: 4, 8, 16, 32 and 48px (Tailwind `1`, `2`, `4`, `8`, `12`). Field gap and title-to-content are 16px (`gap-4`); sections are `py-8` with a hairline `border-t` between them; page blocks are 32px apart (`space-y-8`); the section title column sits 48px from the fields on `lg+` (`gap-x-12`). Avoid half steps in new code.

**Section grammar.** Form and detail pages are a stack of sections, not cards. On `lg+` each `FormSection`/`DetailSection` is two columns: a 16rem title column (title, optional description, optional actions) and the content column (`lg:grid-cols-[16rem_minmax(0,1fr)]`). Below `lg` the title sits above the content. A section with a wide table or list uses `layout="stacked"` (title row above full-width content). Label-value rows inside a detail section use a 12rem label column (`SettingsRow`).

**Density modes:** the back office is compact: controls sit at `h-8` (32px) and tables use dense rows. POS is comfortable: the shell sets `data-density="comfortable"` on its `<main>` for `/pos/*`, and `styles.css` gives buttons, inputs, selects, comboboxes, toggles, tabs, number fields and menu items at least 44px (`2.75rem`) height, and icon buttons at least 44px width. The rule also reaches dialogs, sheets, drawers and popups that portal to `body` while a POS page is open. There is no per-user density setting.

**Dark mode** follows the system theme by default. The theme toggle sits in the header, and the user menu keeps the Light, Dark and System choice.

**Header notifications.** A bell (`NotificationsMenu`) sits before the theme toggle. Its badge counts waiting rows (primary fill, `9+` cap); the popover lists one row per kind and location, each linking to the filtered list where the work is resolved. Empty is "You're all caught up". Rows are derived counts, not messages, so there is no read state (ADR-0020).

**Input-aware density:** compact sizes above apply to fine pointers. On `(pointer: coarse)`, shared buttons, input/select/combobox controls, numeric steppers, checkbox/radio/switch roots, and menu actions reserve at least 44px targets. Small visual indicators remain centered inside real layout space; invisible overlapping hit areas are not the density strategy. Toolbars wrap and tables scroll horizontally. Charts and their cards use shrinkable width boundaries rather than overflowing a narrow viewport.

**Accessible fields:** adapters generate unique IDs and connect labels, descriptions, and errors to the actual control. Explicit IDs remain supported. Placeholder text uses full `muted-foreground`; it is supplementary guidance, never the label. Compound quantity/UOM controls bind distinct field instances and do not convert or replace a quantity when the unit changes.

**Recovery:** failed confirmations retain visible Cancel and Try Again actions. Errors are announced inline; work remains intact. Truncated text cells are keyboard-focusable only while the string overflows and remeasure when resized. Charts have accessible names and an exact-value alternative; changing chart type preserves data.

## Elevation & Depth

Flat by default. Inline, in-flow surfaces (`Card`, `KpiTile`, `DataCard`, the `ResourceGrid` frame) are plain titled surfaces with no icon tile in their header, and carry exactly one edge treatment — the registry card's `ring-1 ring-foreground/10` — and no shadow, because stacking a shadow on a ringed surface reads as a muddy double edge. Shadow is spent only on things that actually float above page content: dialogs, sheets, popovers, dropdowns, menus, comboboxes, hover cards, and toasts. Every one of those pairs its shadow with a 1px `ring-foreground/10` — the shadow carries the lift, the ring carries the crisp edge the shadow alone would blur.

### Shadow Vocabulary

Tailwind shadow utilities from the shadcn base style:

- **Flat** (no shadow): cards, panels, inline surfaces.
- **`shadow-xs`**: subtle lift for large chrome surfaces, such as the floating sidebar variant.
- **`shadow-md`** with `ring-1 ring-foreground/10`: popovers, dropdown, context and navigation menus, select, combobox, hover card.
- **`shadow-lg`** with `ring-1 ring-foreground/10`: dialogs, sheets, toasts.
- **`shadow-xl`**: chart tooltips only, since they float over dense chart content.

### Named Rules

**The Shell-Backdrop Rule.** No surface carries a glow or blurred backdrop, including the sidebar and the content area. Blurred washes behind cards tinted the tables, added no information and slowed paint. Do not add one, and do not add per-page glows. A page that wants an accent uses a flat card.

**The Flat-By-Default Rule.** A card gets more visual presence from a stronger ring or border, never from adding a shadow. Shadow always means "temporarily on top," never "more important." An inline surface with both border and shadow is a double-edge violation — one edge treatment per surface.

## Shapes

One base radius (`--radius: 0.5rem` / 8px) drives the whole scale via `calc()` — `sm` (≈4.8px), `md` (≈6.4px), `lg` (8px), `xl` (≈11.2px) are all derived, so retuning the whole product's corner language is a one-variable change. Pruned to exactly four steps deliberately — a wider derived tail (`2xl`/`3xl`/`4xl`) existed but sat unused; a radius vocabulary should be as small as the product actually needs, not as large as `calc()` can generate. The scale is deliberately modest: buttons/inputs/chips sit at `rounded-md`/`rounded-sm`, cards/dialogs/popovers at `rounded-lg`/`rounded-xl`, and only pill-shaped status badges and the sidebar's active-item/sub-item corners reach toward fully rounded. Borders are 1px hairlines throughout; there is no decorative or thick-border treatment anywhere in the system.

**Radius Guard:** `2xl`, `3xl`, and `4xl` are explicitly forbidden in this system. The brief is a precise, understated operations tool — not a rounded consumer app. Any component needing larger radius should use `rounded-full` (9999px) for true pill shapes only.

## Typography Hierarchy Enforcements

**Monospace for Identifiers:** Document/reference identifiers (`MAT-001`, `TRF-STORE-01-...`, supplier codes, UoM codes) MUST render in `font-mono`. When these identifiers are secondary reference (not the primary content), apply `text-muted-foreground` in addition to `font-mono`. Use `TextCell`'s `mono` prop consistently across all table columns displaying codes/IDs.

**Weight Cap:** `font-bold` (700+) is forbidden in this system. The weight vocabulary stops at `font-semibold` (600). Precision reads through tracking and size steps, not heavier weights.

## Components

### Buttons

- **Shape:** `rounded-md`, `h-8` (32px) default desktop height; `xs`/`sm`/`lg`/icon-only sizes scale from `h-6` (24) to `h-9` (36). Coarse pointers receive at least 44px targets across sizes.
- **Primary:** solid `bg-primary`/`text-primary-foreground`, `hover:bg-primary/80` (a translucency fade, not a different hue).
- **Secondary:** `bg-secondary` fill, hover blends 5% of the foreground into it via `color-mix` rather than jumping to a fixed darker swatch.
- **Outline / Ghost:** border-only or borderless, filling to `bg-muted`/`bg-input` on hover and `aria-expanded`.
- **Destructive:** soft fill by default, not a solid red button. The button uses the opaque `destructive-soft` / `destructive-soft-hover` / `destructive-soft-foreground` tokens (red-50/100 with red-800 in light, red-950 with red-50 in dark; at least 6.8:1 rest and hover), because text in the same hue over a translucent wash measured only 4.0:1 light and 2.5:1 dark. Badges and alerts keep the translucent wash.
- **States:** a 2px `ring-ring/30` focus ring; a 1px downward nudge (`translate-y-px`) on `:active` for solid tactile feedback, suppressed on menu-trigger buttons.

### Chips / Badges

- **Status Badge:** fully rounded pill, soft-wash background (`bg-success/10 text-success`, etc.) with a small solid dot in the same hue — never a solid-fill badge. The color carries status; the background stays recessive.
- **Combobox Chip:** a muted rounded-rectangle tag (`bg-muted-foreground/10 text-foreground`, `rounded-md`) with an inline remove button (X icon) that fades in on hover. Distinct from a status badge: chips represent selected values, not state. Use `rounded-md`, not `rounded-full` — chips are functional, not decorative.
- **Chip vs Badge distinction:** If it's a removable filter/selection → Chip (rounded-rectangle). If it's a status indicator → Badge (pill shape).

### Cards / Containers

- **Use:** cards hold real objects: KPI tiles, list items, dashboard panels (`DataCard`), chart panels. Form sections and detail sections are never cards; they are hairline-divided `FormSection`/`DetailSection`s on the page background.
- **Header:** title, optional muted meta line, optional action on the right. No icon tile in a card header.
- **Corner Style:** `rounded-lg` (8px).
- **Background:** `bg-card` (pure white in light mode) on the warm-paper page background.
- **Shadow Strategy:** none — see Elevation. A single ring or border is the only edge treatment.
- **Internal Padding:** one shared `--card-spacing` token (16px default, 12px for the `sm` size variant) driving header/content/footer alike.

### Inputs / Fields

- **Style:** `rounded-md`, 1px `border-input`, a faint tint of the input color as background (`bg-input/10` in light mode, `bg-input/15` in dark mode), `h-8` to match button height. The border (`--input`) holds 3:1 against the card (WCAG 1.4.11); the fill is only a tint of it. The opacity difference is intentional: dark backgrounds need slightly more contrast to maintain the recessed input affordance.
- **Focus:** border shifts to `ring` color plus a 2px `ring-ring/30` halo — the same focus treatment as buttons, for a consistent "this is focused" signal across all controls.
- **Error:** `aria-invalid` swaps the border to `destructive` and adds a `ring-destructive/20` halo — no separate error-only component.

### Opacity Vocabulary

Three opacity tiers are used throughout the system for consistent translucency:

- **10%** (`/10`): Soft washes for status badges, inline tips, secondary backgrounds — never meant to draw attention
- **20%** (`/20`): Hover states, focus ring halos, input backgrounds in light mode — visible but not competing
- **30%** (`/30`): Active/expanded states, input backgrounds in dark mode, stronger hover feedback — clearly visible while still reading as transparent

Extensions beyond 30% should generally become solid fills instead (`bg-X text-X-foreground`).

### Navigation (Sidebar)

- **Style:** dark by default: `AppShell` `sidebarTone="dark"` sets `data-sidebar-tone="dark"` on `<html>`, and the `[data-sidebar-tone='dark']` block in `styles.css` gives the `--sidebar*` tokens the dark theme's values in light mode too (ref-001: a dark sidebar beside the page). It sits on `<html>` because the mobile sidebar is a portaled sheet. `sidebarTone="theme"` lets the sidebar follow the page theme. Content inside the sidebar uses `sidebar-*` tokens only (`text-sidebar-foreground/70` for secondary text, `bg-sidebar-accent` for the avatar), never `muted-foreground` or `bg-background`, and the sidebar logo is the transparent mark. Collapsible to an icon rail with tooltips (`components/ikki/app-shell/app-sidebar.tsx`). Five workspaces: Operations, POS, Inventory, Catalog, Settings; the group holding the current page gets a dot and a bolder label, and the header shows it as a chip. The location switcher and the one global search live in the app header (not the sidebar); the footer holds the user menu. `/pos/new-order` leaves the sidebar for a checkout shell (`pos-shell.tsx`) with location, shift and search in its header.
- **Default / Hover:** `sidebar-foreground` text; hover fills `sidebar-accent`.
- **Active:** `bg-sidebar-primary` + `font-medium` + `text-sidebar-primary-foreground` (emerald), the One-Primary Rule's "selected" case, distinct from hover's `sidebar-accent`. It is applied through a `data-active:` className in the ikki wrapper (`app-sidebar.tsx`); `components/ui/sidebar.tsx` stays 1:1 with the registry.
- **Active sub-item:** stays on the lighter `sidebar-accent` treatment, one tier below the top-level active state — a deliberate hierarchy, not an oversight.
- **Mobile:** collapses into an off-canvas `Sheet` rather than an icon rail.

### Dialog (signature anatomy)

Three horizontal bands rather than one undifferentiated padded box: a `bg-muted/40` header and footer, each separated from the plain body by a hairline divider, with the dialog's own `rounded-xl` corners clipped onto the header/footer bands via `overflow-hidden`. Deliberately **not** applied to `AlertDialog`, whose compact icon-led confirm card stays bandless so it still reads as a quick yes/no rather than a form surface.

## Do's and Don'ts

### Do:

- **Do** theme browser-native surfaces (text selection, scrollbars) from the same semantic tokens as everything else (`::selection`, `::-webkit-scrollbar-thumb` in `styles.css`) — an unthemed OS-blue selection or gray scrollbar is the cheapest tell that a page was assembled, not built.
- **Do** give horizontally-scrollable regions an edge-fade "scroll shadow" (`.data-table-horizontal-scroll` in `styles.css`) rather than a dead-end cutoff — it appears only on the side that still has unscrolled content.
- **Do** reference semantic tokens (`bg-primary`, `text-muted-foreground`, `border-sidebar-border`) — never hardcode a hex/oklch value in a component; `apps/web/src/styles.css` is the single source of truth.
- **Do** use the soft-wash pattern (`bg-X/10 text-X`) for inline status content (badges, tips, alerts); reserve solid `bg-X text-X-foreground` for when the fill itself IS the solid status color.
- **Do** right-align numeric table columns with `font-mono tabular-nums`; keep text columns left-aligned.
- **Do** give every query-backed table all three states — loading (skeleton), empty (`EmptyState`), error (`PageError` + retry, checked _before_ the empty check).
- **Do** use `font-semibold tracking-tight` for anything functioning as a title, at the size matching its tier (page vs. section) — regardless of HTML tag.
- **Do** render document/reference identifiers (`MAT-001`, `TRF-STORE-01-...`, supplier/UoM codes) in `font-mono`, muted when they're a secondary reference — the precision-instrument cue that marks something as an exact identifier, not prose. `TextCell`'s `mono` prop is the sanctioned way; apply it to every list column holding a code, not just some.
- **Do** keep the radius vocabulary at exactly four derived steps (`sm`/`md`/`lg`/`xl`) plus `full` for pills — a system earns a new radius step only when a real surface needs it, not because `calc()` can generate one.
- **Do** pair shadow with `ring-1 ring-foreground/10` on floating surfaces — the shadow carries the lift, the ring carries the crisp edge.

### Don't:

- **Don't** raise the base radius for a "softer" feel — the brief is a precise, understated operations tool, not a rounded consumer app.
- **Don't** use `rounded-2xl`, `rounded-3xl`, or `rounded-4xl` — these are explicitly forbidden; stay within the four-step scale or use `rounded-full` for true pills.
- **Don't** stack a shadow on top of a ring or border for inline surfaces (`Card`, `KpiTile`, `DataCard`, `ResourceGrid`) — one edge treatment per surface; reach for a stronger ring or border before a shadow.
- **Don't** use `font-medium` on anything meant to read as a title — that weight is reserved for labels, legends, and emphasized data, a different tier.
- **Don't** reach for `font-bold` (700+) anywhere — the system caps at `font-semibold` (600). Precision reads through tracking and size steps, not heavier weight; this product has never used a bolder weight and should stay that way.
- **Don't** add a glow or backdrop to a page or the content area; see the Shell-Backdrop Rule.
- **Don't** treat the POS module's existing screens as a styling reference — per `apps/web/PRODUCT.md`, POS is out of scope for product direction.
- **Don't** apply shadow to inline/content surfaces — shadow is reserved for things that float above the page (dialogs, menus, tooltips), never for cards or containers in flow.

## Page templates

Every authenticated page is one of these. Do not hand-build a page header, a location gate, a stat row or a form card.

| Page             | Template (`components/shared`, `components/ikki`)    | Notes                                                                                     |
| ---------------- | ---------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| List             | `EntityListPage`                                     | Built on `ResourceGrid`; optional status `tabs`. `embedded` inside a tab panel (`h2`).    |
| Create / edit    | `EntityEditorPage` + `FormSection`                   | Two-column sections on `lg+`, no aside, no Back button; one action bar at the bottom.     |
| Detail           | `DetailPage` + `DetailSection`                       | Same grammar as `FormSection`, so view and edit share one layout.                         |
| Detail in place  | `RecordSheet` (+ `StatusFlow`)                       | Right sheet over its list, same `?id=` URL. Receiving, transfers, stock count, audit.     |
| Settings detail  | `SettingsGroup` + `SettingsRow` in a `DetailSection` | Company, location, user and role detail. 12rem label column; stacked on phones.           |
| Wizard           | `WizardPage`                                         | Receiving, transfers.                                                                     |
| Needs a location | `LocationRequiredPage`                               | Offers one-click location buttons.                                                        |
| Anything else    | `PageShell`                                          | One `h1` per page.                                                                        |
| Stat row         | `KpiStrip` + `KpiTile`                               | No icons. Two per row on phones, four, five or six on desktop; optional trend, sparkline. |
| Card with header | `DataCard`                                           | Dashboard and chart panels only; not for form or detail sections.                         |

Forms follow `docs/web/08-form-design.md`. Submit is never disabled for invalid input, only while a request is in flight. Mark optional fields with " (optional)" at the end of the label string, not the placeholder; the field adapters render it muted (`FieldLabelText`).

## Stack (match it, do not reinvent)

- shadcn/ui style `base-mira` on **Base UI** (`@base-ui/react`), not Radix. Compose with the `render` prop, never `asChild`.
- Tailwind v4, CSS-first config in `src/styles.css`. No `tailwind.config.*`.
- `components/ui` holds the owned primitives. `components/reui` holds richer composites (data-grid, filters, stepper, timeline). Extend a primitive in place; do not fork it into a route file. Add from a registry (`bunx shadcn@latest add ...`) only when the component is genuinely missing.
- Tables: TanStack Table + `reui/data-grid`. Forms: TanStack Form. Icons: lucide-react. Class merging: `cn()` from the `cn` package (shadcn base style); variants with `cva`.

## Tokens

- Colors are OKLCH variables in `src/styles.css` under `:root` and `.dark`, exposed through `@theme inline`. Every new token in `:root` needs a `.dark` counterpart.
- Never write a hex, rgb or oklch literal in a component. Use semantic utilities (`bg-background`, `text-muted-foreground`, `border-input`, `bg-primary`, `ring-ring`).
- Charts use `--chart-1..5`; the sidebar uses `--sidebar-*`. Reuse them.
- One radius system off `--radius`: `rounded-md` / `rounded-lg`. No ad-hoc radii.

## App UI patterns

- **Tables:** server-driven through `useResourceList` / `useServerTable` with URL state. Skeleton loading, a composed `EmptyState`, and an inline `PageError` with retry. Never a bare spinner.
- **Forms:** label above the control, helper and error text below (`Field`). Buttons state the verb ("Create supplier"); the success toast echoes it ("Supplier created").
- **Density:** group with `border`, `divide-y` and spacing before nested cards. Shadow only for dialogs and popovers.
- **Motion:** only in response to a user action, through the primitive's own transitions or `tw-animate-css`. No decorative scroll animation.
- **Sidebar search** looks like a muted search field (`bg-sidebar-accent/50`), not a nav item. It shows the `⌘K` hint, and a tooltip when collapsed.

## Quality floor

- Verify light and dark. A hierarchy that reads in light must read in dark.
- WCAG AA contrast on text, buttons, inputs and focus rings. Visible keyboard focus (`focus-visible:ring-*`). Respect `prefers-reduced-motion`.
- Run `bun run verify` in `apps/web` before finishing UI work.
