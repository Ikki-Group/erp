import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { useQueries, useQuery } from '@tanstack/react-query'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import type { ColumnDef } from '@tanstack/react-table'

import { EditIcon, LayersIcon, PlusIcon, TagIcon, TrashIcon } from 'lucide-react'
import { z } from 'zod'

import { getActiveLocationId } from '@/lib/api'

import { createEntityColumns, useResourceList } from '@/components/data-table'
import { listSearchSchema } from '@/components/data-table/list-search.ts'
import type { DataGridFeatures } from '@/components/reui/data-grid/data-grid'
import { EntityListPage } from '@/components/shared/entity-list-page'
import { formDialog } from '@/components/shared/form-dialog'
import { InlineAlert } from '@/components/shared/inline-alert'
import { LocationRequiredPage } from '@/components/shared/location-required-page'
import { PageTabs, pageTabPanelId } from '@/components/shared/page-tabs'
import { usePermissionCheck } from '@/components/shared/permission-gate'
import { StatusBadge, type StatusBadgeVariant } from '@/components/shared/status-badge'
import { TableToolbar } from '@/components/shared/table-toolbar'
import { useWorkflowAction } from '@/components/shared/workflow-action'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

import type { AuthLocation } from '@/features/auth/dto'
import { menuCategoryResource, menuItemResource, modifierGroupResource } from '@/features/menu/api'
import { CategoryFormBody } from '@/features/menu/components/category-form'
import { MenuCategoryFilter } from '@/features/menu/components/menu-category-filter'
import { MENU_ITEM_STATUS_OPTIONS, MenuItemStatusEnum } from '@/features/menu/dto'
import type { MenuCategoryDto, MenuItemDto, ModifierGroupDto } from '@/features/menu/dto'

import { useLocationContext } from '@/providers/location-provider'

const menuSearchSchema = listSearchSchema.omit({ sort: true }).extend({
	tab: z.enum(['items', 'modifiers']).default('items'),
	categoryId: z.coerce.number().int().positive().optional(),
	status: MenuItemStatusEnum.optional().catch(undefined),
})
export const Route = createFileRoute('/_authenticated/master/menu/')({
	staticData: { anyOf: ['item.read', 'category.read', 'modifier.read'] },
	validateSearch: menuSearchSchema,
	component: MenuRoute,
})
const itemColumns = createEntityColumns<MenuItemDto>()

const ITEM_STATUS_LABELS = {
	active: { label: 'Active', variant: 'success' },
	inactive: { label: 'Inactive', variant: 'outline' },
} as const satisfies Record<MenuItemStatusEnum, { label: string; variant: StatusBadgeVariant }>
const modifierColumns = createEntityColumns<ModifierGroupDto>()
const tabs = [
	{ id: 'items', label: 'Menu items' },
	{ id: 'modifiers', label: 'Modifier groups' },
]

function MenuRoute() {
	const { activeLocation } = useLocationContext()
	const search = Route.useSearch()
	const navigate = useNavigate({ from: Route.fullPath })
	if (!activeLocation)
		return (
			<LocationRequiredPage
				title="Menu"
				description="Manage menu items, categories and modifiers."
				message="Select a location first to manage the menu."
			/>
		)
	const navigation = (
		<PageTabs
			tabs={tabs}
			activeTab={search.tab}
			onTabChange={(tab) =>
				void navigate({
					search: {
						page: 1,
						pageSize: search.pageSize,
						tab: tab === 'modifiers' ? 'modifiers' : 'items',
					},
				})
			}
		/>
	)
	return search.tab === 'modifiers' ? (
		<ModifierList key={activeLocation.id} location={activeLocation} navigation={navigation} />
	) : (
		<MenuItems key={activeLocation.id} location={activeLocation} navigation={navigation} />
	)
}

interface ListProps {
	location: AuthLocation
	navigation: React.ReactNode
}

