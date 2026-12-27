import type { ReactNode } from 'react'

import { cn } from 'cn'

import { Badge } from '@/components/ui/badge'

interface PageHeaderProps {
	title: string
	description?: string
	/** Record count shown as a badge next to the title. */
	count?: number
	actions?: ReactNode
	/** `2` when the header sits inside another page (tab panel), so the page keeps one `h1`. */
	level?: 1 | 2
	className?: string
}

export function PageHeader({
	title,
	description,
	count,
	actions,
	level = 1,
	className,
}: PageHeaderProps) {
	const Heading = level === 1 ? 'h1' : 'h2'
	return (
		<div
			className={cn(
				'flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4',
				className,
			)}
		>
			<div className="min-w-0 space-y-1">
				<div className="flex min-w-0 items-center gap-2">
					<Heading
						className={cn(
							'font-heading font-semibold tracking-tight',
							level === 1 ? 'text-xl sm:text-2xl' : 'text-base',
						)}
					>
						{title}
					</Heading>
					{count !== undefined && (
						<Badge variant="secondary" className="font-mono tabular-nums">
							{count}
						</Badge>
					)}
				</div>
				{description && <p className="text-xs text-muted-foreground">{description}</p>}
			</div>
			{actions && <div className="flex flex-wrap items-center gap-2 sm:shrink-0">{actions}</div>}
		</div>
	)
}
