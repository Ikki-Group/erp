import { lazy, Suspense, type ReactNode } from 'react'

import { Link, linkOptions } from '@tanstack/react-router'

import { cn } from 'cn'
import { format, parseISO } from 'date-fns'
import {
	CalendarIcon,
	CheckCircle2Icon,
	ChevronRightIcon,
	MapPinIcon,
	RefreshCwIcon,
	ShoppingCartIcon,
} from 'lucide-react'

import { toDisplayCurrency } from '@/lib/currency.ts'

import { NumericCell } from '@/components/data-table/cell'
import { EmptyState } from '@/components/ikki/empty-state'
import type { KpiTrend } from '@/components/ikki/kpi-strip'
import { AuditTrail } from '@/components/shared/audit-trail'
import { CurrencyDisplay } from '@/components/shared/currency-display'
import { StatusBadge } from '@/components/shared/status-badge'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import type { ChartConfig } from '@/components/ui/chart'
import { Skeleton } from '@/components/ui/skeleton'

import { orderTrend, percentTrend } from '@/features/company/trends.ts'

import type {
	AttentionItem,
	AttentionLink,
	DashboardModel,
	SalesModel,
	SiteSales,
} from './dashboard-model.ts'

// Recharts is the largest dependency on this page; the chart loads after the first paint.
const BarChart = lazy(() =>
	import('@/components/charts/bar-chart').then((module) => ({ default: module.BarChart })),
)

const revenueChartConfig: ChartConfig = { revenue: { label: 'Sales', color: 'var(--primary)' } }
const ordersChartConfig: ChartConfig = { orders: { label: 'Orders', color: 'var(--primary)' } }

/** Axis ticks only (chart coordinates, ADR-0017): `1,2 jt`. Exact amounts stay strings. */
const compactRupiah = (value: number) =>
	new Intl.NumberFormat('id-ID', { notation: 'compact', maximumFractionDigits: 1 }).format(value)
const rupiah = (canonical: string) => `Rp ${toDisplayCurrency(canonical)}`

function attentionLinkOptions(link: AttentionLink) {
	switch (link.to) {
		case '/inventory/stock':
			return linkOptions({ to: link.to, search: { status: link.status } })
		case '/inventory/receiving':
			return linkOptions({ to: link.to, search: { status: link.status } })
		case '/inventory/transfers':
			return linkOptions({ to: link.to, search: { status: link.status } })
		case '/inventory/opname':
			return linkOptions({ to: link.to, search: { status: link.status } })
	}
}

const TONE_BADGE = { warning: 'warning', destructive: 'destructive', info: 'info' } as const

export function DashboardView({
	model,
	primaryAction,
	onRetrySales,
	onRetryAttention,
}: {
	model: DashboardModel
	/** The role's main next step, e.g. "New order". */
	primaryAction?: ReactNode
	onRetrySales?: () => void
	onRetryAttention?: () => void
}) {
	const { sales, attention, sites, activity } = model
	return (
		<div className="mx-auto max-w-6xl space-y-8">
			<header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
				<div className="min-w-0 space-y-2">
					<div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
						<span className="inline-flex items-center gap-1.5 font-medium text-foreground">
							<MapPinIcon className="size-4 text-primary" aria-hidden="true" />
							{model.locationLabel}
						</span>
						<span className="inline-flex items-center gap-1.5">
							<CalendarIcon className="size-4" aria-hidden="true" />
							<time dateTime={format(model.businessDate, 'yyyy-MM-dd')}>
								{format(model.businessDate, 'EEEE, d MMMM yyyy')}
							</time>
						</span>
						{model.isConsolidated && <Badge variant="secondary">All locations</Badge>}
					</div>
					<h1 className="font-heading text-2xl font-semibold tracking-tight sm:text-3xl">
						{model.firstName ? `Good to see you, ${model.firstName}` : 'Operations overview'}
					</h1>
					<p className="text-sm text-muted-foreground">
						{model.isConsolidated
							? 'Figures add up every location you can read. Choose one location in the header for its lists.'
							: 'Today at this location, and what needs you next.'}
					</p>
				</div>
				{primaryAction && <div className="flex shrink-0 items-center gap-2">{primaryAction}</div>}
			</header>

			{sales && <HeroMetrics sales={sales} onRetry={onRetrySales} />}

			{attention && <AttentionQueue attention={attention} onRetry={onRetryAttention} />}

			{sales && <SalesTrend sales={sales} />}

			{sites && sites.length > 1 && <LocationComparison sites={sites} />}

			{activity && (
				<section aria-labelledby="dash-activity" className="space-y-3">
					<h2 id="dash-activity" className="font-heading text-base font-semibold tracking-tight">
						Recent activity
					</h2>
					{activity.state === 'error' ? (
						<p className="text-sm text-destructive">Could not load activity.</p>
					) : (
						<AuditTrail
							entries={[...activity.entries]}
							isLoading={activity.state === 'loading'}
							emptyMessage="Recent activity will show up here."
						/>
					)}
				</section>
			)}
		</div>
	)
}

