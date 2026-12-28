import { createFileRoute } from '@tanstack/react-router'

import { PageHeader } from '@/components/ikki'
import { PageSection } from '@/components/shared'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

export const Route = createFileRoute('/design-system/foundations')({
	component: FoundationsPage,
})

const TYPE_SCALE = [
	{
		token: 'text-xl',
		px: 20,
		use: 'Page title, one per page (semibold, tracking-tight)',
		cls: 'text-xl font-semibold tracking-tight',
	},
	{
		token: 'text-sm',
		px: 14,
		use: 'Section title (semibold)',
		cls: 'text-sm font-semibold tracking-tight',
	},
	{ token: 'text-sm', px: 14, use: 'Body prose', cls: 'text-sm' },
	{ token: 'text-sm', px: 13, use: 'Controls, menu items, table cells', cls: 'text-sm' },
	{ token: 'text-xs', px: 12, use: 'Captions, hints, timestamps', cls: 'text-xs' },
	{
		token: 'text-xs',
		px: 11,
		use: 'Micro labels: kbd hints, chart ticks',
		cls: 'text-xs',
	},
] as const

const CONTROL_HEIGHTS = [
	{ name: 'xs', token: 'h-6', px: 24, button: 'xs', icon: 'icon-xs' },
	{ name: 'sm', token: 'h-7', px: 28, button: 'sm', icon: 'icon-sm' },
	{ name: 'default', token: 'h-8', px: 32, button: 'default', icon: 'icon' },
	{ name: 'lg', token: 'h-9', px: 36, button: 'lg', icon: 'icon-lg' },
] as const

const SPACING = [
	{ step: 1, use: 'Icon to text, label to hint' },
	{ step: 2, use: 'Label to control, button groups' },
	{ step: 4, use: 'Field gap, title to content' },
	{ step: 8, use: 'Section padding (py-8), page block gap' },
	{ step: 12, use: 'Title column to fields on lg+ (gap-x-12)' },
] as const

const PAGE_WIDTHS = [
	{
		token: 'max-w-4xl · 56rem',
		use: 'Readable: forms, detail and settings pages',
		cls: 'w-full max-w-[56%]',
	},
	{ token: 'none · wide', use: 'Lists and tables use the full content width', cls: 'w-full' },
] as const

const RADII = [
	{ token: 'rounded-sm', use: 'Kbd, small chips' },
	{ token: 'rounded-md', use: 'Buttons, inputs, chips' },
	{ token: 'rounded-lg', use: 'Cards, panels' },
	{ token: 'rounded-xl', use: 'Dialogs, sheets' },
	{ token: 'rounded-full', use: 'Status pills, avatars' },
] as const

const SHADOWS = [
	{ token: 'none', cls: '', use: 'Inline surfaces: one hairline border' },
	{ token: 'shadow-sm', cls: 'shadow-sm ring-1 ring-foreground/10', use: 'Large chrome' },
	{ token: 'shadow-md', cls: 'shadow-md ring-1 ring-foreground/10', use: 'Popovers, menus' },
	{
		token: 'shadow-lg',
		cls: 'shadow-lg ring-1 ring-foreground/10',
		use: 'Dialogs, sheets, toasts',
	},
] as const

