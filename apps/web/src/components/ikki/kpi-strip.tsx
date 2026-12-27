import type { ReactNode } from 'react'

import { cn } from 'cn'
import { ArrowDownRightIcon, ArrowUpRightIcon, MinusIcon } from 'lucide-react'
import { Area, AreaChart } from 'recharts'

import { IconTile } from '@/components/reui/icon-tile'

import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ChartContainer } from '@/components/ui/chart'
import type { ChartConfig } from '@/components/ui/chart'
import { Skeleton } from '@/components/ui/skeleton'
export type KpiTone = 'default' | 'success' | 'warning' | 'info' | 'destructive'
/** Icon tint per tone. Shared with `DataCard` so cards and KPI tiles read as one family. */
export const KPI_TONE_CLASS: Record<KpiTone, string> = {
	default: 'text-primary',
	success: 'text-success',
	warning: 'text-warning',
	info: 'text-info',
	destructive: 'text-destructive',
}
/** Change versus a comparison period. The label carries the meaning; color only reinforces it. */
export interface KpiTrend {
	/** e.g. `+12.5%` or `+3`. */
	label: string
	direction: 'up' | 'down' | 'flat'
	/** The comparison, e.g. `vs yesterday`. */
	caption?: string
}

const TREND_TONE: Record<KpiTrend['direction'], string> = {
	up: 'text-success',
	down: 'text-destructive',
	flat: 'text-muted-foreground',
}

const TREND_ICON = { up: ArrowUpRightIcon, down: ArrowDownRightIcon, flat: MinusIcon }

const sparklineConfig = { value: { label: 'Value', color: 'var(--primary)' } } satisfies ChartConfig

/** Decorative series shape; the tile's value and trend carry the numbers. */
function Sparkline({ values }: { values: readonly number[] }) {
	const data = values.map((value, index) => ({ index, value }))
	return (
		<ChartContainer
			config={sparklineConfig}
			aria-hidden
			data-slot="kpi-sparkline"
			className="pointer-events-none aspect-auto h-8 w-full"
		>
			<AreaChart data={data} margin={{ top: 2, right: 0, bottom: 2, left: 0 }}>
				<Area
					type="monotone"
					dataKey="value"
					stroke="var(--color-value)"
					fill="var(--color-value)"
					fillOpacity={0.15}
					strokeWidth={1.5}
					dot={false}
					isAnimationActive={false}
				/>
			</AreaChart>
		</ChartContainer>
	)
}

/** The KPI row: two per row on phones; four, five or six on desktop. */
export function KpiStrip({
	children,
	columns = 4,
	className,
}: {
	children: ReactNode
	columns?: 4 | 5 | 6
	className?: string
}) {
	return (
		<div
			className={cn(
				'grid grid-cols-2 gap-3',
				columns === 6 ? 'lg:grid-cols-3 xl:grid-cols-6' : 'lg:grid-cols-4',
				columns === 5 && 'xl:grid-cols-5',
				className,
			)}
		>
			{children}
		</div>
	)
}
interface KpiTileProps {
	label: string
	/** A number is formatted id-ID; pass a node (e.g. `CurrencyDisplay`) for money. */
	value: ReactNode
	description?: ReactNode
	icon?: ReactNode
	/** Tints the icon tile to match the metric's meaning. Defaults to the brand color. */
	tone?: KpiTone
	/** Change versus a comparison period, shown under the value. */
	trend?: KpiTrend
	/** Series shape drawn under the value (at least two points); decorative, hidden from assistive tech. */
	sparkline?: readonly number[]
	/** Shows skeleton placeholders instead of the value and description. */
	isLoading?: boolean
	/** The metric failed to load: shows "—" and "Could not load" instead of a value that looks healthy. */
	isError?: boolean
	/** With `isError`, shows a "Try again" button that calls this (e.g. refetch the source query). */
	onRetry?: () => void
	/** Makes the whole tile a keyboard-operable button (e.g. navigate to the detail list). Ignored while `isError`. */
	onClick?: () => void
	className?: string
}
/** A metric tile; only actionable tiles enter the tab order. */
export function KpiTile({
	label,
	value,
	description,
	icon,
	tone = 'default',
	trend,
	sparkline,
	isLoading = false,
	isError = false,
	onRetry,
	onClick: onTileClick,
	className,
}: KpiTileProps) {
	// An errored tile is not a button, so the retry button never nests in one.
	const onClick = isError ? undefined : onTileClick
	return (
		<Card
			size="sm"
			data-slot="kpi-tile"
			role={onClick ? 'button' : undefined}
			tabIndex={onClick ? 0 : undefined}
			onClick={onClick}
			onKeyDown={
				onClick
					? (e) => {
							if (e.key === 'Enter' || e.key === ' ') {
								e.preventDefault()
								onClick()
							}
						}
					: undefined
			}
			className={cn(
				'gap-2 px-3 transition-colors',
				onClick &&
					'cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-ring/40 hover:bg-muted/30',
				className,
			)}
		>
			<div className="flex items-start justify-between gap-3">
				<p className="text-xs font-medium text-muted-foreground">{label}</p>
				{icon && (
					<IconTile variant="soft" size="sm" className={KPI_TONE_CLASS[isError ? 'default' : tone]}>
						{icon}
					</IconTile>
				)}
			</div>
			{isLoading ? (
				<div className="space-y-2">
					<Skeleton className="h-8 w-24" />
					<Skeleton className="h-4 w-32" />
				</div>
			) : isError ? (
				<div className="space-y-1">
					<p className="font-heading text-3xl font-semibold tracking-tight">—</p>
					<p className="text-xs text-muted-foreground">Could not load</p>
					{onRetry && (
						<Button variant="ghost" size="xs" className="-ml-2" onClick={onRetry}>
							Try again
						</Button>
					)}
				</div>
			) : (
				<div className="space-y-1">
					<p className="font-heading text-3xl font-semibold tracking-tight tabular-nums">
						{typeof value === 'number' ? value.toLocaleString('id-ID') : value}
					</p>
					{description && <p className="text-xs text-muted-foreground">{description}</p>}
					{trend && <TrendLine trend={trend} />}
					{sparkline && sparkline.length > 1 && <Sparkline values={sparkline} />}
				</div>
			)}
		</Card>
	)
}

function TrendLine({ trend }: { trend: KpiTrend }) {
	const Icon = TREND_ICON[trend.direction]
	return (
		<p className={cn('flex items-center gap-1 text-xs font-medium', TREND_TONE[trend.direction])}>
			<Icon className="size-3.5 shrink-0" aria-hidden />
			<span className="tabular-nums">{trend.label}</span>
			{trend.caption && (
				<span className="truncate font-normal text-muted-foreground">{trend.caption}</span>
			)}
		</p>
	)
}