function MenuItems({ location, navigation }: ListProps) {
	const search = Route.useSearch()
	const navigate = useNavigate({ from: Route.fullPath })
	const canRead = usePermissionCheck({ permission: 'item.read' })
	const canCreate = usePermissionCheck({ permission: 'item.create' })
	const canEdit = usePermissionCheck({ permission: 'item.update' })
	const canDelete = usePermissionCheck({ permission: 'item.delete' })
	const canReadCategories = usePermissionCheck({ permission: 'category.read' })
	const query = useQuery({
		...menuItemResource.list.queryOptions({
			page: search.page,
			limit: search.pageSize,
			q: search.q,
			categoryId: search.categoryId,
			status: search.status,
			locationId: location.id,
		}),
		enabled: canRead,
		throwOnError: false,
	})
	const { run: remove, isPending: deleting } = useWorkflowAction<MenuItemDto>({
		availability: () => canDelete && getActiveLocationId() === location.id,
		confirmation: (item) => ({
			title: 'Delete menu item?',
			description: `"${item.name}" (${item.sku}) will be permanently deleted.`,
			confirmLabel: 'Delete',
			variant: 'destructive',
		}),
		execute: (item) => menuItemResource.remove.fetch({ id: item.id }),
		successMessage: 'Menu item deleted.',
	})
	const columns = useMemo(
		() =>
			[
				itemColumns.code('sku', { header: 'SKU', size: 120, enableSorting: false }),
				itemColumns.text('name', { header: 'Name', size: 200, enableSorting: false }),
				itemColumns.money('basePrice', { header: 'Price', size: 120, enableSorting: false }),
				itemColumns.status('status', ITEM_STATUS_LABELS, {
					header: 'Status',
					size: 160,
					enableSorting: false,
					// oxlint-disable-next-line react/no-unstable-nested-components -- cell renderer
					cell: ({ row }) => {
						const status = ITEM_STATUS_LABELS[row.original.status]
						return (
							<span className="flex items-center gap-1.5">
								<StatusBadge variant={status.variant}>{status.label}</StatusBadge>
								{row.original.isSoldOut && <StatusBadge variant="warning">Sold out</StatusBadge>}
							</span>
						)
					},
				}),
				itemColumns.actions({
					// oxlint-disable-next-line react/no-unstable-nested-components -- action factory
					getItems: (item) => [
						canEdit && {
							label: 'Edit',
							icon: <EditIcon />,
							onClick: () =>
								navigate({ to: '/master/menu/items/$itemId', params: { itemId: String(item.id) } }),
						},
						canDelete && {
							label: 'Delete',
							icon: <TrashIcon />,
							onClick: () => remove(item),
							variant: 'destructive',
							disabled: deleting,
						},
					],
				}),
			] as ColumnDef<DataGridFeatures, MenuItemDto>[],
		[canEdit, canDelete, deleting, remove, navigate],
	)
	const list = useResourceList({
		query,
		columns,
		search,
		onSearchChange: (next) => navigate({ search: next }),
		hasFilters: (value) => value.categoryId !== undefined || value.status !== undefined,
	})
	return (
		<div
			role="tabpanel"
			id={pageTabPanelId('items')}
			aria-labelledby="tab-items"
			className="space-y-6"
		>
			{canRead ? (
				<EntityListPage
					title="Menu"
					description={`Manage menu items at ${location.name}.`}
					list={list}
					createAction={
						canCreate ? (
							<Button onClick={() => navigate({ to: '/master/menu/items/new' })}>
								<PlusIcon />
								Add menu item
							</Button>
						) : undefined
					}
					emptyState={{
						title: 'No menu items yet',
						description: 'Add your first menu item to get started.',
					}}
					emptyMessage="No menu items match your filters."
					toolbar={
						<div className="space-y-3">
							{navigation}
							<div className="flex flex-wrap items-start gap-2">
								<TableToolbar
									className="min-w-0 flex-1"
									searchValue={list.globalFilter}
									onSearchChange={(q) => list.setFilters({ q: q.trim() || undefined })}
									searchPlaceholder="Search menu items..."
									filters={[
										{
											key: 'status',
											label: 'Status',
											value: search.status,
											onChange: (value) =>
												list.setFilters({ status: MenuItemStatusEnum.safeParse(value).data }),
											options: MENU_ITEM_STATUS_OPTIONS,
											allLabel: 'All statuses',
										},
									]}
								/>
								{canReadCategories && (
									<MenuCategoryFilter
										locationId={location.id}
										value={search.categoryId}
										onChange={(categoryId) => list.setFilters({ categoryId })}
									/>
								)}
							</div>
						</div>
					}
				/>
			) : (
				<>
					{navigation}
					<p role="status">You do not have permission to view menu items.</p>
				</>
			)}
			<CategoryManagement location={location} />
		</div>
	)
}

