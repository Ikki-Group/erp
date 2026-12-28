import type { ReactNode } from 'react'

import { cn } from 'cn'
/** One setting: label (and optional hint) in a 12rem column with the value beside it; stacked below `sm`. */
export function SettingsRow({
	label,
	description,
	children,
	className,
}: {
	label: string
	description?: string
	children: ReactNode
	className?: string
}) {
	return (
		<div className={cn('grid gap-1 sm:grid-cols-[12rem_minmax(0,1fr)] sm:gap-4', className)}>
			<dt className="text-sm text-muted-foreground">
				{label}
				{description && <span className="block text-xs">{description}</span>}
			</dt>
			<dd className="min-w-0 text-sm break-words">{children}</dd>
		</div>
	)
}
/** A label-value list of `SettingsRow`s; the enclosing section supplies the title. */
export function SettingsGroup({
	children,
	className,
}: {
	children: ReactNode
	className?: string
}) {
	return <dl className={cn('grid gap-3', className)}>{children}</dl>
}
