import type { ReactNode } from 'react'

import { cn } from 'cn'

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Item, ItemActions, ItemContent, ItemDescription, ItemTitle } from '@/components/ui/item'

/** One setting: label (and optional hint) beside its value or control; stacked below `sm`. */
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
		<Item
			size="sm"
			className={cn(
				'flex-col items-stretch gap-1 rounded-none sm:flex-row sm:items-center sm:gap-4',
				className,
			)}
		>
			<ItemContent className="sm:max-w-1/3">
				<ItemTitle role="term" className="text-muted-foreground">
					{label}
				</ItemTitle>
				{description && <ItemDescription>{description}</ItemDescription>}
			</ItemContent>
			<ItemActions
				role="definition"
				className="min-w-0 text-sm font-medium break-words sm:flex-1 sm:justify-end sm:text-right"
			>
				{children}
			</ItemActions>
		</Item>
	)
}

/** A card of `SettingsRow`s separated by hairlines. */
export function SettingsGroup({ title, children }: { title?: string; children: ReactNode }) {
	return (
		<Card size="sm">
			{title && (
				<CardHeader>
					<CardTitle>{title}</CardTitle>
				</CardHeader>
			)}
			<CardContent className={cn('divide-y p-0', title && 'border-t')}>{children}</CardContent>
		</Card>
	)
}