function CategoryManagement({ location }: { location: AuthLocation }) {
	const canRead = usePermissionCheck({ permission: 'category.read' })
	const canCreate = usePermissionCheck({ permission: 'category.create' })
	const canEdit = usePermissionCheck({ permission: 'category.update' })
	const canDelete = usePermissionCheck({ permission: 'category.delete' })
	const live = useRef({ canCreate, canEdit, mounted: true })
	useEffect(() => {
		live.current.canCreate = canCreate
		live.current.canEdit = canEdit
	}, [canCreate, canEdit])
	useEffect(() => {
		live.current.mounted = true
		return () => {
			live.current.mounted = false
		}
	}, [])
	const [pageCount, setPageCount] = useState(1)
	const pages = useQueries({
		queries: Array.from({ length: pageCount }, (_, index) => ({
			...menuCategoryResource.list.queryOptions({
				page: index + 1,
				limit: 25,
				locationId: location.id,
			}),
			enabled: canRead,
			throwOnError: false,
		})),
	})
	const categories = pages.flatMap((page) => page.data?.data ?? [])
	const last = pages[pages.length - 1]!
	const failed = pages.filter((page) => page.isError)
	const more = !!last.data && last.data.meta.page < last.data.meta.totalPages
	const openCategory = useCallback(
		async (category?: MenuCategoryDto) => {
			const canSave = () =>
				live.current.mounted &&
				(category ? live.current.canEdit : live.current.canCreate) &&
				getActiveLocationId() === (category?.locationId ?? location.id)
			if (!canSave()) return
			await formDialog({
				title: category ? 'Edit category' : 'Add category',
				description: category
					? `Edit "${category.name}" at ${location.name}.`
					: `Create a menu category at ${location.name}.`,
				// oxlint-disable-next-line react/no-unstable-nested-components -- callable dialog renderer
				content: ({ close }) => (
					<CategoryFormBody
						category={category}
						location={location}
						canSave={canSave}
						onSaved={() => close(true)}
						onCancel={() => close(false)}
					/>
				),
			})
		},
		[location],
	)
	const { run: remove, isPending: deleting } = useWorkflowAction<MenuCategoryDto>({
		availability: (category) => canDelete && getActiveLocationId() === category.locationId,
		confirmation: (category) => ({
			title: 'Delete category?',
			description: `"${category.name}" will be permanently deleted.`,
			confirmLabel: 'Delete',
			variant: 'destructive',
		}),
		execute: (category) => menuCategoryResource.remove.fetch({ id: category.id }),
		successMessage: 'Category deleted.',
	})
	if (!canRead && !canCreate) return null
	return (
		<Card size="sm">
			<CardHeader>
				<CardTitle>
					<h2 className="font-heading text-sm font-semibold tracking-tight">Categories</h2>
				</CardTitle>
				{canCreate && (
					<CardAction>
						<Button size="sm" variant="outline" onClick={() => openCategory()}>
							<TagIcon />
							Add category
						</Button>
					</CardAction>
				)}
			</CardHeader>
			{canRead && (
				<>
					{failed.length > 0 && (
						<CardContent>
							<InlineAlert variant="error">
								<div className="flex flex-wrap items-center justify-between gap-3">
									<p>Could not load categories. The last loaded data is still shown.</p>
									<Button
										size="sm"
										variant="outline"
										disabled={failed.some((page) => page.isFetching)}
										onClick={() => failed.forEach((page) => void page.refetch())}
									>
										Try loading categories again
									</Button>
								</div>
							</InlineAlert>
						</CardContent>
					)}
					{pages[0]!.isPending ? (
						<CardContent>
							<p role="status" className="text-sm text-muted-foreground">
								Loading categories…
							</p>
						</CardContent>
					) : failed.length === 0 && categories.length === 0 ? (
						<CardContent>
							<p className="text-sm text-muted-foreground">No categories yet.</p>
						</CardContent>
					) : null}
					{categories.length > 0 && (
						<CardContent className="divide-y border-t p-0">
							{categories.map((category) => (
								<div
									key={category.id}
									className="flex items-center justify-between gap-3 px-3 py-2"
								>
									<div className="min-w-0">
										<span className="break-words text-sm font-medium">{category.name}</span>
										<Badge variant="outline" className="ml-2 font-mono tabular-nums">
											{category.sortOrder}
										</Badge>
									</div>
									<div className="flex shrink-0 gap-1">
										{canEdit && (
											<Button
												size="icon"
												variant="ghost"
												aria-label={`Edit category ${category.name}`}
												onClick={() => openCategory(category)}
											>
												<EditIcon />
											</Button>
										)}
										{canDelete && (
											<Button
												size="icon"
												variant="ghost"
												aria-label={`Delete category ${category.name}`}
												disabled={deleting}
												onClick={() => remove(category)}
											>
												<TrashIcon />
											</Button>
										)}
									</div>
								</div>
							))}
						</CardContent>
					)}
					{more && (
						<CardContent>
							<Button
								size="sm"
								variant="outline"
								disabled={last.isFetching || failed.length > 0}
								onClick={() => setPageCount((count) => count + 1)}
							>
								Load more categories
							</Button>
						</CardContent>
					)}
				</>
			)}
		</Card>
	)
}

