import { useState } from 'react'

import { createFileRoute } from '@tanstack/react-router'

import { AlertTriangleIcon, BoxesIcon, ShoppingCartIcon } from 'lucide-react'

import { useAppForm } from '@/lib/form/index.ts'

import { NumericCell } from '@/components/data-table'
import {
	KpiStrip,
	KpiTile,
	PageHeader,
	SettingsGroup,
	SettingsRow,
	StatusFlow,
} from '@/components/ikki'
import { IconTile } from '@/components/reui/icon-tile'
import {
	AuditTrail,
	CurrencyDisplay,
	DataCard,
	DetailList,
	DetailSection,
	FormSection,
	PageSection,
	RelativeTime,
	SegmentedBar,
	StatusBadge,
} from '@/components/shared'

import { Avatar, AvatarFallback, AvatarGroup } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import {
	Card,
	CardContent,
	CardDescription,
	CardFooter,
	CardHeader,
	CardTitle,
} from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'

import type { AuditLogDto } from '@/features/audit/dto/index.ts'

export const Route = createFileRoute('/design-system/data-display')({
	component: DataDisplayPage,
})

function DataDisplayPage() {
	const [now] = useState(() => Date.now())
	return (
		<div className="space-y-10">
			<PageHeader
				title="Data Display"
				description="Metrics, cards, badges, and other components for presenting read-only data."
			/>

			{/* ─── KPI TILES ─── */}
			<PageSection
				title="KPI Tiles"
				description="Dashboard metrics in a KpiStrip, with no icons. tone tints the value only when the number itself needs attention; a caption appears only when it adds a fact; isLoading shows a skeleton; onClick makes the whole tile an actionable, keyboard-operable button. trend shows a signed change with an arrow (text first, color second); sparkline draws a decorative series shape. columns={6} fits six tiles (three per row on laptops)."
			>
				<KpiStrip columns={6}>
					<KpiTile
						label="Total Orders"
						value={1284}
						trend={{ label: '+12', direction: 'up', caption: 'vs yesterday' }}
						sparkline={[160, 172, 168, 181, 190, 176, 188]}
					/>
					<KpiTile
						label="Revenue"
						value="Rp 42.8M"
						description="This month"
						trend={{ label: '−3.2%', direction: 'down', caption: 'vs last month' }}
						sparkline={[44, 46, 43, 45, 41, 42, 42.8]}
					/>
					<KpiTile
						label="Low Stock"
						value="7"
						tone="warning"
						onClick={() => alert('Would navigate to /inventory/stock')}
					/>
					<KpiTile
						label="Transfers in transit"
						value={3}
						description="2 arriving today"
						trend={{ label: '0', direction: 'flat', caption: 'vs last week' }}
					/>
					<KpiTile label="Negative stock" value={1} />
					<KpiTile label="Materials" value="" isLoading />
				</KpiStrip>
			</PageSection>
			<Separator />

			{/* ─── ICON TILES ─── */}
			<PageSection
				title="Icon Tiles"
				description="Bordered icon chips used in EmptyState, PageError and notification rows. Not for card headers, form or detail sections, or KPI tiles. Recolor with a text-* class — soft/solid derive their fill from currentColor."
			>
				<div className="space-y-4">
					<div className="flex flex-wrap items-end gap-4">
						<IconTile variant="outline">
							<BoxesIcon />
						</IconTile>
						<IconTile variant="elevated">
							<BoxesIcon />
						</IconTile>
						<IconTile variant="soft">
							<BoxesIcon />
						</IconTile>
						<IconTile variant="solid">
							<BoxesIcon />
						</IconTile>
						<IconTile variant="frame">
							<BoxesIcon />
						</IconTile>
					</div>
					<div className="flex flex-wrap items-end gap-4">
						<IconTile variant="soft" className="text-success">
							<BoxesIcon />
						</IconTile>
						<IconTile variant="soft" className="text-warning">
							<AlertTriangleIcon />
						</IconTile>
						<IconTile variant="soft" className="text-destructive">
							<AlertTriangleIcon />
						</IconTile>
						<IconTile variant="soft" size="sm">
							<ShoppingCartIcon />
						</IconTile>
						<IconTile variant="soft" size="lg">
							<ShoppingCartIcon />
						</IconTile>
						<IconTile variant="soft" radius="full">
							<ShoppingCartIcon />
						</IconTile>
					</div>
				</div>
			</PageSection>

			<Separator />

			{/* ─── CARD ─── */}
			<PageSection
				title="Card"
				description="Base primitive with Header/Title/Description/Content/Footer slots, for a real object such as a list item. DataCard (below) is the titled wrapper for dashboard panels."
			>
				<Card className="max-w-sm">
					<CardHeader>
						<CardTitle>Coffee Beans (Arabica)</CardTitle>
						<CardDescription>MAT-001 · Raw Material</CardDescription>
					</CardHeader>
					<CardContent>
						<p className="text-sm text-muted-foreground">24.5 kg on hand across 3 locations.</p>
					</CardContent>
					<CardFooter className="gap-2">
						<Button size="sm" variant="outline">
							View
						</Button>
						<Button size="sm">Edit</Button>
					</CardFooter>
				</Card>
			</PageSection>

			<Separator />

			{/* ─── DATA CARD ─── */}
			<PageSection
				title="Data Card"
				description="Titled card section for grouped content. Use it for dashboard panels."
			>
				<div className="grid gap-4 lg:grid-cols-2">
					<DataCard
						title="Top materials by usage"
						description="Last 7 days"
						actions={
							<Button variant="ghost" size="sm">
								View all
							</Button>
						}
					>
						<ul className="divide-y text-sm">
							{[
								{ name: 'Coffee Beans (Arabica)', used: 18.2, unit: 'kg' },
								{ name: 'Fresh Milk', used: 42, unit: 'L' },
								{ name: 'Palm Sugar', used: 6.5, unit: 'kg' },
							].map((row) => (
								<li key={row.name} className="flex items-center justify-between gap-4 py-2">
									<span className="min-w-0 truncate">{row.name}</span>
									<NumericCell value={row.used} unit={row.unit} />
								</li>
							))}
						</ul>
					</DataCard>
					<DataCard title="Low stock">
						<p className="text-sm text-muted-foreground">7 materials are below minimum stock.</p>
					</DataCard>
				</div>
			</PageSection>
			<Separator />
			{/* ─── DETAIL LIST ─── */}
			<PageSection
				title="Detail List"
				description="Compact key-value grid for sheets and compact panels. Full detail pages use DetailSection with SettingsRow."
			>
				<DetailList
					items={[
						{ label: 'Code', value: <span className="font-mono">MAT-001</span> },
						{ label: 'Name', value: 'Coffee Beans (Arabica)' },
						{ label: 'Category', value: 'Raw Material' },
						{ label: 'Base UoM', value: 'kg' },
						{ label: 'Min Stock', value: <NumericCell value={10} unit="kg" /> },
						{ label: 'Status', value: <StatusBadge variant="success">Active</StatusBadge> },
					]}
					columns={3}
				/>
			</PageSection>

			<Separator />

			{/* ─── SETTINGS ROWS ─── */}
			<PageSection
				title="Settings Rows"
				description="A detail page is DetailSection + SettingsGroup/SettingsRow: a 12rem label column with the value beside it, stacked on phones. The edit page uses a FormSection with the same title and fields, so view and edit share one layout and only the controls change."
			>
				<div className="max-w-4xl">
					<DetailSection title="Company profile">
						<SettingsGroup>
							<SettingsRow label="Name">Kopi Nusantara</SettingsRow>
							<SettingsRow label="Tax rate" description="Applied to every POS order.">
								11%
							</SettingsRow>
							<SettingsRow label="Currency">IDR (Rp)</SettingsRow>
							<SettingsRow label="Status">
								<StatusBadge variant="success">Active</StatusBadge>
							</SettingsRow>
						</SettingsGroup>
					</DetailSection>
					<CompanyProfileFormDemo />
				</div>
			</PageSection>

			<Separator />

			{/* ─── STATUS FLOW ─── */}
			<PageSection
				title="Status Flow"
				description="Read-only document lifecycle shown at the top of a RecordSheet. Completed steps get a check, the current step is marked for assistive tech, and no step is clickable."
			>
				<div className="space-y-4">
					<StatusFlow
						label="Goods receipt status"
						current="draft"
						steps={[
							{ value: 'draft', label: 'Draft' },
							{ value: 'confirmed', label: 'Confirmed' },
						]}
					/>
					<StatusFlow
						label="Stock transfer status"
						current="in_transit"
						steps={[
							{ value: 'requested', label: 'Requested' },
							{ value: 'in_transit', label: 'In transit' },
							{ value: 'received', label: 'Received' },
						]}
					/>
				</div>
			</PageSection>

			<Separator />

			{/* ─── STATUS BADGES ─── */}
			<PageSection title="Status Badges" description="Variants for workflow states.">
				<div className="flex flex-wrap gap-3">
					<StatusBadge variant="default">Draft</StatusBadge>
					<StatusBadge variant="info">In Transit</StatusBadge>
					<StatusBadge variant="warning">Pending</StatusBadge>
					<StatusBadge variant="success">Completed</StatusBadge>
					<StatusBadge variant="destructive">Cancelled</StatusBadge>
					<StatusBadge variant="outline">Archived</StatusBadge>
					<StatusBadge variant="success" dot={false}>
						No Dot
					</StatusBadge>
				</div>
			</PageSection>

			<Separator />

			{/* ─── SEGMENTED BAR ─── */}
			<PageSection title="Segmented Bar" description="Proportional breakdown visualization.">
				<div className="max-w-md space-y-6">
					<div className="space-y-1.5">
						<p className="text-xs font-medium text-muted-foreground uppercase">
							Stock count accuracy
						</p>
						<SegmentedBar
							items={[
								{ label: 'Matched', value: 188, className: 'bg-success' },
								{ label: 'Variance', value: 22, className: 'bg-destructive' },
								{ label: 'Not counted', value: 144, className: 'bg-muted' },
							]}
						/>
					</div>
					<div className="space-y-1.5">
						<p className="text-xs font-medium text-muted-foreground uppercase">Order Status</p>
						<SegmentedBar
							items={[
								{ label: 'Completed', value: 84, className: 'bg-success' },
								{ label: 'Open', value: 12, className: 'bg-info' },
								{ label: 'Voided', value: 4, className: 'bg-destructive' },
							]}
						/>
					</div>
				</div>
			</PageSection>

			<Separator />

			{/* ─── CURRENCY DISPLAY ─── */}
			<PageSection
				title="Currency Display"
				description="Formatted IDR values with optional sign/color."
			>
				<div className="flex flex-wrap items-baseline gap-6">
					<div className="space-y-1">
						<p className="text-xs text-muted-foreground">Price</p>
						<CurrencyDisplay value={85000} className="text-sm font-medium" />
					</div>
					<div className="space-y-1">
						<p className="text-xs text-muted-foreground">Cost (decimal)</p>
						<CurrencyDisplay value={82340.5} className="text-sm font-medium" />
					</div>
					<div className="space-y-1">
						<p className="text-xs text-muted-foreground">Positive trend</p>
						<CurrencyDisplay value={12500} showSign colored className="text-sm font-medium" />
					</div>
					<div className="space-y-1">
						<p className="text-xs text-muted-foreground">Negative trend</p>
						<CurrencyDisplay value={-8200} showSign colored className="text-sm font-medium" />
					</div>
					<div className="space-y-1">
						<p className="text-xs text-muted-foreground">Invalid</p>
						<CurrencyDisplay value={Number.NaN} className="text-sm" />
					</div>
				</div>
			</PageSection>

			<Separator />

			{/* ─── RELATIVE TIME ─── */}
			<PageSection
				title="Relative Time"
				description="«X ago» timestamps for activity feeds — ticks forward automatically, absolute date/time on hover. Backed by date-fns, not hand-rolled minute/hour math."
			>
				<dl className="grid max-w-md grid-cols-2 gap-3 text-sm">
					<dt className="text-muted-foreground">Just now</dt>
					<dd>
						<RelativeTime value={new Date(now - 15_000)} />
					</dd>
					<dt className="text-muted-foreground">8 minutes ago</dt>
					<dd>
						<RelativeTime value={new Date(now - 8 * 60_000)} />
					</dd>
					<dt className="text-muted-foreground">3 hours ago</dt>
					<dd>
						<RelativeTime value={new Date(now - 3 * 3_600_000)} />
					</dd>
					<dt className="text-muted-foreground">2 days ago</dt>
					<dd>
						<RelativeTime value={new Date(now - 2 * 86_400_000)} />
					</dd>
				</dl>
			</PageSection>

			<Separator />

			{/* ─── AUDIT TRAIL ─── */}
			<PageSection
				title="Audit Trail"
				description="Chronological activity log for a single entity, rendered on the Timeline primitive — used in Stock count, Goods receipt, Transfers, Material and User detail pages."
			>
				<AuditTrailDemo />
			</PageSection>

			<Separator />

			{/* ─── AVATAR ─── */}
			<PageSection
				title="Avatar"
				description="User initials/photo — used in the app header's user menu."
			>
				<div className="flex items-center gap-6">
					<div className="flex items-center gap-3">
						<Avatar size="sm">
							<AvatarFallback>BS</AvatarFallback>
						</Avatar>
						<Avatar>
							<AvatarFallback>BS</AvatarFallback>
						</Avatar>
						<Avatar size="lg">
							<AvatarFallback>BS</AvatarFallback>
						</Avatar>
					</div>
					<AvatarGroup>
						<Avatar>
							<AvatarFallback>BS</AvatarFallback>
						</Avatar>
						<Avatar>
							<AvatarFallback>SR</AvatarFallback>
						</Avatar>
						<Avatar>
							<AvatarFallback>AP</AvatarFallback>
						</Avatar>
					</AvatarGroup>
				</div>
			</PageSection>
		</div>
	)
}

