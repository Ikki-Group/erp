import type { ReactNode } from 'react'

import { cn } from 'cn'

import { IconTile } from '@/components/reui/icon-tile'

import { Card } from '@/components/ui/card'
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
/** The KPI row: two per row on phones, four (or five) on desktop. */
export function KpiStrip({
	children,
	columns = 4,
	className,
}: {
	children: ReactNode
	columns?: 4 | 5
	className?: string
}) {
	return (
		<div
			className={cn(
				'grid grid-cols-2 gap-3 lg:grid-cols-4',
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
	/** Shows skeleton placeholders instead of the value and description. */
	isLoading?: boolean
	/** Makes the whole tile a keyboard-operable button (e.g. navigate to the detail list). */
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
	isLoading = false,
	onClick,
	className,
}: KpiTileProps) {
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
					<IconTile variant="soft" size="sm" className={KPI_TONE_CLASS[tone]}>
						{icon}
					</IconTile>
				)}
			</div>
			{isLoading ? (
				<div className="space-y-2">
					<Skeleton className="h-8 w-24" />
					<Skeleton className="h-4 w-32" />
				</div>
			) : (
				<div className="space-y-1">
					<p className="font-heading text-2xl font-semibold tracking-tight tabular-nums">
						{typeof value === 'number' ? value.toLocaleString('id-ID') : value}
					</p>
					{description && <p className="text-xs text-muted-foreground">{description}</p>}
				</div>
			)}
		</Card>
	)
}
