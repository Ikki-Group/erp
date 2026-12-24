# Design

Visual authority for `apps/web`: a dense, calm back-office tool for F&B operators. Token values live in `apps/web/src/styles.css`; if this file and the CSS disagree, the CSS wins. Component choice: `docs/web/09-component-guide.md`. Product context: `apps/web/PRODUCT.md`. Live catalog: `/design-system` (http://localhost:4002/design-system).

This is an ERP application UI (dashboards, tables, forms), not a marketing site. Optimize for clarity, density and consistency; no hero animations or editorial layout.

## Viewports

Primary: 1474x986 desktop (back office). Secondary: 390x844 (phone or tablet). Check light and dark.

## Overview

**Creative North Star: "Warm Precision"**

Ikki ERP reads as a quiet, confident operations tool, not a dashboard trying to impress. Its personality comes from a warm-neutral paper tone standing in for the usual cold grays, a single restrained forest-green accent that marks what matters (primary actions, active state, focus), and a deliberate refusal of consumer-app signals: no glassmorphism, no oversized stat tiles, no soft rounded-pill everything. Density and legibility are the point — this is for staff running shifts and counting stock, often for hours at a stretch, not for a marketing screenshot.

Depth is nearly flat by construction: working surfaces (cards, panels) carry a single hairline border and no shadow. Shadow is spent only where something genuinely floats above the page — dialogs, menus, toasts — so its appearance always means "this is temporarily on top," never "this is a nicer card." The one deliberate softness is the sidebar glow (see the Shell-Backdrop Rule under Elevation & Depth); the content area is flat.

**Structural influence (color untouched):** the system's precision vocabulary — hairline-border elevation over shadow stacks, a tight derived radius scale, weight capped at semibold, monospace for exact identifiers — is deliberately aligned with the "midnight precision instrument" school (Linear/Vercel/Raycast-style systems). The brief is explicit: adopt and improve on that structural discipline, never its dark/acid-lime color world. Every token in this file's frontmatter stays Warm Precision's own.

**Confirmed anti-references:** glassmorphism, oversized/padded dashboard cards, a softened/rounded-consumer radius scale, decorative shadows on inline content.

**Key Characteristics:**

- Warm-neutral paper background instead of gray; pure-white working surfaces on top of it.
- One brand accent (forest green), used sparingly — it marks action and active state, not decoration.
- Flat by default; shadow is reserved for floating overlays only.
- Small type (13px controls and cells, 12px captions) with a 1.25rem line-height, so dense tabular data stays legible instead of feeling cramped.
- Document/reference identifiers (material codes, transfer/receiving/opname numbers) render in monospace — the precision-instrument cue for "this is an exact identifier."

## Colors

Built in OKLCH for perceptually-even lightness control across both themes. The palette reads as warm paper and ink, with status colors kept deliberately legible as text, not just as saturated fills.

### Primary

- **Forest Green** (`oklch(0.4 0.075 148)`): the one brand accent — primary buttons, links, the active nav item, the focus ring. Used sparingly; its rarity is what makes it read as "this is the action."

### Secondary

- **Charcoal-Green** (`oklch(0.22 0.025 155)`): same hue family as primary, pushed dark and desaturated. Base fill for the sidebar and the login page's hero panel (`invert`/`invert-foreground`) — ties the two unauthenticated/authenticated brand surfaces together.

### Tertiary

- **Clay/Terracotta** (`oklch(0.68 0.14 50)`): a decorative warm highlight (`accent-warm`) — used only for ambient glows and incidental warmth (e.g. the login hero's second orb). Never used as a status color.

### Neutral

- **Warm Paper** (`oklch(0.975 0.006 85)`): app background — a warm off-white, not a cold gray.
- **Warm Charcoal** (`oklch(0.24 0.016 85)`): body text — warm near-black, not pure black.
- **Card White** (`oklch(1 0 0)`): working surfaces (`card`, `popover`) sit on pure white, one step lighter than the paper background behind them.
- **Hairline Border** (`oklch(0.885 0.009 85)`): the only edge treatment on inline surfaces — see Elevation.

### Status colors

- **Amber** (`~70°`, `warning`), **Blue-Violet** (`~258°`, `info`), **Warm Red** (`~25°`, `destructive`), and a `success` green from the same family as primary (`~150°`). `info`'s hue is deliberately cool so it reads as neutral/informational rather than competing visually with `success`.

### Named Rules

**The `-foreground` Rule.** `X-foreground` is the text/icon color for when the background IS a solid `X`. A soft 5–10%-opacity wash (badges, inline tips, alerts) uses the base color directly as text instead (`bg-destructive/10 text-destructive`), never `text-destructive-foreground` on a soft background. This applies to every semantic color, not just status colors.

**The One-Accent Rule.** Forest green is the only color that means "action" or "selected." Clay/terracotta is warmth, not meaning — it never appears on an interactive element a user is meant to act on.

**The Light/Dark Hue Swap.** The sidebar and `invert` surfaces are charcoal-green in light mode but switch to the same warm-neutral hue as the page background (just darker) in dark mode — once the page itself is dark, a differently-hued dark sidebar reads as a clashing surface rather than a deliberate one. `sidebar-primary`/`sidebar-ring` keep carrying green in both themes so the brand accent isn't lost.

## Typography

**Display/Body/Label Font:** Geist Variable (variable weight sans-serif), with a system-sans fallback. Identifiers and numeric columns use Geist Mono Variable (`font-mono`); slashed zero and tabular figures apply only there and on `tabular-nums`. One sans family for the whole product — `font-heading` is currently just an alias for `font-sans`, kept distinct in code so a future display face can be swapped centrally without touching components.

**Character:** Plain and quiet — the typographic voice carries almost no personality of its own, so the color and spacing system can do the work. The one firm rule is weight, not face: anything that _functions_ as a title is `font-semibold tracking-tight`, regardless of its HTML tag.

### Hierarchy

- **Page title** (`font-semibold`, `text-lg`/18px, `tracking-tight`): one per page — `PageHeader`, `FormPage`, `WizardPage`, `NotFound`.
- **Section/panel title** (`font-semibold`, `text-sm`/14px, `tracking-tight`): `PageSection`, card/dialog/alert titles, and any ad-hoc grouping heading.
- **Body** (`text-sm`/14px prose; `text-ui`/13px for buttons, inputs, menu items and table cells): paragraph text, table cells, form controls.
- **Micro** (`text-caption`/11px): kbd hints and chart ticks only. No arbitrary `text-[..]` sizes.
- **Caption/meta** (`text-xs`, `text-muted-foreground`): descriptions under a title, field hints, timestamps.
- **Field label** (`text-xs`–`text-sm`, `font-medium`): intentionally lighter than a title — never bumped to semibold.

### Named Rules

**The Title-Weight Rule.** `font-semibold tracking-tight` is reserved for things functioning as titles. `font-medium` is reserved for labels, legends, and emphasized data (e.g. a detail list's value column) — a different tier that must not be confused with a title by matching its weight.

**The Small-but-Breathing Rule.** Interactive and tabular surfaces default to small type (13px, `text-ui`) with its built-in 20px line-height rather than the tight default — so dense, numbers-heavy screens stay legible instead of feeling cramped.

## Layout

Density-first: controls default to a compact height (buttons/inputs at 32px, `h-ctl`; scale `h-ctl-xs` 24, `-sm` 28, `-lg` 36, defined as `--spacing-ctl-*` in `styles.css`, so density is one edit), and cards use a `--card-spacing` custom property (16px default, 12px in the `sm` card variant) that every card-adjacent part (header/content/footer) shares, so tightening a card's density is one variable change. Numeric table columns are right-aligned with `font-mono tabular-nums`; text columns stay left-aligned. The sidebar is a fixed 16rem (18rem on mobile, as an overlay sheet), collapsible to a 3rem icon rail. Dialogs cap at `sm` max-width (desktop) and go full-width minus a 2rem gutter below that — there is no wide/full-screen dialog variant in the current system.

**Input-aware density:** compact sizes above apply to fine pointers. On `(pointer: coarse)`, shared buttons, input/select/combobox controls, numeric steppers, checkbox/radio/switch roots, and menu actions reserve at least 44px targets. Small visual indicators remain centered inside real layout space; invisible overlapping hit areas are not the density strategy. Toolbars wrap and tables scroll horizontally. Charts and their cards use shrinkable width boundaries rather than overflowing a narrow viewport.

**Accessible fields:** adapters generate unique IDs and connect labels, descriptions, and errors to the actual control. Explicit IDs remain supported. Placeholder text uses full `muted-foreground`; it is supplementary guidance, never the label. Compound quantity/UOM controls bind distinct field instances and do not convert or replace a quantity when the unit changes.

**Recovery:** failed confirmations retain visible Cancel and Try Again actions. Errors are announced inline; work remains intact. Truncated text cells are keyboard-focusable only while the string overflows and remeasure when resized. Charts have accessible names and an exact-value alternative; changing chart type preserves data.

## Elevation & Depth

Flat by default. Inline, in-flow surfaces (`Card`, `StatCard`, `DataCard`) carry exactly one edge treatment — a hairline `border`, no shadow — because stacking a shadow on a bordered surface reads as a muddy double edge. Shadow is spent only on things that actually float above page content: dialogs, sheets, popovers, dropdowns, menus, comboboxes, hover cards, and toasts. Every one of those pairs its shadow with a 1px `ring-foreground/10` — the shadow carries the lift, the ring carries the crisp edge the shadow alone would blur.

### Shadow Vocabulary

Explicit tokens for elevation hierarchy (defined in `styles.css`):

- **Floating-sm** (`shadow-floating-sm`): subtle lift for large chrome surfaces — the optional "floating" sidebar variant, `SidebarInset` container.
- **Floating-md** (`shadow-floating-md` + `ring-1 ring-foreground/10`): standard floating overlays — popovers, dropdown/context/navigation menus, select, combobox, hover card. Apply as `shadow-md ring-1 ring-foreground/10` until Tailwind utilities are updated.
- **Floating-lg** (`shadow-floating-lg` + `ring-1 ring-foreground/10`): heavy floating surfaces — dialogs, sheets, toasts. Apply as `shadow-lg ring-1 ring-foreground/10`.
- **Tooltip-xl** (`shadow-tooltip-xl`): chart tooltips only — the one place a heavier shadow is used, since it floats over dense chart content. Apply as `shadow-xl`.

### Named Rules

**The Shell-Backdrop Rule.** Only the sidebar carries a glow (`SidebarNav`: two blurred low-opacity circles as the first child of `<Sidebar>`, no `z-index`, so it paints above the panel fill and below the nav). The content area has no backdrop; blurred washes behind cards tinted the tables, added no information and slowed paint. Do not reintroduce one and do not add per-page glows. A page that wants an accent uses a flat card.

**The Flat-By-Default Rule.** A card gets more visual presence from a stronger border (`hover:border-foreground/15`), never from adding a shadow. Shadow always means "temporarily on top," never "more important." An inline surface with both border and shadow is a double-edge violation — one edge treatment per surface.

## Shapes

One base radius (`--radius: 0.5rem` / 8px) drives the whole scale via `calc()` — `sm` (≈4.8px), `md` (≈6.4px), `lg` (8px), `xl` (≈11.2px) are all derived, so retuning the whole product's corner language is a one-variable change. Pruned to exactly four steps deliberately — a wider derived tail (`2xl`/`3xl`/`4xl`) existed but sat unused; a radius vocabulary should be as small as the product actually needs, not as large as `calc()` can generate. The scale is deliberately modest: buttons/inputs/chips sit at `rounded-md`/`rounded-sm`, cards/dialogs/popovers at `rounded-lg`/`rounded-xl`, and only pill-shaped status badges and the sidebar's active-item/sub-item corners reach toward fully rounded. Borders are 1px hairlines throughout; there is no decorative or thick-border treatment anywhere in the system.

**Radius Guard:** `2xl`, `3xl`, and `4xl` are explicitly forbidden in this system. The brief is a precise, understated operations tool — not a rounded consumer app. Any component needing larger radius should use `rounded-full` (9999px) for true pill shapes only.

## Typography Hierarchy Enforcements

**Monospace for Identifiers:** Document/reference identifiers (`MAT-001`, `TRF-STORE-01-...`, supplier codes, UoM codes) MUST render in `font-mono`. When these identifiers are secondary reference (not the primary content), apply `text-muted-foreground` in addition to `font-mono`. Use `TextCell`'s `mono` prop consistently across all table columns displaying codes/IDs.

**Weight Cap:** `font-bold` (700+) is forbidden in this system. The weight vocabulary stops at `font-semibold` (600). Precision reads through tracking and size steps, not heavier weights.

## Components

### Buttons

- **Shape:** `rounded-md` (≈6.4px), `h-ctl` (32px) default desktop height; `xs`/`sm`/`lg`/icon-only sizes scale from `h-ctl-xs` (24) to `h-ctl-lg` (36). Coarse pointers receive at least 44px targets across sizes.
- **Primary:** solid `bg-primary`/`text-primary-foreground`, `hover:bg-primary/80` (a translucency fade, not a different hue).
- **Secondary:** `bg-secondary` fill, hover blends 5% of the foreground into it via `color-mix` rather than jumping to a fixed darker swatch.
- **Outline / Ghost:** border-only or borderless, filling to `bg-muted`/`bg-input` on hover and `aria-expanded`.
- **Destructive:** soft-wash by default (`bg-destructive/10 text-destructive`), not a solid red button — follows the `-foreground` rule's soft-wash branch.
- **States:** a 2px `ring-ring/30` focus ring; a 1px downward nudge (`translate-y-px`) on `:active` for solid tactile feedback, suppressed on menu-trigger buttons.

### Chips / Badges

- **Status Badge:** fully rounded pill, soft-wash background (`bg-success/10 text-success`, etc.) with a small solid dot in the same hue — never a solid-fill badge. The color carries status; the background stays recessive.
- **Combobox Chip:** a muted rounded-rectangle tag (`bg-muted-foreground/10 text-foreground`, `rounded-md`) with an inline remove button (X icon) that fades in on hover. Distinct from a status badge: chips represent selected values, not state. Use `rounded-md`, not `rounded-full` — chips are functional, not decorative.
- **Chip vs Badge distinction:** If it's a removable filter/selection → Chip (rounded-rectangle). If it's a status indicator → Badge (pill shape).

### Cards / Containers

- **Corner Style:** `rounded-lg` (8px).
- **Background:** `bg-card` (pure white in light mode) on the warm-paper page background.
- **Shadow Strategy:** none — see Elevation. A single `border` is the only edge treatment.
- **Internal Padding:** one shared `--card-spacing` token (16px default, 12px for the `sm` size variant) driving header/content/footer alike.

### Inputs / Fields

- **Style:** `rounded-md`, 1px `border-input`, a faint tint of the input color as background (`bg-input/10` in light mode, `bg-input/15` in dark mode), `h-ctl` to match button height. The border (`--input`) holds 3:1 against the card (WCAG 1.4.11); the fill is only a tint of it. The opacity difference is intentional: dark backgrounds need slightly more contrast to maintain the recessed input affordance.
- **Focus:** border shifts to `ring` color plus a 2px `ring-ring/30` halo — the same focus treatment as buttons, for a consistent "this is focused" signal across all controls.
- **Error:** `aria-invalid` swaps the border to `destructive` and adds a `ring-destructive/20` halo — no separate error-only component.

### Opacity Vocabulary

Three opacity tiers are used throughout the system for consistent translucency:

- **10%** (`/10`): Soft washes for status badges, inline tips, secondary backgrounds — never meant to draw attention
- **20%** (`/20`): Hover states, focus ring halos, input backgrounds in light mode — visible but not competing
- **30%** (`/30`): Active/expanded states, input backgrounds in dark mode, stronger hover feedback — clearly visible while still reading as transparent

Extensions beyond 30% should generally become solid fills instead (`bg-X text-X-foreground`).

### Navigation (Sidebar)

- **Style:** charcoal-green fill in light mode, warm-neutral (matching the page background, just darker) in dark mode — see Named Rules under Colors.
- **Default / Hover:** `sidebar-foreground` text; hover fills `sidebar-accent`.
- **Active:** `bg-sidebar-primary` + `font-medium` + `text-sidebar-primary-foreground` — the one-accent rule's "selected" case, visually distinct from hover's `sidebar-accent`. (Fixed in `components/ui/sidebar.tsx`'s `sidebarMenuButtonVariants` — it previously fell back to `sidebar-accent`, the same token as hover; `sidebar-primary` was defined but unused outside a decorative blur and a catalog swatch.)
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
- **Don't** stack a shadow on top of a border for inline surfaces (`Card`, `StatCard`, `DataCard`) — one edge treatment per surface; reach for a stronger border before a shadow.
- **Don't** use `font-medium` on anything meant to read as a title — that weight is reserved for labels, legends, and emphasized data, a different tier.
- **Don't** reach for `font-bold` (700+) anywhere — the system caps at `font-semibold` (600). Precision reads through tracking and size steps, not heavier weight; this product has never used a bolder weight and should stay that way.
- **Don't** add a glow or backdrop to a page or the content area; see the Shell-Backdrop Rule.
- **Don't** treat the POS module's existing screens as a styling reference — per `apps/web/PRODUCT.md`, POS is out of scope for product direction.
- **Don't** apply shadow to inline/content surfaces — shadow is reserved for things that float above the page (dialogs, menus, tooltips), never for cards or containers in flow.

## Page templates

Every authenticated page is one of these. Do not hand-build a page header, a location gate, a stat row or a form card.

| Page             | Template (`components/shared`)     | Notes                                                                         |
| ---------------- | ---------------------------------- | ----------------------------------------------------------------------------- |
| List             | `EntityListPage`                   | `embedded` inside a tab panel (title becomes `h2`).                           |
| Create / edit    | `EntityEditorPage` + `FormSection` | `aside={<FormAside />}` for guidance on `lg+`; never put required info there. |
| Detail           | `DetailPage` + `DetailSection`     |                                                                               |
| Wizard           | `WizardPage`                       | Receiving, transfers.                                                         |
| Needs a location | `LocationRequiredPage`             | Offers one-click location buttons.                                            |
| Anything else    | `PageShell`                        | One `h1` per page.                                                            |
| Stat row         | `StatGrid` + `StatCard`            | Two per row on phones, four on desktop.                                       |
| Card with header | `DataCard`                         | Same family as `FormSection`.                                                 |

Forms follow `docs/web/08-form-design.md`. Submit is never disabled for invalid input, only while a request is in flight. Mark optional fields with "(opsional)" in the label, not the placeholder.

## Stack (match it, do not reinvent)

- shadcn/ui style `base-mira` on **Base UI** (`@base-ui/react`), not Radix. Compose with the `render` prop, never `asChild`.
- Tailwind v4, CSS-first config in `src/styles.css`. No `tailwind.config.*`.
- `components/ui` holds the owned primitives. `components/reui` holds richer composites (data-grid, filters, stepper, timeline). Extend a primitive in place; do not fork it into a route file. Add from a registry (`bunx shadcn@latest add ...`) only when the component is genuinely missing.
- Tables: TanStack Table + `reui/data-grid`. Forms: TanStack Form. Icons: lucide-react. Class merging: `cn()` from `@/lib/utils`; variants with `cva`.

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