function ModifierList({ location, navigation }: ListProps) {
	const search = Route.useSearch()
	const navigate = useNavigate({ from: Route.fullPath })
	const canRead = usePermissionCheck({ permission: 'modifier.read' })
	const canCreate = usePermissionCheck({ permission: 'modifier.create' })
	const canEdit = usePermissionCheck({ permission: 'modifier.update' })
	const canDelete = usePermissionCheck({ permission: 'modifier.delete' })
	const query = useQuery({
		...modifierGroupResource.list.queryOptions({
			page: search.page,
			limit: search.pageSize,
			q: search.q,
			locationId: location.id,
		}),
		enabled: canRead,
		throwOnError: false,
	})
	const { run: remove, isPending: deleting } = useWorkflowAction<ModifierGroupDto>({
		availability: (group) => canDelete && getActiveLocationId() === group.locationId,
		confirmation: (group) => ({
			title: 'Delete modifier group?',
			description: `"${group.name}" and all its options will be permanently deleted.`,
			confirmLabel: 'Delete',
			variant: 'destructive',
		}),
		execute: (group) => modifierGroupResource.remove.fetch({ id: group.id }),
		successMessage: 'Modifier group deleted.',
	})
	const columns = useMemo(
		() =>
			[
				modifierColumns.text('name', { header: 'Name', size: 230, enableSorting: false }),
				modifierColumns.text('selectionType', {
					header: 'Selection type',
					size: 140,
					enableSorting: false,
				}),
				modifierColumns.booleanStatus('isRequired', {
					header: 'Required',
					size: 100,
					enableSorting: false,
					labels: {
						true: { label: 'Required', variant: 'info' },
						false: { label: 'Optional', variant: 'outline' },
					},
				}),
				modifierColumns.quantity('minSelect', { header: 'Min', size: 75, enableSorting: false }),
				modifierColumns.quantity('maxSelect', { header: 'Max', size: 75, enableSorting: false }),
				modifierColumns.actions({
					// oxlint-disable-next-line react/no-unstable-nested-components -- action factory
					getItems: (group) => [
						canRead && {
							label: canEdit ? 'Edit' : 'View',
							icon: <EditIcon />,
							onClick: () =>
								navigate({
									to: '/master/menu/modifiers/$groupId',
									params: { groupId: String(group.id) },
								}),
						},
						canDelete && {
							label: 'Delete',
							icon: <TrashIcon />,
							disabled: deleting,
							variant: 'destructive',
							onClick: () => remove(group),
						},
					],
				}),
			] as ColumnDef<DataGridFeatures, ModifierGroupDto>[],
		[canRead, canEdit, canDelete, deleting, remove, navigate],
	)
	const list = useResourceList({
		query,
		columns,
		search,
		onSearchChange: (next) => navigate({ search: next }),
	})
	const content = canRead ? (
		<EntityListPage
			title="Modifier groups"
			description={`Manage add-on choices at ${location.name}. Leave Max empty for no limit.`}
			list={list}
			createAction={
				canCreate ? (
					<Button onClick={() => navigate({ to: '/master/menu/modifiers/new' })}>
						<LayersIcon />
						Add modifier group
					</Button>
				) : undefined
			}
			emptyState={{
				title: 'No modifier groups yet',
				description: 'Add choices such as size or sugar level.',
			}}
			emptyMessage="No modifier groups match your filters."
			toolbar={
				<div className="space-y-3">
					{navigation}
					<TableToolbar
						searchValue={list.globalFilter}
						onSearchChange={(q) => list.setFilters({ q: q.trim() || undefined })}
						searchPlaceholder="Search modifier groups..."
					/>
				</div>
			}
		/>
	) : (
		<div className="space-y-4">
			{navigation}
			<p role="status">You do not have permission to view modifier groups.</p>
		</div>
	)

	return (
		<div role="tabpanel" id={pageTabPanelId('modifiers')} aria-labelledby="tab-modifiers">
			{content}
		</div>
	)
}
