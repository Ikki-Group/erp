import { useMemo } from 'react'

import { useQuery } from '@tanstack/react-query'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import type { ColumnDef } from '@tanstack/react-table'

import { EditIcon, PlusIcon, RotateCcwIcon, TrashIcon } from 'lucide-react'
import { z } from 'zod'

import { useResourceList } from '@/components/data-table'
import { listSearchSchema } from '@/components/data-table/list-search.ts'
import type { DataGridFeatures } from '@/components/reui/data-grid/data-grid'
import { createActionColumn } from '@/components/shared/action-column'
import { EntityListPage } from '@/components/shared/entity-list-page'
import { usePermissionCheck } from '@/components/shared/permission-gate'
import { TableToolbar } from '@/components/shared/table-toolbar'

import { Button } from '@/components/ui/button'

import { locationResource } from '@/features/location/api'
import { locationColumns } from '@/features/location/components/location-table'
import {
	LOCATION_STATUS_OPTIONS,
	LOCATION_TYPE_OPTIONS,
	LocationTypeEnum,
	parseLocationStatus,
} from '@/features/location/dto'
import type { LocationDto } from '@/features/location/dto'
import { useLocationDelete } from '@/features/location/use-location-delete'
import { useLocationReactivate } from '@/features/location/use-location-reactivate'

const searchSchema = listSearchSchema.extend({
	type: LocationTypeEnum.optional(),
	isActive: z.coerce.number().int().min(0).max(1).optional(),
})

export const Route = createFileRoute('/_authenticated/settings/locations/')({
	staticData: { anyOf: ['location.read'] },
	validateSearch: searchSchema,
	component: LocationsPage,
})

function LocationsPage() {
	const search = Route.useSearch()
	const navigate = useNavigate({ from: Route.fullPath })
	const canCreate = usePermissionCheck({ permission: 'location.create' })
	const canEdit = usePermissionCheck({ permission: 'location.update' })
	const { run: handleDelete, isPending: deleting, canDelete } = useLocationDelete()
	const {
		run: handleReactivate,
		isPending: reactivating,
		canUpdate: canReactivate,
	} = useLocationReactivate()

	const listQuery = useQuery({
		...locationResource.list.queryOptions({
			page: search.page,
			limit: search.pageSize,
			q: search.q,
			type: search.type,
			isActive: search.isActive,
		}),
		throwOnError: false,
	})

	const actionsColumn = useMemo(
		() =>
			createActionColumn<LocationDto>({
				// oxlint-disable-next-line react/no-unstable-nested-components
				getItems: (location) => [
					canEdit && {
						label: 'Edit',
						icon: <EditIcon />,
						onClick: () =>
							navigate({
								to: '/settings/locations/$locationId/edit',
								params: { locationId: String(location.id) },
							}),
					},
					canReactivate &&
						!location.isActive && {
							label: 'Reactivate',
							icon: <RotateCcwIcon />,
							onClick: () => handleReactivate(location),
							disabled: reactivating,
						},
					canDelete &&
						location.isActive && {
							label: 'Deactivate',
							icon: <TrashIcon />,
							onClick: () => handleDelete(location),
							variant: 'destructive' as const,
							disabled: deleting,
						},
				],
			}),
		[
			canEdit,
			canDelete,
			canReactivate,
			deleting,
			reactivating,
			handleDelete,
			handleReactivate,
			navigate,
		],
	)

	const columns = useMemo(
		() => [...locationColumns, actionsColumn] as ColumnDef<DataGridFeatures, LocationDto>[],
		[actionsColumn],
	)
	const list = useResourceList({
		query: listQuery,
		columns,
		search,
		onSearchChange: (next) => navigate({ search: next }),
		hasFilters: (value) => value.type !== undefined || value.isActive !== undefined,
	})

	return (
		<EntityListPage
			title="Locations"
			description="Manage stores and warehouses."
			list={list}
			createAction={
				canCreate && (
					<Button onClick={() => navigate({ to: '/settings/locations/new' })}>
						<PlusIcon />
						Create location
					</Button>
				)
			}
			emptyState={{
				title: 'No locations yet',
				description: 'Add a store or warehouse for your team to use.',
			}}
			emptyMessage="No locations match your filters."
			onRowClick={(location) =>
				navigate({
					to: '/settings/locations/$locationId',
					params: { locationId: String(location.id) },
				})
			}
			toolbar={
				<TableToolbar
					searchValue={list.globalFilter}
					onSearchChange={(q) => list.setFilters({ q: q.trim() || undefined })}
					searchPlaceholder="Search locations..."
					filters={[
						{
							key: 'type',
							label: 'Type',
							value: search.type,
							onChange: (value) =>
								list.setFilters({ type: value ? LocationTypeEnum.parse(value) : undefined }),
							options: LOCATION_TYPE_OPTIONS,
							allLabel: 'All types',
						},
						{
							key: 'isActive',
							label: 'Status',
							value: search.isActive === undefined ? undefined : String(search.isActive),
							onChange: (value) => list.setFilters({ isActive: parseLocationStatus(value) }),
							options: LOCATION_STATUS_OPTIONS,
							allLabel: 'All statuses',
						},
					]}
				/>
			}
		/>
	)
}
