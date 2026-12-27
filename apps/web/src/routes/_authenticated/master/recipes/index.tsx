import { useMemo } from 'react'

import { useQuery } from '@tanstack/react-query'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { createColumnHelper } from '@tanstack/react-table'
import type { ColumnDef } from '@tanstack/react-table'

import { EditIcon, PlusIcon, TrashIcon } from 'lucide-react'

import { createEntityColumns, rightAlignedHeader, useResourceList } from '@/components/data-table'
import { listSearchSchema } from '@/components/data-table/list-search.ts'
import type { DataGridFeatures } from '@/components/reui/data-grid/data-grid'
import { EntityListPage } from '@/components/shared/entity-list-page'
import { LocationRequiredPage } from '@/components/shared/location-required-page'
import { PermissionGate, usePermissionCheck } from '@/components/shared/permission-gate'
import { useWorkflowAction } from '@/components/shared/workflow-action'

import { Button } from '@/components/ui/button'

import type { AuthLocation } from '@/features/auth/dto/index.ts'
import { recipeResource } from '@/features/recipe/api.ts'
import { RecipeHppCell } from '@/features/recipe/components/recipe-cells.tsx'
import type { RecipeListItemDto } from '@/features/recipe/dto/index.ts'

import { useLocationContext } from '@/providers/location-provider.tsx'

// The recipe list endpoint filters only by page/limit/menuItemId, so the URL carries pagination
// alone — no text search or sorting the server would ignore.
const recipesSearchSchema = listSearchSchema.omit({ q: true, sort: true })

export const Route = createFileRoute('/_authenticated/master/recipes/')({
	staticData: { anyOf: ['recipe.read'] },
	validateSearch: recipesSearchSchema,
	component: RecipesRoute,
})

function RecipesRoute() {
	const { activeLocation } = useLocationContext()
	if (!activeLocation) {
		return (
			<LocationRequiredPage
				title="Recipes (BOM)"
				description="Manage recipes and HPP for menu items."
				message="Select a location first to manage recipes."
			/>
		)
	}
	return <RecipesPage location={activeLocation} />
}

// ─── Table Columns ───

const col = createEntityColumns<RecipeListItemDto>()
const display = createColumnHelper<DataGridFeatures, RecipeListItemDto>()

function RecipesPage({ location }: { location: AuthLocation }) {
	const navigate = useNavigate({ from: Route.fullPath })
	const search = Route.useSearch()
	const canEdit = usePermissionCheck({ permission: 'recipe.update' })
	const canDelete = usePermissionCheck({ permission: 'recipe.delete' })

	const query = useQuery({
		...recipeResource.list.queryOptions({ page: search.page, limit: search.pageSize }),
		throwOnError: false,
	})

	const { run: handleDelete, isPending: deleting } = useWorkflowAction<RecipeListItemDto>({
		availability: () => canDelete,
		confirmation: (recipe) => ({
			title: 'Delete recipe?',
			description: `"${recipe.name}" will be permanently deleted.`,
			confirmLabel: 'Delete',
			variant: 'destructive',
		}),
		execute: (recipe) => recipeResource.remove.fetch({ id: recipe.id }),
		successMessage: 'Recipe deleted.',
	})

	const columns = useMemo(
		() =>
			[
				col.text('name', { header: 'Recipe name', size: 200, enableSorting: false }),
				display.display({
					id: 'menuItem',
					header: 'Menu item',
					size: 180,
					enableSorting: false,
					// oxlint-disable-next-line react/no-unstable-nested-components
					cell: ({ row }) => (
						<span className="text-sm">
							{row.original.menuItemName} ({row.original.menuItemSku})
						</span>
					),
				}),
				col.text('yieldQty', {
					header: rightAlignedHeader('Yield'),
					size: 80,
					enableSorting: false,
					cellProps: { className: 'block text-right font-mono tabular-nums' },
				}),
				col.booleanStatus('isActive', { header: 'Status', size: 100, enableSorting: false }),
				display.display({
					id: 'hpp',
					header: rightAlignedHeader('HPP'),
					size: 200,
					enableSorting: false,
					// oxlint-disable-next-line react/no-unstable-nested-components
					cell: ({ row }) => <RecipeHppCell recipe={row.original} locationId={location.id} />,
				}),
				col.actions({
					// oxlint-disable-next-line react/no-unstable-nested-components -- action-item factory, not a rendered component
					getItems: (recipe) => [
						canEdit && {
							label: 'Edit',
							icon: <EditIcon />,
							onClick: () =>
								navigate({
									to: '/master/recipes/$recipeId',
									params: { recipeId: String(recipe.id) },
								}),
						},
						canDelete && {
							label: 'Delete',
							icon: <TrashIcon />,
							onClick: () => handleDelete(recipe),
							variant: 'destructive' as const,
							disabled: deleting,
						},
					],
				}),
			] as ColumnDef<DataGridFeatures, RecipeListItemDto>[],
		[canEdit, canDelete, deleting, handleDelete, location.id, navigate],
	)

	const list = useResourceList({
		query,
		columns,
		search,
		onSearchChange: (next) => navigate({ search: next }),
	})

	return (
		<EntityListPage
			title="Recipes (BOM)"
			description={`Recipes apply to all locations. HPP and material choices follow the active location: ${location.name}.`}
			list={list}
			createAction={
				<PermissionGate permission="recipe.create">
					<Button onClick={() => navigate({ to: '/master/recipes/new' })}>
						<PlusIcon />
						Add recipe
					</Button>
				</PermissionGate>
			}
			emptyState={{
				title: 'No recipes yet',
				description: 'Add your first recipe for a menu item.',
			}}
			emptyMessage="No recipes found."
		/>
	)
}