function FoundationsPage() {
	return (
		<div className="space-y-10">
			<PageHeader
				title="Foundations"
				description="The scales every component draws from. Change a token in styles.css and every control follows."
			/>

			<PageSection
				id="type-scale"
				title="Type scale"
				description="Geist for text, Geist Mono for identifiers and amounts. Weights stop at semibold."
			>
				<div className="divide-y rounded-lg border bg-card">
					{TYPE_SCALE.map((row) => (
						<div
							key={row.token}
							className="grid items-baseline gap-2 px-4 py-3 sm:grid-cols-[10rem_1fr_2fr]"
						>
							<code className="font-mono text-xs text-muted-foreground">
								{row.token} · {row.px}px
							</code>
							<p className={row.cls}>Kopi Arabica 24,5 kg</p>
							<p className="text-xs text-muted-foreground">{row.use}</p>
						</div>
					))}
					<div className="grid items-baseline gap-2 px-4 py-3 sm:grid-cols-[10rem_1fr_2fr]">
						<code className="font-mono text-xs text-muted-foreground">font-mono · tnum</code>
						<p className="font-mono text-sm tabular-nums">MAT-0042 · 1.250,00</p>
						<p className="text-xs text-muted-foreground">
							Codes and numeric columns. Slashed zero and tabular figures apply only here.
						</p>
					</div>
				</div>
			</PageSection>

			<PageSection
				id="control-height"
				title="Control height"
				description="Control heights use the shadcn size scale (h-6 to h-9). Coarse pointers lift every control to 44px."
			>
				<div className="divide-y rounded-lg border bg-card">
					{CONTROL_HEIGHTS.map((row) => (
						<div key={row.name} className="flex flex-wrap items-center gap-3 px-4 py-3">
							<code className="w-40 font-mono text-xs text-muted-foreground">
								{row.token} · {row.px}px
							</code>
							<Button size={row.button}>Simpan</Button>
							<Button size={row.button} variant="outline">
								Batal
							</Button>
							{row.name === 'default' && <Input className="w-48" placeholder="Cari bahan…" />}
						</div>
					))}
				</div>
			</PageSection>

			<PageSection
				id="comfortable-density"
				title="Comfortable density"
				description="POS pages set data-density='comfortable' on the shell's main element: buttons, inputs, tabs and menu items grow to 44px for touch. The same controls below sit inside that attribute."
			>
				<div
					data-density="comfortable"
					className="flex flex-wrap items-center gap-3 rounded-lg border bg-card px-4 py-3"
				>
					<Button>Simpan</Button>
					<Button variant="outline">Batal</Button>
					<Input className="w-48" placeholder="Cari menu…" />
				</div>
			</PageSection>
			<PageSection
				id="primary"
				title="Primary"
				description="Emerald is the one accent: primary actions, focus rings and the active sidebar item. Light mode uses emerald-700 so white text passes AA; dark mode uses emerald-500 with emerald-950 text."
			>
				<div className="grid gap-3 sm:grid-cols-3">
					<div className="flex min-h-20 items-end rounded-lg bg-primary p-3 text-primary-foreground">
						<span className="text-sm font-medium">Primary</span>
					</div>
					<div className="flex min-h-20 items-end rounded-lg bg-sidebar-primary p-3 text-sidebar-primary-foreground">
						<span className="text-sm font-medium">Sidebar primary</span>
					</div>
					<div className="flex min-h-20 items-end rounded-lg border bg-card p-3 ring-[3px] ring-ring/50">
						<span className="text-sm font-medium">Focus ring</span>
					</div>
				</div>
			</PageSection>
			<PageSection
				id="spacing"
				title="Spacing"
				description="Layout uses five steps: 4, 8, 16, 32 and 48px (gap-1, 2, 4, 8, 12). Avoid half steps (1.5, 2.5) in new code."
			>
				<div className="divide-y rounded-lg border bg-card">
					{SPACING.map(({ step, use }) => (
						<div
							key={step}
							className="grid items-center gap-2 px-4 py-3 sm:grid-cols-[10rem_4rem_1fr]"
						>
							<code className="font-mono text-xs text-muted-foreground">
								gap-{step} · {step * 4}px
							</code>
							<div className="h-3 rounded-sm bg-primary/70" style={{ width: `${step * 4}px` }} />
							<p className="text-xs text-muted-foreground">{use}</p>
						</div>
					))}
				</div>
			</PageSection>
			<PageSection
				id="page-width"
				title="Page width"
				description="Two widths, both left-aligned to the page header edge; never centered with mx-auto."
			>
				<div className="divide-y rounded-lg border bg-card">
					{PAGE_WIDTHS.map((row) => (
						<div
							key={row.token}
							className="grid items-center gap-2 px-4 py-3 sm:grid-cols-[10rem_1fr]"
						>
							<code className="font-mono text-xs text-muted-foreground">{row.token}</code>
							<div className="space-y-1">
								<div className={`h-3 rounded-sm bg-primary/70 ${row.cls}`} />
								<p className="text-xs text-muted-foreground">{row.use}</p>
							</div>
						</div>
					))}
				</div>
			</PageSection>

			<PageSection
				id="radius"
				title="Radius"
				description="Four derived steps plus full. 2xl and up are forbidden."
			>
				<div className="grid gap-3 sm:grid-cols-5">
					{RADII.map((r) => (
						<div key={r.token} className="space-y-2">
							<div className={`h-16 border bg-card ${r.token}`} />
							<code className="block font-mono text-xs">{r.token}</code>
							<p className="text-xs text-muted-foreground">{r.use}</p>
						</div>
					))}
				</div>
			</PageSection>

			<PageSection
				id="elevation"
				title="Elevation"
				description="Shadow means temporarily on top. Always paired with a 10% ring."
			>
				<div className="grid gap-4 rounded-lg bg-background p-4 sm:grid-cols-4">
					{SHADOWS.map((s) => (
						<div key={s.token} className="space-y-2">
							<div className={`h-16 rounded-lg bg-popover ${s.cls || 'border'}`} />
							<code className="block font-mono text-xs">{s.token}</code>
							<p className="text-xs text-muted-foreground">{s.use}</p>
						</div>
					))}
				</div>
			</PageSection>
		</div>
	)
}
