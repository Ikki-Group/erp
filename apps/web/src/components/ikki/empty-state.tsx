import type { ReactNode } from 'react'

import { cn } from 'cn'
import { InboxIcon, SearchXIcon } from 'lucide-react'

import { IconTile } from '@/components/reui/icon-tile'

import {
	Empty,
	EmptyContent,
	EmptyDescription,
	EmptyHeader,
	EmptyMedia,
	EmptyTitle,
} from '@/components/ui/empty'

interface EmptyStateProps {
	title: string
	description?: string
	icon?: ReactNode
	action?: ReactNode
	/** `first-run`: nothing recorded yet. `no-results`: filters or search matched nothing. */
	preset?: 'first-run' | 'no-results'
	className?: string
}

export function EmptyState({
	title,
	description,
	icon,
	action,
	preset = 'first-run',
	className,
}: EmptyStateProps) {
	return (
		<Empty className={cn('animate-in fade-in-0 zoom-in-98 py-10 duration-200', className)}>
			<EmptyHeader>
				<EmptyMedia>
					<IconTile variant="soft" size="lg">
						{icon ?? (preset === 'no-results' ? <SearchXIcon /> : <InboxIcon />)}
					</IconTile>
				</EmptyMedia>
				<EmptyTitle className="font-semibold">{title}</EmptyTitle>
				{description && <EmptyDescription>{description}</EmptyDescription>}
			</EmptyHeader>
			{action && <EmptyContent>{action}</EmptyContent>}
		</Empty>
	)
}
