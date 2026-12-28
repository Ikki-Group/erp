import type { ReactNode } from 'react'

import { cn } from 'cn'
export interface DataCardProps {
	title: string
	description?: string
	actions?: ReactNode
	children: ReactNode
	className?: string
}
/** A titled card for dashboard panels (charts, lists). Detail and form pages use sections, not cards. */
export function DataCard({ title, description, actions, children, className }: DataCardProps) {
	return (
		<div
			data-slot="data-card"
			className={cn('min-w-0 rounded-lg border bg-card text-card-foreground', className)}
		>
			<div className="flex items-start justify-between gap-4 px-4 pt-4">
				<div className="min-w-0 space-y-0.5">
					<h2 className="text-sm font-semibold tracking-tight">{title}</h2>
					{description && <p className="text-xs text-muted-foreground">{description}</p>}
				</div>
				{actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
			</div>
			<div className="min-w-0 p-4">{children}</div>
		</div>
	)
}