// ─── Hero: Sales today and Orders today carry the page ───

function HeroMetrics({ sales, onRetry }: { sales: SalesModel; onRetry?: () => void }) {
	if (sales.state === 'loading') {
		return (
			<div className="grid gap-4 sm:grid-cols-2">
				<Skeleton className="h-36 rounded-xl" />
				<Skeleton className="h-36 rounded-xl" />
			</div>
		)
	}
	if (sales.state === 'error') {
		return (
			<div className="flex items-center gap-3 text-sm">
				<span className="text-destructive">Could not load today's sales.</span>
				<Button variant="outline" size="sm" onClick={onRetry}>
					<RefreshCwIcon />
					Try again
				</Button>
			</div>
		)
	}
	const ordersTrend: KpiTrend | undefined =
		sales.ordersYesterday === null
			? undefined
			: orderTrend(sales.ordersToday, sales.ordersYesterday)
	const quiet = sales.ordersToday === 0
	return (
		<section aria-label="Today" className="grid gap-4 sm:grid-cols-2">
			<HeroCard label="Sales today" quiet={quiet}>
				<p className="font-heading text-4xl font-semibold tracking-tight whitespace-nowrap tabular-nums sm:text-5xl">
					<CurrencyDisplay value={sales.revenueToday} />
				</p>
				<p className="text-sm text-muted-foreground">
					{sales.revenueYesterday === null ? (
						'No comparison yet'
					) : (
						<>
							Yesterday <CurrencyDisplay value={sales.revenueYesterday} />
						</>
					)}
				</p>
			</HeroCard>
			<HeroCard label="Orders today" quiet={quiet}>
				<p className="font-heading text-4xl font-semibold tracking-tight tabular-nums sm:text-5xl">
					{sales.ordersToday.toLocaleString('id-ID')}
				</p>
				<p className="text-sm text-muted-foreground">
					{ordersTrend ? (
						<span
							className={cn(
								'font-medium',
								ordersTrend.direction === 'up' && 'text-success-foreground',
								ordersTrend.direction === 'down' && 'text-destructive',
							)}
						>
							{ordersTrend.label}
						</span>
					) : null}{' '}
					{ordersTrend?.caption ?? 'No comparison yet'}
				</p>
			</HeroCard>
			{quiet && (
				<p className="text-sm text-muted-foreground sm:col-span-2">
					No orders yet today. Sales appear here as orders complete.
				</p>
			)}
		</section>
	)
}

function HeroCard({
	label,
	quiet,
	children,
}: {
	label: string
	quiet: boolean
	children: ReactNode
}) {
	return (
		<div
			className={cn(
				'space-y-2 rounded-xl bg-card p-5 ring-1 ring-foreground/10',
				quiet && 'bg-muted/30',
			)}
		>
			<h2 className="text-sm font-medium text-muted-foreground">{label}</h2>
			{children}
		</div>
	)
}

