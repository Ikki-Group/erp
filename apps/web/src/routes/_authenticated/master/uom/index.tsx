import { useCallback, useMemo } from 'react'

import { useMutation, useQuery } from '@tanstack/react-query'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import type { ColumnDef } from '@tanstack/react-table'

import { ArrowRightIcon, EditIcon, LoaderIcon, PlusIcon, TrashIcon } from 'lucide-react'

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

import { conversionResource, uomResource } from '@/features/uom/api.ts'
import { ConversionFormBody } from '@/features/uom/components/conversion-form.tsx'
import { UOM_CATEGORY_OPTIONS, UomCategoryEnum } from '@/features/uom/dto/index.ts'
import type { UomConversionListItemDto, UomDto } from '@/features/uom/dto/index.ts'

const uomSearchSchema = listSearchSchema.extend({
	category: UomCategoryEnum.optional(),
})

export const Route = createFileRoute('/_authenticated/master/uom/')({
	staticData: { anyOf: ['uom.read'] },
	validateSearch: uomSearchSchema,
	component: UomPage,
})

// ─── Table Columns ───

const col = createEntityColumns<UomDto>()

const baseColumns = [
	col.code('code', { header: 'Code', size: 100 }),
	col.text('name', { header: 'Name', size: 180 }),
	col.text('category', { header: 'Category', size: 120, cellProps: { className: 'capitalize' } }),
]

// ─── Page Component ───

