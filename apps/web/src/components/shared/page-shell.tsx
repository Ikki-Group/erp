import type { ReactNode } from 'react'

import { cn } from 'cn'

import { PageHeader } from '@/components/ikki/page-header'

export interface PageShellProps {
	title: string
	description?: string
	/** Record count shown as a badge next to the title. */
	count?: number
	actions?: ReactNode
	/** Heading level of the title; `2` for a page embedded in another page's tab. */
	level?: 1 | 2
	children: ReactNode
	className?: string
	contentClassName?: string
}

/** The standard outer composition for authenticated pages. */
export function PageShell({
	title,
	description,
	count,
	actions,
	level,
	children,
	className,
	contentClassName,
}: PageShellProps) {
	return (
		<div className={cn('space-y-6', className)}>
			<PageHeader
				title={title}
				description={description}
				count={count}
				actions={actions}
				level={level}
			/>
			<div className={cn('min-w-0', contentClassName)}>{children}</div>
		</div>
	)
}