// ─── Needs attention ───

function AttentionQueue({
	attention,
	onRetry,
}: {
	attention: NonNullable<DashboardModel['attention']>
	onRetry?: () => void
}) {
	return (
		<section aria-labelledby="dash-attention" className="space-y-3">
			<h2 id="dash-attention" className="font-heading text-base font-semibold tracking-tight">
				Needs attention
			</h2>
			{attention.state === 'loading' ? (
				<div className="space-y-2">
					<Skeleton className="h-14 w-full" />
					<Skeleton className="h-14 w-full" />
				</div>
			) : attention.state === 'error' ? (
				<div className="flex items-center gap-3 text-sm">
					<span className="text-destructive">Could not load the queue.</span>
					<Button variant="outline" size="sm" onClick={onRetry}>
						<RefreshCwIcon />
						Try again
					</Button>
				</div>
			) : attention.items.length === 0 ? (
				<p className="flex items-center gap-2 rounded-lg bg-muted/40 px-4 py-3 text-sm">
					<CheckCircle2Icon className="size-4 text-success-foreground" aria-hidden="true" />
					Nothing needs attention. Stock, receipts and transfers are up to date.
				</p>
			) : (
				<ul className="divide-y overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">
					{attention.items.map((item) => (
						<AttentionRow key={item.key} item={item} />
					))}
				</ul>
			)}
		</section>
	)
}

function AttentionRow({ item }: { item: AttentionItem }) {
	return (
		<li>
			<Link
				{...attentionLinkOptions(item.link)}
				className="flex items-center gap-4 px-4 py-3 outline-none transition-colors hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-inset pointer-coarse:py-4"
			>
				<StatusBadge
					variant={TONE_BADGE[item.tone]}
					dot={false}
					className="min-w-8 justify-center tabular-nums"
				>
					{item.count}
				</StatusBadge>
				<span className="min-w-0 flex-1">
					<span className="block text-sm font-medium">{item.label}</span>
					<span className="block truncate text-xs text-muted-foreground">{item.detail}</span>
				</span>
				<ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
			</Link>
		</li>
	)
}

// ─── One primary trend ───

function SalesTrend({ sales }: { sales: SalesModel }) {
	if (sales.state !== 'ready') return null
	const trend = percentTrend(sales.revenueChange, 'vs previous 7 days')
	const noActivity = sales.days.every((day) => day.orders === 0)
	const rows = sales.days.map((day) => ({
		name: format(parseISO(day.date), 'EEE d'),
		revenue: Number(day.revenue), // chart coordinate only (ADR-0017)
		label: rupiah(day.revenue),
		orders: day.orders,
		date: day.date,
	}))
	return (
		<section aria-labelledby="dash-trend" className="space-y-3">
			<div className="flex flex-wrap items-end justify-between gap-2">
				<div>
					<h2 id="dash-trend" className="font-heading text-base font-semibold tracking-tight">
						Sales, last 7 days
					</h2>
					<p className="text-xs text-muted-foreground">
						{format(parseISO(sales.period.from), 'd MMM')} to{' '}
						{format(parseISO(sales.period.to), 'd MMM')}, compared with{' '}
						{format(parseISO(sales.previousPeriod.from), 'd MMM')} to{' '}
						{format(parseISO(sales.previousPeriod.to), 'd MMM')}
					</p>
				</div>
				<p className="text-right text-sm">
					<span className="font-semibold whitespace-nowrap tabular-nums">
						<CurrencyDisplay value={sales.totals.revenue} />
					</span>
					{trend && (
						<span
							className={cn(
								'ml-2 text-xs font-medium',
								trend.direction === 'up' && 'text-success-foreground',
								trend.direction === 'down' && 'text-destructive',
								trend.direction === 'flat' && 'text-muted-foreground',
							)}
						>
							{trend.label} {trend.caption}
						</span>
					)}
				</p>
			</div>
			{noActivity ? (
				<EmptyState
					icon={<ShoppingCartIcon className="size-5" />}
					title="No sales in the last 7 days"
					description="The chart fills in after the first completed order."
				/>
			) : (
				<div className="rounded-xl bg-card p-4 ring-1 ring-foreground/10">
					<Suspense fallback={<Skeleton className="h-56 w-full" />}>
						<BarChart
							aria-label="Sales per day, last 7 days"
							data={rows}
							config={revenueChartConfig}
							xAxisKey="name"
							dataKeys={['revenue']}
							className="h-56"
							valueAxisWidth={52}
							tickFormatter={compactRupiah}
							valueFormatter={(_value, row) => String(row.label)}
						/>
					</Suspense>
					<ExactValues
						caption="Sales per day"
						headers={['Day', 'Orders', 'Sales']}
						rows={sales.days.map((day) => [
							format(parseISO(day.date), 'EEE d MMM'),
							<NumericCell key="o" value={day.orders} />,
							<span key="r" className="block text-right font-mono whitespace-nowrap tabular-nums">
								{rupiah(day.revenue)}
							</span>,
						])}
					/>
				</div>
			)}
		</section>
	)
}

