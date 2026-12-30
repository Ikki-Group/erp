import { useQuery } from '@tanstack/react-query'
import { createFileRoute, useNavigate } from '@tanstack/react-router'

import { ArrowLeftIcon, MapPinIcon, PencilIcon, PlusIcon, TrashIcon } from 'lucide-react'

import { useResourceList } from '@/components/data-table'
import { ResourceGrid, SettingsGroup, SettingsRow } from '@/components/ikki'
import {
	AuditInfo,
	DetailBoundary,
	DetailPage,
	DetailSection,
	StatusBadge,
} from '@/components/shared'
import { InlineAlert } from '@/components/shared/inline-alert'
import { PageError } from '@/components/shared/page-error'
import { usePermissionCheck } from '@/components/shared/permission-gate'
import { TableToolbar } from '@/components/shared/table-toolbar'

import { Button } from '@/components/ui/button'

import { userResource } from '@/features/iam/api'
import { assignUserToLocation } from '@/features/iam/components/assign-user-dialog'
import {
	LOCATION_STAFF_STATUS_OPTIONS,
	locationStaffColumns,
	parseLocationStaffStatus,
} from '@/features/iam/components/location-staff-columns'
import { locationStaffSearchSchema } from '@/features/iam/location-staff-search.ts'
import { locationResource } from '@/features/location/api'
import { LOCATION_TYPE_OPTIONS } from '@/features/location/dto'
import type { LocationDto } from '@/features/location/dto'
import { useLocationDelete } from '@/features/location/use-location-delete'
import { DevicesSection } from '@/features/pos/components/devices-section.tsx'

export const Route = createFileRoute('/_authenticated/settings/locations/$locationId/')({
	staticData: { anyOf: ['location.read'] },
	validateSearch: locationStaffSearchSchema,
	component: LocationDetailRoute,
})

function LocationDetailRoute() {
	const { locationId } = Route.useParams()
	const navigate = useNavigate({ from: Route.fullPath })
	const canRead = usePermissionCheck({ permission: 'location.read' })

	const detailQuery = useQuery({
		...locationResource.detail.queryOptions({ id: Number(locationId) }),
		enabled: canRead,
		refetchOnWindowFocus: false,
		throwOnError: false,
	})

	if (!canRead) {
		return (
			<PageError title="Access denied" message="You need permission to view location details." />
		)
	}

	return (
		<DetailBoundary
			query={detailQuery}
			error={renderLocationError}
			notFound={
				<div className="flex h-96 flex-col items-center justify-center gap-4">
					<MapPinIcon className="size-12 text-muted-foreground" />
					<p className="text-muted-foreground">Location not found</p>
					<Button
						variant="outline"
						size="sm"
						onClick={() => navigate({ to: '/settings/locations' })}
					>
						<ArrowLeftIcon />
						Back to locations
					</Button>
				</div>
			}
		>
			{(response) => <LocationDetail key={response.data.id} location={response.data} />}
		</DetailBoundary>
	)
}

function renderLocationError(_error: Error, retry: () => void) {
	return <PageError title="Could not load location" onRetry={retry} />
}

function LocationDetail({ location }: { location: LocationDto }) {
	const navigate = useNavigate({ from: Route.fullPath })
	const canEdit = usePermissionCheck({ permission: 'location.update' })
	const deletion = useLocationDelete({ onDeleted: () => navigate({ to: '/settings/locations' }) })

	return (
		<DetailPage
			title={location.name}
			description={`Code: ${location.code}`}
			status={
				<StatusBadge variant={location.isActive ? 'success' : 'default'}>
					{location.isActive ? 'Active' : 'Inactive'}
				</StatusBadge>
			}
			actions={
				<div className="flex flex-wrap gap-2">
					{deletion.canDelete && (
						<Button
							variant="destructive"
							size="sm"
							disabled={deletion.isPending}
							onClick={() => void deletion.run(location)}
						>
							<TrashIcon />
							Deactivate
						</Button>
					)}
					{canEdit && (
						<Button
							size="sm"
							onClick={() =>
								navigate({
									to: '/settings/locations/$locationId/edit',
									params: { locationId: String(location.id) },
								})
							}
						>
							<PencilIcon />
							Edit
						</Button>
					)}
				</div>
			}
		>
			<DetailSection title="Location details">
				<SettingsGroup>
					<SettingsRow label="Type">
						{LOCATION_TYPE_OPTIONS.find((option) => option.value === location.type)?.label ??
							location.type}
					</SettingsRow>
					<SettingsRow label="Address">{location.address || '-'}</SettingsRow>
					<SettingsRow label="Phone">{location.phone || '-'}</SettingsRow>
				</SettingsGroup>
				<AuditInfo
					createdAt={location.createdAt}
					createdBy={location.createdBy}
					updatedAt={location.updatedAt}
					updatedBy={location.updatedBy}
				/>
			</DetailSection>

			<AssignedUsersSection locationId={location.id} locationName={location.name} />

			{location.type === 'store' && <DevicesSection location={location} />}
		</DetailPage>
	)
}

