import { useEffect, useRef, useState } from 'react'

import { createFileRoute } from '@tanstack/react-router'

import { cn } from 'cn'
import {
	ArchiveIcon,
	CopyIcon,
	DownloadIcon,
	EditIcon,
	EyeIcon,
	FilterIcon,
	PlusIcon,
	PrinterIcon,
	SaveIcon,
	TrashIcon,
} from 'lucide-react'

import { PageHeader } from '@/components/ikki'
import { ActionMenu, LoadingButton, PageSection } from '@/components/shared'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Separator } from '@/components/ui/separator'
import { Switch } from '@/components/ui/switch'

export const Route = createFileRoute('/design-system/buttons')({
	component: ButtonsPage,
})

const BUTTON_VARIANTS = ['default', 'outline', 'secondary', 'ghost', 'destructive', 'link'] as const

function ButtonsPage() {
	return (
		<div className="space-y-10">
			<PageHeader
				title="Buttons & Actions"
				description="Interactive controls — buttons, badges, loading states, and action menus."
			/>

			{/* ─── BUTTONS ─── */}
			<PageSection
				title="Buttons"
				description="Variant × size. Icon-only buttons use the icon-* size scale (icon-xs/sm/default/lg). Inline icons inherit the button size via --btn-icon, so leave them without a size class."
			>
				<div className="space-y-6">
					<p className="max-w-2xl text-sm text-muted-foreground">
						Use one primary action per task. Keep supporting actions outline or ghost, and reserve
						destructive for irreversible changes. Name icon-only actions with an accessible label.
						Desktop controls stay compact; on coarse pointers (touch) every button except the inline
						link variant reserves at least 44px.
					</p>
					<div className="overflow-x-auto">
						<table className="w-full border-collapse text-left">
							<caption className="sr-only">Button variants, sizes, and disabled states</caption>
							<thead>
								<tr>
									<th className="p-2 text-xs font-medium text-muted-foreground">Variant</th>
									<th className="p-2 text-xs font-medium text-muted-foreground">Default</th>
									<th className="p-2 text-xs font-medium text-muted-foreground">Small</th>
									<th className="p-2 text-xs font-medium text-muted-foreground">Large</th>
									<th className="p-2 text-xs font-medium text-muted-foreground">Disabled</th>
								</tr>
							</thead>
							<tbody>
								{BUTTON_VARIANTS.map((variant) => (
									<tr key={variant} className="border-t">
										<td className="p-2 text-xs text-muted-foreground capitalize">{variant}</td>
										<td className="p-2">
											<Button variant={variant}>Button</Button>
										</td>
										<td className="p-2">
											<Button variant={variant} size="sm">
												Button
											</Button>
										</td>
										<td className="p-2">
											<Button variant={variant} size="lg">
												Button
											</Button>
										</td>
										<td className="p-2">
											<Button variant={variant} disabled>
												Button
											</Button>
										</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>

					<div>
						<p className="mb-2 text-xs font-medium text-muted-foreground">Icon-only</p>
						<div className="flex items-center gap-3">
							<Button size="icon-xs" variant="outline" aria-label="Add material (extra small)">
								<PlusIcon />
							</Button>
							<Button size="icon-sm" variant="outline" aria-label="Add material (small)">
								<PlusIcon />
							</Button>
							<Button size="icon" variant="outline" aria-label="Add material (default)">
								<PlusIcon />
							</Button>
							<Button size="icon-lg" variant="outline" aria-label="Add material (large)">
								<PlusIcon />
							</Button>
						</div>
					</div>

					<div>
						<p className="mb-2 text-xs font-medium text-muted-foreground">With icon + label</p>
						<div className="flex flex-wrap gap-3">
							<Button size="sm">
								<PlusIcon />
								Add Material
							</Button>
							<Button size="sm" variant="outline">
								<DownloadIcon />
								Export
							</Button>
							<Button size="sm" variant="destructive">
								<TrashIcon />
								Delete
							</Button>
						</div>
					</div>
				</div>
			</PageSection>

			<Separator />

			<PageSection
				title="Button states"
				description="Rest, hover, keyboard focus, pressed, loading and disabled for every variant. Hover, focus and pressed are forced here for reference; the live row below responds to your pointer and keyboard."
			>
				<ButtonStatesDemo />
			</PageSection>

			<Separator />

			<PageSection
				title="Outline, Secondary or Ghost"
				description="One primary per task. Pick the supporting variant by where the button sits and how much weight it needs."
			>
				<VariantChoiceDemo />
			</PageSection>

			<Separator />

			<PageSection
				title="Dense icon-only actions"
				description="Smallest icon buttons in a table row. Every button needs an accessible name, a visible focus ring, and a target you can hit with a finger. Illustrative data; actions only update the log."
			>
				<DenseIconRowDemo />
			</PageSection>

			<Separator />

			{/* ─── BADGE ─── */}
			<PageSection
				title="Badge"
				description="Non-status labels — a type/category tag, a count. Use StatusBadge (see Data Display) for workflow states like Active/Pending/Cancelled."
			>
				<div className="flex flex-wrap items-center gap-3">
					<Badge>Default</Badge>
					<Badge variant="secondary">Secondary</Badge>
					<Badge variant="outline">Outline</Badge>
					<Badge variant="destructive">Destructive</Badge>
					<Badge variant="ghost">Ghost</Badge>
				</div>
			</PageSection>

			<Separator />

			{/* ─── LOADING BUTTON ─── */}
			<PageSection
				title="Loading Button"
				description="Keep the action label stable, prevent duplicate submissions, and announce the outcome. This example copies code to your clipboard; it does not save business data."
			>
				<LoadingButtonDemo />
			</PageSection>

			<Separator />

			{/* ─── ACTION MENU ─── */}
			<PageSection
				title="Action Menu"
				description="Row-level actions dropdown — the standard pattern for a table row's trailing '...' menu."
			>
				<div className="flex items-center gap-4">
					<span className="text-sm">Coffee Beans (Arabica)</span>
					<ActionMenu
						items={[
							{ label: 'View', icon: <EyeIcon />, onClick: () => {} },
							{ label: 'Edit', icon: <EditIcon />, onClick: () => {} },
							{ label: 'Delete', icon: <TrashIcon />, onClick: () => {}, variant: 'destructive' },
						]}
					/>
				</div>
			</PageSection>

			<Separator />

			{/* ─── DROPDOWN MENU ─── */}
			<PageSection
				title="Dropdown Menu"
				description="The underlying primitive behind Action Menu, and the pattern used directly for the app header's user and location menus."
			>
				<DropdownMenu>
					<DropdownMenuTrigger render={<Button variant="outline" size="sm" />}>
						Options
					</DropdownMenuTrigger>
					<DropdownMenuContent align="start">
						<DropdownMenuLabel>Material actions</DropdownMenuLabel>
						<DropdownMenuSeparator />
						<DropdownMenuItem>
							<EyeIcon className="size-3.5" />
							View
						</DropdownMenuItem>
						<DropdownMenuItem>
							<EditIcon className="size-3.5" />
							Edit
						</DropdownMenuItem>
						<DropdownMenuSeparator />
						<DropdownMenuItem variant="destructive">
							<TrashIcon className="size-3.5" />
							Delete
						</DropdownMenuItem>
					</DropdownMenuContent>
				</DropdownMenu>
			</PageSection>

			<Separator />

			{/* ─── PERMISSION GATE ─── */}
			<PageSection
				title="Permission Gate"
				description="Gates an action behind a permission check — renders nothing (not disabled) when denied. Used throughout list/detail pages instead of hand-rolled useHasPermission checks."
			>
				<PermissionGateDemo />
			</PageSection>
		</div>
	)
}

const BUTTON_EXAMPLE = '<Button variant="outline" size="sm">Export</Button>'

function LoadingButtonDemo() {
	const [status, setStatus] = useState<'idle' | 'copying' | 'copied' | 'error'>('idle')

	async function copyExample() {
		setStatus('copying')
		try {
			await navigator.clipboard.writeText(BUTTON_EXAMPLE)
			setStatus('copied')
		} catch {
			setStatus('error')
		}
	}

	return (
		<div className="space-y-3">
			<div className="flex flex-wrap items-center gap-3">
				<LoadingButton loading={status === 'copying'} onClick={copyExample}>
					Copy button example
				</LoadingButton>
				<LoadingButton loading variant="outline">
					Loading state reference
				</LoadingButton>
			</div>
			<p role="status" className="text-xs text-muted-foreground">
				{status === 'copied'
					? 'Button example copied. Paste it into your editor.'
					: status === 'error'
						? 'Clipboard access was blocked. Select and copy the example below.'
						: status === 'copying'
							? 'Copying the button example to your clipboard.'
							: 'Copy a ready-to-use button example.'}
			</p>
			<pre className="overflow-x-auto rounded-lg border bg-muted/30 p-3 text-xs leading-relaxed">
				<code>{BUTTON_EXAMPLE}</code>
			</pre>
		</div>
	)
}

// -- Permission Gate demo (simulated — useAuth/useLocationContext only exist inside _authenticated) --
function PermissionGateDemo() {
	const [granted, setGranted] = useState(true)

	return (
		<div className="max-w-lg space-y-4">
			<label className="flex items-center gap-2 text-sm">
				<Switch checked={granted} onCheckedChange={setGranted} />
				Simulate &quot;material.create&quot; permission: {granted ? 'granted' : 'denied'}
			</label>
			<div className="flex items-center gap-3 rounded-lg border p-3">
				<span className="text-xs text-muted-foreground">Materials list toolbar →</span>
				{granted ? (
					<Button size="sm">
						<PlusIcon />
						Add Material
					</Button>
				) : (
					<span className="text-xs text-muted-foreground italic">
						(button hidden — PermissionGate renders nothing by default)
					</span>
				)}
			</div>
			<pre className="overflow-x-auto rounded-lg border bg-muted/30 p-4 text-xs leading-relaxed">
				<code>{`<PermissionGate permission="material.create">
  <Button size="sm">Add Material</Button>
</PermissionGate>`}</code>
			</pre>
			<p className="text-xs text-muted-foreground">
				Not demoed with the real component here — usePermissionCheck reads useAuth()/
				useLocationContext(), which only exist inside the _authenticated route tree. The toggle
				above simulates the same gating behavior.
			</p>
		</div>
	)
}

// -- Button states --
const STATE_VARIANTS = ['default', 'outline', 'secondary', 'ghost', 'destructive'] as const
type StateVariant = (typeof STATE_VARIANTS)[number]
/** Mirrors each variant's `hover:` classes so the state can be shown without a pointer. */
const FORCED_HOVER: Record<StateVariant, string> = {
	default: 'bg-primary/80',
	outline: 'bg-input/50 text-foreground',
	secondary: 'bg-[color-mix(in_oklch,var(--secondary),var(--foreground)_5%)]',
	ghost: 'bg-muted text-foreground dark:bg-muted/50',
	destructive: 'bg-destructive-soft-hover',
}
const FORCED_FOCUS: Record<StateVariant, string> = {
	default: 'border-ring ring-2 ring-ring/30',
	outline: 'border-ring ring-2 ring-ring/30',
	secondary: 'border-ring ring-2 ring-ring/30',
	ghost: 'border-ring ring-2 ring-ring/30',
	destructive: 'border-destructive/40 ring-2 ring-destructive/20',
}
const STATE_COLUMNS = [
	'Rest',
	'Hover',
	'Focus (keyboard)',
	'Pressed',
	'Loading',
	'Disabled',
] as const

function ButtonStatesDemo() {
	const [loadingVariant, setLoadingVariant] = useState<StateVariant | null>(null)
	const timer = useRef<number | undefined>(undefined)
	useEffect(() => () => window.clearTimeout(timer.current), [])
	function simulateSave(variant: StateVariant) {
		setLoadingVariant(variant)
		window.clearTimeout(timer.current)
		timer.current = window.setTimeout(() => setLoadingVariant(null), 1500)
	}
	return (
		<div className="space-y-5">
			<div className="overflow-x-auto">
				<table className="w-full border-collapse text-left">
					<caption className="sr-only">Button states by variant</caption>
					<thead>
						<tr>
							<th className="p-2 text-xs font-medium text-muted-foreground">Variant</th>
							{STATE_COLUMNS.map((column) => (
								<th
									key={column}
									className="p-2 text-xs font-medium whitespace-nowrap text-muted-foreground"
								>
									{column}
								</th>
							))}
						</tr>
					</thead>
					<tbody>
						{STATE_VARIANTS.map((variant) => (
							<tr key={variant} className="border-t">
								<th
									scope="row"
									className="p-2 text-xs font-normal text-muted-foreground capitalize"
								>
									{variant}
								</th>
								<td className="p-2">
									<Button variant={variant} tabIndex={-1}>
										Save
									</Button>
								</td>
								<td className="p-2">
									<Button variant={variant} tabIndex={-1} className={FORCED_HOVER[variant]}>
										Save
									</Button>
								</td>
								<td className="p-2">
									<Button variant={variant} tabIndex={-1} className={FORCED_FOCUS[variant]}>
										Save
									</Button>
								</td>
								<td className="p-2">
									<Button
										variant={variant}
										tabIndex={-1}
										className={cn(FORCED_HOVER[variant], 'translate-y-px')}
									>
										Save
									</Button>
								</td>
								<td className="p-2">
									<LoadingButton variant={variant} loading tabIndex={-1}>
										Saving
									</LoadingButton>
								</td>
								<td className="p-2">
									<Button variant={variant} disabled>
										Save
									</Button>
								</td>
							</tr>
						))}
					</tbody>
				</table>
			</div>
			<div className="rounded-lg border p-3">
				<p className="mb-2 text-xs font-medium text-muted-foreground">
					Try it: hover, press Tab to see the focus ring, hold Space or the mouse button to see
					pressed. Save simulates a 1.5 second request.
				</p>
				<div className="flex flex-wrap items-center gap-3">
					{STATE_VARIANTS.map((variant) => (
						<LoadingButton
							key={variant}
							variant={variant}
							loading={loadingVariant === variant}
							disabled={loadingVariant !== null && loadingVariant !== variant}
							onClick={() => simulateSave(variant)}
						>
							{variant === 'destructive' ? 'Delete' : 'Save'} ({variant})
						</LoadingButton>
					))}
				</div>
				<p role="status" className="mt-2 text-xs text-muted-foreground">
					{loadingVariant
						? `Working on the ${loadingVariant} button. Other actions wait.`
						: 'Idle.'}
				</p>
			</div>
			<ul className="max-w-2xl list-disc space-y-1 pl-5 text-xs text-muted-foreground">
				<li>Loading keeps the label and width, disables the button and sets aria-busy.</li>
				<li>
					Disabled is 50% opacity and exempt from contrast rules, so never rely on it alone to
					explain why. Add helper text when the reason matters.
				</li>
				<li>
					Destructive uses an opaque soft fill so text stays at or above 4.5:1 in rest and hover on
					both themes.
				</li>
			</ul>
		</div>
	)
}

// -- Variant choice --
function VariantChoiceDemo() {
	const [note, setNote] = useState('Nothing run yet.')
	const run = (label: string) => () => setNote(`${label} (simulated, no data changed).`)
	return (
		<div className="grid gap-4 lg:grid-cols-2">
			<div className="space-y-2 rounded-lg border p-3">
				<p className="text-xs font-medium text-muted-foreground">Materials toolbar</p>
				<div className="flex flex-wrap items-center gap-2">
					<Button size="sm" onClick={run('Add Material')}>
						<PlusIcon />
						Add Material
					</Button>
					<Button size="sm" variant="outline" onClick={run('Export CSV')}>
						<DownloadIcon />
						Export
					</Button>
					<Button size="sm" variant="secondary" onClick={run('Print labels')}>
						<PrinterIcon />
						Print labels
					</Button>
					<Button size="sm" variant="ghost" onClick={run('Filter panel')}>
						<FilterIcon />
						Filter
					</Button>
				</div>
			</div>
			<div className="space-y-2 rounded-lg border p-3">
				<p className="text-xs font-medium text-muted-foreground">Dialog footer</p>
				<div className="flex flex-wrap items-center justify-between gap-2">
					<Button size="sm" variant="ghost" onClick={run('Back')}>
						Back
					</Button>
					<div className="flex items-center gap-2">
						<Button size="sm" variant="outline" onClick={run('Cancel')}>
							Cancel
						</Button>
						<Button size="sm" variant="secondary" onClick={run('Save as draft')}>
							<SaveIcon />
							Save draft
						</Button>
						<Button size="sm" onClick={run('Confirm receiving')}>
							Confirm receiving
						</Button>
					</div>
				</div>
			</div>
			<p role="status" className="text-xs text-muted-foreground lg:col-span-2">
				{note}
			</p>
			<dl className="grid gap-3 text-xs lg:col-span-2 sm:grid-cols-3">
				<div>
					<dt className="font-medium">Outline</dt>
					<dd className="text-muted-foreground">
						Stand-alone supporting action that needs a visible edge on a card or table: Cancel,
						Export.
					</dd>
				</div>
				<div>
					<dt className="font-medium">Secondary</dt>
					<dd className="text-muted-foreground">
						Filled neutral for a real alternative next to the primary, where a border adds noise:
						Save draft, Print.
					</dd>
				</div>
				<div>
					<dt className="font-medium">Ghost</dt>
					<dd className="text-muted-foreground">
						Quiet, repeated or navigational actions in dense bars and rows: Back, Filter, row icons.
					</dd>
				</div>
			</dl>
		</div>
	)
}

// -- Dense icon-only row --
const ROW_ACTIONS = [
	{ label: 'View Arabica beans', icon: EyeIcon },
	{ label: 'Edit Arabica beans', icon: EditIcon },
	{ label: 'Duplicate Arabica beans', icon: CopyIcon },
	{ label: 'Archive Arabica beans', icon: ArchiveIcon },
	{ label: 'Delete Arabica beans', icon: TrashIcon },
] as const

function DenseIconRowDemo() {
	const [size, setSize] = useState<'icon-xs' | 'icon-sm'>('icon-xs')
	const [log, setLog] = useState('No action yet.')
	const [measured, setMeasured] = useState('')
	const rowRef = useRef<HTMLDivElement>(null)
	useEffect(() => {
		const row = rowRef.current
		if (!row) return
		const measure = () => {
			const box = row.querySelector('button')?.getBoundingClientRect()
			const coarse = window.matchMedia('(pointer: coarse)').matches
			if (box) {
				setMeasured(
					`${Math.round(box.width)} × ${Math.round(box.height)} px, ${coarse ? 'coarse pointer' : 'fine pointer'}`,
				)
			}
		}
		measure()
		// Row height follows the button size and the pointer type, so observe it.
		const observer = new ResizeObserver(measure)
		observer.observe(row)
		return () => observer.disconnect()
	}, [])
	function record(label: string, event: React.MouseEvent<HTMLButtonElement>) {
		const via = event.detail === 0 ? 'keyboard' : 'pointer'
		setLog(`${label} via ${via} (simulated).`)
	}
	return (
		<div className="space-y-3">
			<label className="flex items-center gap-2 text-xs">
				<Switch
					checked={size === 'icon-sm'}
					onCheckedChange={(checked) => setSize(checked ? 'icon-sm' : 'icon-xs')}
				/>
				Use icon-sm (24px) instead of icon-xs (20px)
			</label>
			<div className="flex items-center justify-between gap-3 rounded-lg border p-2">
				<span className="text-sm">Coffee Beans (Arabica)</span>
				<div
					ref={rowRef}
					className="flex items-center gap-0.5"
					role="group"
					aria-label="Row actions"
				>
					{ROW_ACTIONS.map(({ label, icon: Icon }) => (
						<Button
							key={label}
							size={size}
							variant="ghost"
							aria-label={label}
							onClick={(event) => record(label, event)}
						>
							<Icon />
						</Button>
					))}
				</div>
			</div>
			<p className="text-xs text-muted-foreground">
				Measured button: <span className="font-mono tabular-nums">{measured}</span>. WCAG 2.5.8
				needs 24 px, or centres 24 px apart, so icon-xs (20 px) needs the 4 px gap used in this row.
				The 44 px target applies on touch.
			</p>
			<p role="status" className="text-xs text-muted-foreground">
				{log}
			</p>
		</div>
	)
}
