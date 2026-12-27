import { useState } from 'react'
import type { ReactElement, ReactNode } from 'react'

import { mergeProps } from '@base-ui/react/merge-props'
import { useRender } from '@base-ui/react/use-render'
import { BellIcon, CheckCheckIcon, ChevronRightIcon, RefreshCwIcon } from 'lucide-react'

import { IconTile } from '@/components/reui/icon-tile'

import { Button } from '@/components/ui/button'
import {
	Popover,
	PopoverContent,
	PopoverDescription,
	PopoverHeader,
	PopoverTitle,
	PopoverTrigger,
} from '@/components/ui/popover'
import { Skeleton } from '@/components/ui/skeleton'

import { EmptyState } from '../empty-state'
import { KPI_TONE_CLASS } from '../kpi-strip'
import type { KpiTone } from '../kpi-strip'

export interface NotificationMenuItem {
	id: string
	/** What waits, e.g. `3 draft goods receipts`. */
	title: string
	/** Where it waits (location name). */
	location: string
	icon: ReactNode
	tone?: KpiTone
	/** The link element the row renders as, e.g. `<Link to="/inventory/receiving" />`. */
	render: ReactElement
}

interface NotificationsMenuProps {
	items: readonly NotificationMenuItem[]
	isLoading?: boolean
	isError?: boolean
	onRetry?: () => void
}

/** Header bell with a popover list of waiting work; each row links to where it is resolved. */
export function NotificationsMenu({
	items,
	isLoading = false,
	isError = false,
	onRetry,
}: NotificationsMenuProps) {
	const [open, setOpen] = useState(false)
	const count = items.length
	return (
		<Popover open={open} onOpenChange={setOpen}>
			<PopoverTrigger
				render={
					<Button
						variant="ghost"
						size="icon-sm"
						className="relative"
						aria-label={count > 0 ? `Notifications, ${count} waiting` : 'Notifications'}
					/>
				}
			>
				<BellIcon className="text-foreground" />
				{count > 0 && (
					<span
						aria-hidden
						className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[0.625rem] leading-none font-semibold text-primary-foreground tabular-nums ring-2 ring-background"
					>
						{count > 9 ? '9+' : count}
					</span>
				)}
			</PopoverTrigger>
			<PopoverContent align="end" className="w-80 max-w-[calc(100vw-1rem)] gap-0 p-0">
				<PopoverHeader className="border-b px-3 py-2.5">
					<PopoverTitle>Notifications</PopoverTitle>
					<PopoverDescription>Work waiting at your locations.</PopoverDescription>
				</PopoverHeader>
				{isLoading ? (
					<div className="space-y-2 p-3" aria-busy>
						<Skeleton className="h-10 w-full" />
						<Skeleton className="h-10 w-full" />
					</div>
				) : isError ? (
					<div className="flex items-center justify-between gap-2 px-3 py-3">
						<p className="text-xs text-destructive">Could not load notifications.</p>
						{onRetry && (
							<Button variant="ghost" size="sm" onClick={onRetry}>
								<RefreshCwIcon />
								Try again
							</Button>
						)}
					</div>
				) : count === 0 ? (
					<EmptyState
						className="py-6"
						icon={<CheckCheckIcon />}
						title="You're all caught up"
						description="Nothing is waiting for you right now."
					/>
				) : (
					<ul className="max-h-[min(24rem,60svh)] divide-y overflow-y-auto">
						{items.map((item) => (
							<li key={item.id}>
								<NotificationRow item={item} onSelect={() => setOpen(false)} />
							</li>
						))}
					</ul>
				)}
			</PopoverContent>
		</Popover>
	)
}

function NotificationRow({ item, onSelect }: { item: NotificationMenuItem; onSelect: () => void }) {
	return useRender({
		render: item.render,
		props: mergeProps<'a'>(
			{
				className:
					'flex items-center gap-3 px-3 py-2.5 text-left outline-none hover:bg-muted/50 focus-visible:bg-muted focus-visible:ring-2 focus-visible:ring-ring/30 focus-visible:ring-inset pointer-coarse:min-h-11',
				onClick: onSelect,
				children: (
					<>
						<IconTile variant="soft" size="sm" className={KPI_TONE_CLASS[item.tone ?? 'default']}>
							{item.icon}
						</IconTile>
						<span className="min-w-0 flex-1">
							<span className="block text-sm font-medium text-foreground">{item.title}</span>
							<span className="block truncate text-xs text-muted-foreground">{item.location}</span>
						</span>
						<ChevronRightIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
					</>
				),
			},
			{},
		),
	})
}