/** Reads staff for this route's location explicitly; the header location is irrelevant here. */
function AssignedUsersSection({
	locationId,
	locationName,
}: {
	locationId: number
	locationName: string
}) {
	const canReadUsers = usePermissionCheck({ permission: 'iam.read' })
	const canAssign = usePermissionCheck({ permission: 'iam.create' })

	return (
		<DetailSection
			title="Assigned users"
			layout="stacked"
			actions={
				canAssign ? (
					<Button
						size="sm"
						variant="outline"
						onClick={() => void assignUserToLocation({ id: locationId, name: locationName })}
					>
						<PlusIcon />
						Add user
					</Button>
				) : undefined
			}
		>
			{canReadUsers ? (
				<AssignedUsersTable key={locationId} locationId={locationId} />
			) : (
				<InlineAlert variant="info" title="Assigned users unavailable">
					<p>You need permission to view users and roles to see who is assigned here.</p>
				</InlineAlert>
			)}
		</DetailSection>
	)
}

function AssignedUsersTable({ locationId }: { locationId: number }) {
	const search = Route.useSearch()
	const navigate = useNavigate({ from: Route.fullPath })

	const usersQuery = useQuery({
		...userResource.byLocation.queryOptions({
			page: search.page,
			limit: search.pageSize,
			q: search.q,
			isActive: search.isActive,
			locationId,
		}),
		throwOnError: false,
	})

	const list = useResourceList({
		query: usersQuery,
		columns: locationStaffColumns,
		search,
		onSearchChange: (next) => navigate({ search: next }),
		hasFilters: (value) => value.isActive !== undefined,
	})

	const toolbar = (
		<TableToolbar
			searchValue={list.globalFilter}
			onSearchChange={(q) => list.setFilters({ q: q.trim() || undefined })}
			searchPlaceholder="Search assigned users..."
			filters={[
				{
					key: 'isActive',
					label: 'Status',
					value: search.isActive === undefined ? undefined : String(search.isActive),
					onChange: (value) => list.setFilters({ isActive: parseLocationStaffStatus(value) }),
					options: LOCATION_STAFF_STATUS_OPTIONS,
					allLabel: 'All statuses',
				},
			]}
		/>
	)

	if (list.state === 'initial-error') {
		return (
			<div className="space-y-4">
				{toolbar}
				<PageError title="Could not load assigned users" onRetry={list.retry} />
			</div>
		)
	}

	return (
		<div className="min-w-0 space-y-4" aria-busy={list.isRefreshing}>
			{list.state === 'refresh-error' && (
				<InlineAlert variant="warning" title="Could not reload assigned users">
					<p>Showing the last results that loaded.</p>
					<Button
						type="button"
						variant="outline"
						size="sm"
						disabled={list.isRefreshing}
						onClick={list.retry}
					>
						Reload
					</Button>
				</InlineAlert>
			)}
			<ResourceGrid
				table={list.table}
				recordCount={list.recordCount}
				isLoading={list.state === 'initial-loading'}
				emptyMessage={
					list.state === 'record-empty'
						? 'No users are assigned to this location yet.'
						: 'No assigned users match your search.'
				}
				toolbar={toolbar}
			/>
		</div>
	)
}
