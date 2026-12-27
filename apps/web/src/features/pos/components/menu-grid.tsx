import { useState } from 'react'

import { useMutation, useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'

import { cn } from 'cn'
import { BanIcon, CircleCheckIcon, SearchIcon, UtensilsCrossedIcon } from 'lucide-react'

import { EmptyState } from '@/components/ikki'
import { CurrencyDisplay } from '@/components/shared/currency-display'
import { PageError } from '@/components/shared/page-error'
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
			limit: 100,
			categoryId: selectedCategoryId ?? undefined,
			status: 'active',
			q: search,
		}),
	)

	const canToggleAvailability = usePermissionCheck({ permission: 'item.availability' })
	const canManageMenu = usePermissionCheck({ permission: 'item.create' })
	const availabilityMut = useMutation(menuItemExtras.availability.mutationOptions())
	// The item whose cart is being saved before it is marked sold out; its toggle stays disabled.
	const [preparingId, setPreparingId] = useState<number | null>(null)
	const toggleAvailability = async (item: MenuItemDto) => {
		const isSoldOut = !item.isSoldOut
		if (isSoldOut && onBeforeMarkSoldOut) {
			setPreparingId(item.id)
			try {
				if (!(await onBeforeMarkSoldOut(item))) return
			} finally {
				setPreparingId(null)
			}
		}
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
				) : itemsQuery.isError ? (
					<MenuStatePanel kind="error" onRetry={() => void itemsQuery.refetch()} />
				) : items.length === 0 ? (
					<MenuStatePanel
						kind={search.trim() !== '' || selectedCategoryId !== null ? 'no-match' : 'unconfigured'}
						query={search.trim()}
						canManageMenu={canManageMenu}
						onClearFilters={() => {
							setSearch('')
							setSelectedCategoryId(null)
						}}
					/>
				) : (
					<div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
						{items.map((item) => (
							<MenuTile
								key={item.id}
								item={item}
								onSelect={onSelectItem}
								onToggleAvailability={canToggleAvailability ? toggleAvailability : undefined}
								toggling={
									preparingId === item.id ||
									(availabilityMut.isPending && availabilityMut.variables?.id === item.id)
								}
							/>
						))}
					</div>
				)}
			</ScrollArea>
		</div>
	)
}

interface MenuStatePanelProps {
	kind: 'unconfigured' | 'no-match' | 'error'
	query?: string
	canManageMenu?: boolean
	onClearFilters?: () => void
	onRetry?: () => void
}

/**
 * The three ways the menu area can have nothing to sell, each with the next step
 * this user can actually take: a cashier retries or clears a search, a manager can
 * also go add items.
 */
export function MenuStatePanel({
	kind,
	query,
	canManageMenu,
	onClearFilters,
	onRetry,
}: MenuStatePanelProps) {
	if (kind === 'error') {
		return (
			<PageError
				title="The menu did not load"
				message="Check the connection and try again. The cart is kept."
				onRetry={onRetry}
			/>
		)
	}
	if (kind === 'no-match') {
		return (
			<EmptyState
				preset="no-results"
				title={query ? `No menu items match "${query}"` : 'No items in this category'}
				description="Try another word or category."
				action={
					<Button variant="outline" onClick={onClearFilters}>
						Clear search and category
					</Button>
				}
			/>
		)
	}
	return (
		<EmptyState
			icon={<UtensilsCrossedIcon className="size-5" />}
			title="This location has no menu yet"
			description={
				canManageMenu
					? 'Add menu items so the cashier has something to sell.'
					: 'Ask a manager to add menu items for this location.'
			}
			action={
				canManageMenu ? (
					<Button nativeButton={false} render={<Link to="/master/menu" />}>
						Set up the menu
					</Button>
				) : undefined
			}
		/>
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
