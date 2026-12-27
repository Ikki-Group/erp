import { useCallback, useMemo } from 'react'

import { useMutation, useQuery } from '@tanstack/react-query'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import type { ColumnDef } from '@tanstack/react-table'

import { EditIcon, MapPinIcon, PlusIcon, TagIcon, TrashIcon } from 'lucide-react'
import { z } from 'zod'

import { FormDialogFooter } from '@/lib/form/index.ts'

import { createEntityColumns, useResourceList } from '@/components/data-table'
import { listSearchSchema } from '@/components/data-table/list-search.ts'
import type { DataGridFeatures } from '@/components/reui/data-grid/data-grid'
import { EntityListPage } from '@/components/shared/entity-list-page'
import { formDialog } from '@/components/shared/form-dialog'
import { InlineAlert } from '@/components/shared/inline-alert'
import { PermissionGate, usePermissionCheck } from '@/components/shared/permission-gate'
import { TableToolbar } from '@/components/shared/table-toolbar'
import { useWorkflowAction } from '@/components/shared/workflow-action'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { DialogFooter } from '@/components/ui/dialog'
import { toast } from '@/components/ui/toast'

import { categoryResource, materialResource } from '@/features/material/api.ts'
import {
	CategoryFormFields,
	useCategoryForm,
} from '@/features/material/components/category-form.tsx'
import { LocationAssignment } from '@/features/material/components/location-assignment.tsx'
import { MATERIAL_TYPE_OPTIONS } from '@/features/material/dto/index.ts'
import type { MaterialCategoryDto, MaterialDto } from '@/features/material/dto/index.ts'

const materialsSearchSchema = listSearchSchema.extend({
	categoryId: z.coerce.number().int().positive().optional(),
})

export const Route = createFileRoute('/_authenticated/master/materials/')({
	staticData: { anyOf: ['material.read'] },
	validateSearch: materialsSearchSchema,
	component: MaterialsPage,
})

// ─── Table Columns ───

const col = createEntityColumns<MaterialDto>()

const baseColumns = [
	col.code('code', { header: 'Code', size: 100 }),
	col.text('name', { header: 'Name', size: 200 }),
	col.text('type', {
		header: 'Type',
		size: 120,
		cell: ({ getValue }) => {
			const type = getValue()
			const label = MATERIAL_TYPE_OPTIONS.find((option) => option.value === type)?.label ?? type
			return <Badge variant="secondary">{label}</Badge>
		},
	}),
	col.booleanStatus('isActive', { header: 'Status', size: 80 }),
]

// ─── Category Quick-Add Dialog ───
// Categories stay a dialog: one field, no reason to leave the list page.
// Materials themselves are full-page forms — see `materials.new.tsx` and
// `materials.$materialId.tsx`.

function CategoryDialogBody({
	close,
	defaultValues,
}: {
	close: (result?: boolean) => void
	defaultValues?: MaterialCategoryDto
}) {
	const createMut = useMutation(categoryResource.create.mutationOptions())
	const updateMut = useMutation(categoryResource.update.mutationOptions())

	const form = useCategoryForm({
		defaultValues,
		onSubmit: async (values) => {
			if (defaultValues) {
				await updateMut.mutateAsync({ id: defaultValues.id, name: values.name })
			} else {
				await createMut.mutateAsync({ name: values.name })
			}
			close(true)
		},
	})

	return (
		<form.AppForm>
			<form
				onSubmit={(e) => {
					e.preventDefault()
					e.stopPropagation()
					void form.handleSubmit()
				}}
			>
				<CategoryFormFields form={form} />
				<FormDialogFooter
					onCancel={() => close(false)}
					submitLabel={defaultValues ? 'Save changes' : 'Create category'}
				/>
			</form>
		</form.AppForm>
	)
}

// ─── Page Component ───

