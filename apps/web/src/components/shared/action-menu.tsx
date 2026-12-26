import type { ReactNode } from 'react'

import { MoreHorizontalIcon } from 'lucide-react'

import { Button } from '@/components/ui/button'
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

export interface ActionMenuItem {
	label: string
	icon?: ReactNode
	onClick: () => void
	variant?: 'default' | 'destructive'
	disabled?: boolean
}

export interface ActionMenuProps {
	items: ActionMenuItem[]
	/** Accessible label for the trigger button. */
	label?: string
	/** Alignment of the dropdown. */
	align?: 'start' | 'end' | 'center'
	className?: string
}

export function ActionMenu({
	items,
	label = 'Actions',
	align = 'end',
	className,
}: ActionMenuProps) {
	const regularItems = items.filter((i) => i.variant !== 'destructive')
	const destructiveItems = items.filter((i) => i.variant === 'destructive')

	return (
		<DropdownMenu>
			<DropdownMenuTrigger
				render={<Button variant="ghost" size="icon-sm" aria-label={label} className={className} />}
				// Opening the menu must not bubble into a clickable row (DataGrid onRowClick).
				onClick={(event) => event.stopPropagation()}
			>
				<MoreHorizontalIcon />
			</DropdownMenuTrigger>
			<DropdownMenuContent align={align}>
				{regularItems.map((item) => (
					<DropdownMenuItem key={item.label} onClick={item.onClick} disabled={item.disabled}>
						{item.icon}
						{item.label}
					</DropdownMenuItem>
				))}
				{destructiveItems.length > 0 && regularItems.length > 0 && <DropdownMenuSeparator />}
				{destructiveItems.map((item) => (
					<DropdownMenuItem
						key={item.label}
						onClick={item.onClick}
						disabled={item.disabled}
						variant="destructive"
					>
						{item.icon}
						{item.label}
					</DropdownMenuItem>
				))}
			</DropdownMenuContent>
		</DropdownMenu>
	)
}
