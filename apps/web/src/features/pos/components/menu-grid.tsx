import { useState } from 'react'

import { useMutation, useQuery } from '@tanstack/react-query'

import { cn } from 'cn'
import { BanIcon, CircleCheckIcon, SearchIcon } from 'lucide-react'

import { EmptyState } from '@/components/ikki'
import { CurrencyDisplay } from '@/components/shared/currency-display'
import { usePermissionCheck } from '@/components/shared/permission-gate'
import { StatusBadge } from '@/components/shared/status-badge'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Skeleton } from '@/components/ui/skeleton'
import { toast } from '@/components/ui/toast'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'

import { menuCategoryResource, menuItemExtras, menuItemResource } from '@/features/menu/api.ts'
import type { MenuItemDto } from '@/features/menu/dto/index.ts'

import { useLocationContext } from '@/providers/location-provider.tsx'

interface MenuGridProps {
	onSelectItem: (item: MenuItemDto) => void
	/**
	 * Runs before an item is marked sold out. Resolves false to cancel the toggle.
	 * The POS uses it to save the cart first, so lines already in the cart stay payable.
	 */
	onBeforeMarkSoldOut?: (item: MenuItemDto) => Promise<boolean>
}

export function MenuGrid({ onSelectItem, onBeforeMarkSoldOut }: MenuGridProps) {
	const { activeLocation } = useLocationContext()
	const locationId = activeLocation?.id ?? 0

	const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(null)
	const [search, setSearch] = useState('')

	const categoriesQuery = useQuery(
		menuCategoryResource.list.queryOptions({
			locationId,
			page: 1,
			limit: 100,
			q: '',
		}),
	)

	const itemsQuery = useQuery(
		menuItemResource.list.queryOptions({
			locationId,
			page: 1,
			limit: 200,
			categoryId: selectedCategoryId ?? undefined,
			status: 'active',
			q: search,
		}),
	)

	const canToggleAvailability = usePermissionCheck({ permission: 'item.availability' })
	const availabilityMut = useMutation(menuItemExtras.availability.mutationOptions())
	const toggleAvailability = async (item: MenuItemDto) => {
		const isSoldOut = !item.isSoldOut
		if (isSoldOut && onBeforeMarkSoldOut && !(await onBeforeMarkSoldOut(item))) return
		availabilityMut.mutate(
			{ id: item.id, isSoldOut },
			{
				onSuccess: () =>
					toast.add({
						title: `${item.name} marked ${isSoldOut ? 'sold out' : 'available'}`,
						type: 'success',
					}),
				onError: () => toast.add({ title: 'Failed to update availability', type: 'error' }),
			},
		)
	}

	const categories = categoriesQuery.data?.data ?? []
	const items = itemsQuery.data?.data ?? []

	return (
		<div className="flex h-full flex-col gap-3">
			<div className="relative">
				<SearchIcon className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
				<Input
					placeholder="Search menu..."
					value={search}
					onChange={(e) => setSearch(e.target.value)}
					className="pl-9"
				/>
			</div>

			<ToggleGroup
				aria-label="Menu categories"
				variant="outline"
				size="lg"
				spacing={1}
				className="flex-wrap"
				value={[selectedCategoryId === null ? 'all' : String(selectedCategoryId)]}
				onValueChange={(value) => {
					// Single select: pressing the active item again empties the value; keep the selection.
					const next = value[0]
					if (next !== undefined) setSelectedCategoryId(next === 'all' ? null : Number(next))
				}}
			>
				<ToggleGroupItem value="all">All</ToggleGroupItem>
				{categories.map((cat) => (
					<ToggleGroupItem key={cat.id} value={String(cat.id)}>
						{cat.name}
					</ToggleGroupItem>
				))}
			</ToggleGroup>

			<ScrollArea className="flex-1">
				{itemsQuery.isLoading ? (
					<div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
						{Array.from({ length: 8 }).map((_, i) => (
							<Skeleton key={i} className="h-24 rounded-lg" />
						))}
					</div>
				) : items.length === 0 ? (
					<EmptyState title="No menu items found" />
				) : (
					<div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
						{items.map((item) => (
							<MenuTile
								key={item.id}
								item={item}
								onSelect={onSelectItem}
								onToggleAvailability={canToggleAvailability ? toggleAvailability : undefined}
								toggling={availabilityMut.isPending && availabilityMut.variables?.id === item.id}
							/>
						))}
					</div>
				)}
			</ScrollArea>
		</div>
	)
}

interface MenuTileProps {
	item: MenuItemDto
	onSelect: (item: MenuItemDto) => void
	/** Set only for users who may toggle availability (`item.availability`). */
	onToggleAvailability?: (item: MenuItemDto) => void
	toggling?: boolean
}

/** Menu tile: the add button plus, as a sibling (never nested), the sold-out toggle. */
export function MenuTile({ item, onSelect, onToggleAvailability, toggling }: MenuTileProps) {
	return (
		<div className="relative">
			<button
				type="button"
				disabled={item.isSoldOut}
				onClick={() => onSelect(item)}
				className={cn(
					'flex size-full min-h-24 flex-col items-start gap-1 rounded-lg border bg-card p-3 text-left transition-colors enabled:hover:bg-accent disabled:cursor-not-allowed disabled:bg-muted',
					onToggleAvailability && 'pr-12',
				)}
			>
				<span
					className={cn(
						'line-clamp-2 text-sm font-medium',
						item.isSoldOut && 'text-muted-foreground',
					)}
				>
					{item.name}
				</span>
				<CurrencyDisplay
					value={item.basePrice}
					className="font-mono text-xs text-muted-foreground tabular-nums"
				/>
				{item.isSoldOut && (
					<StatusBadge variant="warning" className="mt-auto">
						Sold out
					</StatusBadge>
				)}
			</button>
			{onToggleAvailability && (
				<Button
					variant="ghost"
					size="icon"
					className="absolute top-1 right-1"
					aria-label={`Mark ${item.name} ${item.isSoldOut ? 'available' : 'sold out'}`}
					disabled={toggling}
					onClick={() => onToggleAvailability(item)}
				>
					{item.isSoldOut ? <CircleCheckIcon /> : <BanIcon />}
				</Button>
			)}
		</div>
	)
}