function MaterialsPage() {
	const navigate = useNavigate({ from: Route.fullPath })
	const search = Route.useSearch()
	const canRead = usePermissionCheck({ permission: 'material.read' })
	const canReadLocations = usePermissionCheck({ permission: 'location.read' })
	const canAssignLocations = usePermissionCheck({ permission: 'material.create' })
	const canEdit = usePermissionCheck({ permission: 'material.update' })
	const canDelete = usePermissionCheck({ permission: 'material.delete' })

	const listQuery = useQuery({
		...materialResource.list.queryOptions({
			page: search.page,
			limit: search.pageSize,
			q: search.q,
			categoryId: search.categoryId,
		}),
		throwOnError: false,
	})
	const categoriesQuery = useQuery({
		...categoryResource.list.queryOptions({ page: 1, limit: 100 }),
		throwOnError: false,
	})

	const removeMut = useMutation(materialResource.remove.mutationOptions())
	const catRemoveMut = useMutation(categoryResource.remove.mutationOptions())

	const categories = categoriesQuery.data?.data ?? []

	// ─── Material Handlers ───
	// Create/edit navigate to the full-page form routes — no dialog, no ref
	// plumbing. See materials.new.tsx / materials.$materialId.tsx.

	const { run: handleDelete, isPending: deletingMaterial } = useWorkflowAction<MaterialDto>({
		availability: () => canDelete,
		confirmation: (material) => ({
			title: 'Delete material?',
			description: `Delete "${material.name}" (${material.code}) from the material list? Existing records stay saved.`,
			confirmLabel: 'Delete',
			variant: 'destructive',
		}),
		execute: (material) => removeMut.mutateAsync({ id: material.id }),
		successMessage: 'Material deleted.',
	})

	const handleLocations = useCallback(
		async (material: MaterialDto) => {
			await formDialog({
				title: 'Location assignments',
				description: `Locations stocking ${material.name}.`,
				className: 'sm:max-w-2xl max-h-[90dvh] flex flex-col',
				// oxlint-disable-next-line react/no-unstable-nested-components
				content: ({ close }) => (
					<>
						<div className="min-h-0 overflow-y-auto">
							<LocationAssignment
								materialId={material.id}
								permissions={{
									canRead: canRead && canReadLocations,
									canAssign: canAssignLocations,
									canUnassign: canDelete,
								}}
							/>
						</div>
						<DialogFooter>
							<Button size="sm" onClick={() => close(true)}>
								Done
							</Button>
						</DialogFooter>
					</>
				),
			})
		},
		[canRead, canReadLocations, canAssignLocations, canDelete],
	)

	// ─── Category Handlers ───

	const handleCreateCategory = useCallback(async () => {
		const saved = await formDialog({
			title: 'Create category',
			description: 'Create a new material category.',
			// oxlint-disable-next-line react/no-unstable-nested-components
			content: ({ close }) => <CategoryDialogBody close={close} />,
		})
		if (saved) toast.add({ title: 'Category created.', type: 'success' })
	}, [])

	const handleEditCategory = useCallback(async (category: MaterialCategoryDto) => {
		const saved = await formDialog({
			title: 'Edit category',
			description: `Update "${category.name}".`,
			// oxlint-disable-next-line react/no-unstable-nested-components
			content: ({ close }) => <CategoryDialogBody close={close} defaultValues={category} />,
		})
		if (saved) toast.add({ title: 'Category updated.', type: 'success' })
	}, [])

	const { run: handleDeleteCategory, isPending: deletingCategory } =
		useWorkflowAction<MaterialCategoryDto>({
			availability: () => canDelete,
			confirmation: (category) => ({
				title: 'Delete category?',
				description: `Delete "${category.name}" permanently? Materials in this category will have no category. This action cannot be undone.`,
				confirmLabel: 'Delete',
				variant: 'destructive',
			}),
			execute: (category) => catRemoveMut.mutateAsync({ id: category.id }),
			successMessage: 'Category deleted.',
		})

	// ─── Columns with actions ───

	const actionsColumn = useMemo(
		() =>
			col.actions({
				// oxlint-disable-next-line react/no-unstable-nested-components
				getItems: (material) => [
					canEdit && {
						label: 'Edit',
						icon: <EditIcon />,
						onClick: () =>
							navigate({
								to: '/master/materials/$materialId',
								params: { materialId: String(material.id) },
							}),
					},
					canRead && {
						label: 'Locations',
						icon: <MapPinIcon />,
						onClick: () => handleLocations(material),
					},
					canDelete && {
						label: 'Delete',
						icon: <TrashIcon />,
						onClick: () => handleDelete(material),
						variant: 'destructive' as const,
						disabled: deletingMaterial,
					},
				],
			}),
		[canRead, canEdit, canDelete, deletingMaterial, handleDelete, handleLocations, navigate],
	)

	const columns = useMemo(
		() => [...baseColumns, actionsColumn] as ColumnDef<DataGridFeatures, MaterialDto>[],
		[actionsColumn],
	)

	const list = useResourceList({
		query: listQuery,
		columns,
		search,
		onSearchChange: (next) => navigate({ search: next }),
		hasFilters: (value) => value.categoryId !== undefined,
	})

	return (
		<>
			<EntityListPage
				title="Materials"
				description="Manage materials, categories, and location assignments."
				list={list}
				actions={
					<PermissionGate permission="material.create">
						<Button size="sm" variant="outline" onClick={handleCreateCategory}>
							<TagIcon />
							Create category
						</Button>
					</PermissionGate>
				}
				createAction={
					<PermissionGate permission="material.create">
						<Button onClick={() => navigate({ to: '/master/materials/new' })}>
							<PlusIcon />
							Create material
						</Button>
					</PermissionGate>
				}
				emptyState={{
					title: 'No materials yet',
					description: 'Create your first material to get started.',
				}}
				emptyMessage="No materials match your filters."
				onRowClick={(row) =>
					navigate({
						to: '/master/materials/$materialId',
						params: { materialId: String(row.id) },
					})
				}
				toolbar={
					<TableToolbar
						searchValue={list.globalFilter}
						onSearchChange={(q) => list.setFilters({ q: q.trim() || undefined })}
						searchPlaceholder="Search materials..."
						filters={[
							{
								key: 'categoryId',
								label: 'Category',
								value: search.categoryId?.toString(),
								onChange: (value) =>
									list.setFilters({ categoryId: value ? Number(value) : undefined }),
								options: categories.map((cat) => ({
									label: cat.name,
									value: cat.id.toString(),
								})),
								allLabel: 'All categories',
							},
						]}
					/>
				}
			/>

			{categoriesQuery.isError && (
				<InlineAlert variant="error" className="mt-6">
					<div className="flex flex-wrap items-center justify-between gap-3">
						<p>
							Could not load categories.{' '}
							{categoriesQuery.data
								? 'Showing the last loaded categories.'
								: 'Try again to restore the category filter.'}
						</p>
						<Button size="sm" variant="outline" onClick={() => void categoriesQuery.refetch()}>
							Try again
						</Button>
					</div>
				</InlineAlert>
			)}
			{categories.length > 0 && (
				<Card size="sm" className="mt-6">
					<CardHeader>
						<CardTitle className="flex items-center gap-2">
							<h2 className="font-heading text-sm font-semibold tracking-tight">Categories</h2>
							<Badge variant="secondary" className="font-mono tabular-nums">
								{categories.length}
							</Badge>
						</CardTitle>
					</CardHeader>
					<CardContent className="divide-y border-t p-0">
						{categories.map((cat) => (
							<div key={cat.id} className="flex items-center justify-between px-3 py-2">
								<span className="text-sm font-medium">{cat.name}</span>
								{(canEdit || canDelete) && (
									<div className="flex gap-1">
										{canEdit && (
											<Button
												size="icon"
												variant="ghost"
												className="size-7"
												aria-label={`Edit category ${cat.name}`}
												onClick={() => handleEditCategory(cat)}
											>
												<EditIcon />
											</Button>
										)}
										{canDelete && (
											<Button
												size="icon"
												variant="ghost"
												className="size-7"
												aria-label={`Delete category ${cat.name}`}
												onClick={() => handleDeleteCategory(cat)}
												disabled={deletingCategory}
											>
												<TrashIcon />
											</Button>
										)}
									</div>
								)}
							</div>
						))}
					</CardContent>
				</Card>
			)}
		</>
	)
}