// -- Audit Trail demo (mock entries, loading/empty toggle) --
const AUDIT_ENTRIES: AuditLogDto[] = [
	{
		id: 1,
		timestamp: new Date(Date.now() - 10 * 60_000),
		userId: 1,
		userName: 'Budi Santoso',
		locationId: 1,
		module: 'inventory',
		entity: 'material',
		entityId: 42,
		action: 'update',
		summary: 'Updated min stock from 10 kg to 15 kg',
	},
	{
		id: 2,
		timestamp: new Date(Date.now() - 3 * 3_600_000),
		userId: 2,
		userName: 'Siti Rahma',
		locationId: 1,
		module: 'inventory',
		entity: 'material',
		entityId: 42,
		action: 'update',
		summary: 'Changed supplier from CV Makmur Sentosa to PT Sumber Jaya',
	},
	{
		id: 3,
		timestamp: new Date(Date.now() - 2 * 86_400_000),
		userId: 2,
		userName: 'Siti Rahma',
		locationId: 1,
		module: 'inventory',
		entity: 'material',
		entityId: 42,
		action: 'create',
		summary: 'Created material "Coffee Beans (Arabica)"',
	},
]

function AuditTrailDemo() {
	const [state, setState] = useState<'loaded' | 'loading' | 'empty'>('loaded')

	return (
		<div className="max-w-lg space-y-3">
			<div className="flex gap-2">
				{(['loaded', 'loading', 'empty'] as const).map((s) => (
					<Button
						key={s}
						size="sm"
						variant={state === s ? 'default' : 'outline'}
						onClick={() => setState(s)}
						className="capitalize"
					>
						{s}
					</Button>
				))}
			</div>
			<AuditTrail
				entries={state === 'empty' ? [] : AUDIT_ENTRIES}
				isLoading={state === 'loading'}
				emptyMessage="No changes recorded for this material yet."
			/>
		</div>
	)
}

// -- Edit counterpart of the Company profile detail section (same title and fields) --
function CompanyProfileFormDemo() {
	const form = useAppForm({
		defaultValues: {
			name: 'Kopi Nusantara',
			taxRate: 11 as number | null,
			currency: 'IDR (Rp)',
			active: true,
		},
	})

	return (
		<form.AppForm>
			<FormSection title="Company profile">
				<form.AppField name="name">{(field) => <field.TextField label="Name" />}</form.AppField>
				<form.AppField name="taxRate">
					{(field) => (
						<field.NumberField
							label="Tax rate (%)"
							min={0}
							max={100}
							description="Applied to every POS order."
						/>
					)}
				</form.AppField>
				<form.AppField name="currency">
					{(field) => <field.TextField label="Currency" disabled />}
				</form.AppField>
				<form.AppField name="active">
					{(field) => <field.SwitchField label="Active" />}
				</form.AppField>
			</FormSection>
		</form.AppForm>
	)
}