// ─── Location comparison (consolidated scope only) ───

function LocationComparison({ sites }: { sites: readonly SiteSales[] }) {
	const none = sites.every((site) => site.orders === 0)
	return (
		<section aria-labelledby="dash-sites" className="space-y-3">
			<h2 id="dash-sites" className="font-heading text-base font-semibold tracking-tight">
				Locations today
			</h2>
			{none ? (
				<p className="rounded-lg bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
					No location has recorded an order today.
				</p>
			) : (
				<div className="rounded-xl bg-card p-4 ring-1 ring-foreground/10">
					<Suspense fallback={<Skeleton className="h-48 w-full" />}>
						<BarChart
							aria-label="Orders today by location"
							data={sites.map((site) => ({ name: site.name, orders: site.orders }))}
							config={ordersChartConfig}
							xAxisKey="name"
							dataKeys={['orders']}
							className="h-48"
						/>
					</Suspense>
					<ExactValues
						caption="Orders and sales today by location"
						headers={['Location', 'Orders', 'Sales']}
						rows={sites.map((site) => [
							site.name,
							<NumericCell key="o" value={site.orders} />,
							<span key="r" className="block text-right font-mono whitespace-nowrap tabular-nums">
								{rupiah(site.revenue)}
							</span>,
						])}
					/>
				</div>
			)}
		</section>
	)
}

function ExactValues({
	caption,
	headers,
	rows,
}: {
	caption: string
	headers: readonly string[]
	rows: readonly (readonly ReactNode[])[]
}) {
	return (
		<details className="mt-3 border-t pt-2">
			<summary className="cursor-pointer rounded-sm py-1 text-xs font-medium text-primary focus-visible:outline-2 focus-visible:outline-ring pointer-coarse:min-h-11">
				View exact values
			</summary>
			<table className="mt-2 w-full text-sm">
				<caption className="sr-only">{caption}</caption>
				<thead>
					<tr>
						{headers.map((header, index) => (
							<th
								key={header}
								scope="col"
								className={cn(
									'px-2 py-2 text-xs font-medium text-muted-foreground',
									index === 0 ? 'text-left' : 'text-right',
								)}
							>
								{header}
							</th>
						))}
					</tr>
				</thead>
				<tbody>
					{rows.map((cells, rowIndex) => (
						<tr key={rowIndex} className="border-t">
							{cells.map((cell, cellIndex) => (
								<td key={cellIndex} className="px-2 py-2">
									{cell}
								</td>
							))}
						</tr>
					))}
				</tbody>
			</table>
		</details>
	)
}