function UomPage() {
	const navigate = useNavigate({ from: Route.fullPath })
	const search = Route.useSearch()
	const canEdit = usePermissionCheck({ permission: 'uom.update' })
	const canDelete = usePermissionCheck({ permission: 'uom.delete' })

	const listQuery = useQuery({
		...uomResource.list.queryOptions({
			page: search.page,
			limit: search.pageSize,
			q: search.q,
			category: search.category,
		}),
		throwOnError: false,
	})
	const conversionsQuery = useQuery({
		...conversionResource.list.queryOptions(undefined),
		throwOnError: false,
	})

	const removeMut = useMutation(uomResource.remove.mutationOptions())
	const convRemoveMut = useMutation(conversionResource.remove.mutationOptions())

	const conversions = conversionsQuery.data?.data ?? []

	// ─── Handlers ───

	const { run: handleDelete, isPending: deletingUnit } = useWorkflowAction<UomDto>({
		availability: () => canDelete,
		confirmation: (unit) => ({
			title: 'Delete UOM?',
			description: `"${unit.name}" (${unit.code}) will be permanently deleted. This can't be undone.`,
			confirmLabel: 'Delete',
			variant: 'destructive',
		}),
		execute: (unit) => removeMut.mutateAsync({ id: unit.id }),
		successMessage: 'UOM deleted.',
	})

	const handleAddConversion = useCallback(async () => {
		await formDialog({
			title: 'Add conversion',
			description: 'Set the conversion factor between two units of measure.',
			// oxlint-disable-next-line react/no-unstable-nested-components
			content: ({ close }) => (
				<ConversionFormBody onSaved={() => close(true)} onCancel={() => close(false)} />
			),
		})
	}, [])

	const { run: handleDeleteConversion, isPending: deletingConversion } =
		useWorkflowAction<UomConversionListItemDto>({
			availability: () => canDelete,
			confirmation: () => ({
				title: 'Delete conversion?',
				description: "This conversion will be permanently deleted. This can't be undone.",
				confirmLabel: 'Delete',
				variant: 'destructive',
			}),
			execute: (conversion) => convRemoveMut.mutateAsync({ id: conversion.id }),
			successMessage: 'Conversion deleted.',
		})

	// ─── Columns with actions ───

	const actionsColumn = useMemo(
		() =>
			col.actions({
				// oxlint-disable-next-line react/no-unstable-nested-components
				getItems: (unit) => [
					canEdit && {
						label: 'Edit',
						icon: <EditIcon />,
						onClick: () =>
							navigate({
								to: '/master/uom/$uomId',
								params: { uomId: String(unit.id) },
							}),
					},
					canDelete && {
						label: 'Delete',
						icon: <TrashIcon />,
						onClick: () => handleDelete(unit),
						variant: 'destructive' as const,
						disabled: deletingUnit,
					},
				],
			}),
		[canEdit, canDelete, deletingUnit, handleDelete, navigate],
	)

	const columns = useMemo(
		() => [...baseColumns, actionsColumn] as ColumnDef<DataGridFeatures, UomDto>[],
		[actionsColumn],
	)

	const list = useResourceList({
		query: listQuery,
		columns,
		search,
		onSearchChange: (next) => navigate({ search: next }),
		hasFilters: (value) => value.category !== undefined,
	})

	return (
		<>
			<EntityListPage
				title="UOM"
				description="Manage units of measure and conversion factors."
				list={list}
				actions={
					<PermissionGate permission="uom.create">
						<Button size="sm" variant="outline" onClick={handleAddConversion}>
							<ArrowRightIcon />
							Add conversion
						</Button>
					</PermissionGate>
				}
				createAction={
					<PermissionGate permission="uom.create">
						<Button onClick={() => navigate({ to: '/master/uom/new' })}>
							<PlusIcon />
							Add UOM
						</Button>
					</PermissionGate>
				}
				emptyState={{
					title: 'No UOMs yet',
					description: 'Create your first UOM to get started.',
				}}
				emptyMessage="No UOMs match your search."
				toolbar={
					<TableToolbar
						searchValue={list.globalFilter}
						onSearchChange={(value) => list.table.setGlobalFilter(value)}
						searchPlaceholder="Search UOMs..."
						filters={[
							{
								key: 'category',
								label: 'Category',
								value: search.category,
								onChange: (value) =>
									list.setFilters({ category: value as UomCategoryEnum | undefined }),
								options: UOM_CATEGORY_OPTIONS,
								allLabel: 'All categories',
							},
						]}
					/>
				}
			/>

			<Card size="sm" className="mt-6">
				<CardHeader>
					<CardTitle className="flex items-center gap-2">
						<h2 className="font-heading text-sm font-semibold tracking-tight">Conversions</h2>
						{conversions.length > 0 && (
							<Badge variant="secondary" className="font-mono tabular-nums">
								{conversions.length}
							</Badge>
						)}
					</CardTitle>
				</CardHeader>
				{conversionsQuery.isError && (
					<CardContent>
						<InlineAlert variant="error">
							<div className="flex flex-wrap items-center justify-between gap-3">
								<p>
									Could not load conversions.{' '}
									{conversionsQuery.data ? 'Showing the last loaded conversions.' : ''}
								</p>
								<Button size="sm" variant="outline" onClick={() => void conversionsQuery.refetch()}>
									Try again
								</Button>
							</div>
						</InlineAlert>
					</CardContent>
				)}
				{conversionsQuery.isLoading ? (
					<CardContent className="flex items-center gap-2 text-sm text-muted-foreground">
						<LoaderIcon className="size-4 animate-spin" />
						Loading conversions...
					</CardContent>
				) : conversionsQuery.isError && !conversionsQuery.data ? null : conversions.length === 0 ? (
					<CardContent>
						<p className="text-sm text-muted-foreground">
							No conversions yet. Add at least two units of measure, then create a conversion.
						</p>
					</CardContent>
				) : (
					<CardContent className="divide-y border-t p-0">
						{conversions.map((conv) => (
							<div key={conv.id} className="flex items-start justify-between gap-3 px-3 py-2">
								<div className="flex min-w-0 flex-1 flex-wrap items-center gap-2 text-sm">
									<Badge variant="secondary" className="max-w-full whitespace-normal break-words">
										{conv.fromUomName} ({conv.fromUomCode})
									</Badge>
									<ArrowRightIcon
										className="size-3.5 shrink-0 text-muted-foreground"
										aria-hidden="true"
									/>
									<Badge variant="secondary" className="max-w-full whitespace-normal break-words">
										{conv.toUomName} ({conv.toUomCode})
									</Badge>
									<span className="min-w-0 break-all text-right font-mono tabular-nums text-muted-foreground sm:ml-auto">
										× {conv.factor}
									</span>
								</div>
								<PermissionGate permission="uom.delete">
									<Button
										size="icon"
										variant="ghost"
										className="shrink-0"
										aria-label="Delete conversion"
										disabled={deletingConversion}
										onClick={() => handleDeleteConversion(conv)}
									>
										<TrashIcon />
									</Button>
								</PermissionGate>
							</div>
						))}
					</CardContent>
				)}
			</Card>
		</>
	)
}
