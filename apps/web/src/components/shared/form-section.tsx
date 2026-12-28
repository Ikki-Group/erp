import { useId } from 'react'
import type { ReactNode } from 'react'

import { cn } from 'cn'

export interface FormSectionProps {
	title: string
	/** One short line that adds a fact the title does not say. */
	description?: string
	actions?: ReactNode
	/** `split` (default): title column left of the fields on `lg+`. `stacked`: header row above full-width content, for tables and wide lists. */
	layout?: 'split' | 'stacked'
	children: ReactNode
	className?: string
}

/** A titled, hairline-divided group of fields on a full-page form or detail page. */
export function FormSection({
	title,
	description,
	actions,
	layout = 'split',
	children,
	className,
}: FormSectionProps) {
	const id = useId()
	const heading = (
		<div className="min-w-0 space-y-1">
			<h2 id={id} className="font-heading text-sm font-semibold tracking-tight">
				{title}
			</h2>
			{description && <p className="text-sm text-muted-foreground">{description}</p>}
		</div>
	)

	if (layout === 'stacked') {
		return (
			<section aria-labelledby={id} className={cn('grid gap-4 border-t py-8', className)}>
				<div className="flex flex-wrap items-start justify-between gap-4">
					{heading}
					{actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
				</div>
				<div className="min-w-0">{children}</div>
			</section>
		)
	}

	return (
		<section
			aria-labelledby={id}
			className={cn(
				'grid gap-4 border-t py-8 lg:grid-cols-[16rem_minmax(0,1fr)] lg:gap-x-12',
				className,
			)}
		>
			<div className="min-w-0">
				{heading}
				{actions && <div className="flex flex-wrap gap-2 pt-2">{actions}</div>}
			</div>
			<div className="grid min-w-0 gap-4">{children}</div>
		</section>
	)
}
