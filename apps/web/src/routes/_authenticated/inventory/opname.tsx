import { useMemo } from 'react'

import { useQuery } from '@tanstack/react-query'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import type { ColumnDef } from '@tanstack/react-table'

import { PlusIcon } from 'lucide-react'
import { z } from 'zod'

import { useEditorLocationScope } from '@/lib/form/use-editor-location-scope'

import { createEntityColumns, useResourceList } from '@/components/data-table'
import { listSearchSchema } from '@/components/data-table/list-search.ts'
import { RecordSheet, StatusFlow } from '@/components/ikki'
import type { DataGridFeatures } from '@/components/reui/data-grid/data-grid'
import { AuditTrail } from '@/components/shared/audit-trail'
import { DetailBoundary } from '@/components/shared/detail-boundary'
import { EntityListPage } from '@/components/shared/entity-list-page'
import { InlineAlert } from '@/components/shared/inline-alert'
import { LocationRequiredPage } from '@/components/shared/location-required-page'
import { PageError } from '@/components/shared/page-error'
import { PageSection } from '@/components/shared/page-section'
import { usePermissionCheck } from '@/components/shared/permission-gate'
import { StatusBadge } from '@/components/shared/status-badge'
import { TableToolbar } from '@/components/shared/table-toolbar'

import { Button } from '@/components/ui/button'

import { auditResource } from '@/features/audit/api'
import type { AuthLocation } from '@/features/auth/dto'
import { opnameResource } from '@/features/inventory/api'
import { OpnameCountForm } from '@/features/inventory/components/opname-count-form'
import { OPNAME_STATUS_LABELS, OpnameStatusEnum } from '@/features/inventory/dto'
import type { OpnameDetailDto, OpnameDto } from '@/features/inventory/dto'
import { useOpnameActions } from '@/features/inventory/use-opname-actions'

import { useLocationContext } from '@/providers/location-provider'

const dateTimestamp = z.string().datetime({ offset: true }).optional().catch(undefined)
const opnameSearchSchema = listSearchSchema.omit({ q: true, sort: true }).extend({
	status: OpnameStatusEnum.optional().catch(undefined),
	dateFrom: dateTimestamp,
	dateTo: dateTimestamp,
	id: z.coerce.number().int().positive().optional().catch(undefined),
})
export const Route = createFileRoute('/_authenticated/inventory/opname')({
	staticData: { anyOf: ['opname.read', 'opname.create'] },
	validateSearch: opnameSearchSchema,
	component: OpnameRoute,
})
const col = createEntityColumns<OpnameDto>()
const labels = {
	draft: { label: OPNAME_STATUS_LABELS.draft, variant: 'outline' },
	completed: { label: OPNAME_STATUS_LABELS.completed, variant: 'success' },
} as const

const STATUS_STEPS = OpnameStatusEnum.options.map((value) => ({
	value,
	label: OPNAME_STATUS_LABELS[value],
}))

const STATUS_TABS = [{ value: 'all', label: 'All' }, ...STATUS_STEPS]

function OpnameRoute() {
	const canRead = usePermissionCheck({ permission: 'opname.read' })
	const { activeLocation } = useLocationContext()
	const { id } = Route.useSearch()
	if (!canRead)
		return (
			<PageError title="No access" message="You do not have permission to view stock counts." />
		)
	return (
		<>
			{activeLocation ? (
				<OpnameList key={activeLocation.id} location={activeLocation} />
			) : (
				<LocationRequiredPage
					title="Stock count"
					description="Count physical stock and compare it with system stock."
					message="Select an active location to start a stock count."
				/>
			)}
			{/* An open record stays mounted through header changes, including All Locations. */}
			{id !== undefined && <OpnameDetailSheet key={id} id={id} />}
		</>
	)
}

function OpnameList({ location }: { location: AuthLocation }) {
	const navigate = useNavigate({ from: Route.fullPath })
	const search = Route.useSearch()
	const canCreate = usePermissionCheck({ permission: 'opname.create' })
	const actions = useOpnameActions({
		onCreated: (id) => navigate({ search: (prev) => ({ ...prev, id }) }),
	})
	const query = useQuery({
		...opnameResource.list.queryOptions({
			page: search.page,
			limit: search.pageSize,
			status: search.status,
			locationId: location.id,
			dateFrom: search.dateFrom,
			dateTo: search.dateTo,
		}),
		throwOnError: false,
	})
	const columns = useMemo(
		() =>
			[
				col.code('opnameNo', { header: 'Stock count no.', size: 160, enableSorting: false }),
				col.status('status', labels, { header: 'Status', size: 140, enableSorting: false }),
				col.date('createdAt', { header: 'Date', size: 150, enableSorting: false }),
				col.date('completedAt', { header: 'Completed', size: 150, enableSorting: false }),
				col.actions({
					// oxlint-disable-next-line react/no-unstable-nested-components -- action factory
					getItems: (opname) => [
						{
							label: 'View details',
							onClick: () => navigate({ search: (prev) => ({ ...prev, id: opname.id }) }),
						},
					],
				}),
			] as ColumnDef<DataGridFeatures, OpnameDto>[],
		[navigate],
	)
	const list = useResourceList({
		query,
		columns,
		search,
		onSearchChange: (next) => navigate({ search: next }),
		hasFilters: (value) => !!(value.status || value.dateFrom || value.dateTo),
	})
	return (
		<EntityListPage
			title="Stock count"
			description={`Count physical stock at ${location.name}`}
			list={list}
			createAction={
				canCreate ? (
					<Button disabled={actions.creating} onClick={() => actions.create(location)}>
						<PlusIcon />
						Create stock count
					</Button>
				) : undefined
			}
			emptyState={{
				title: 'No stock counts yet',
				description: 'Create a stock count to start counting physical stock.',
			}}
			emptyMessage="No stock counts match."
			tabs={{
				label: 'Status',
				items: STATUS_TABS,
				value: search.status ?? 'all',
				onValueChange: (value) =>
					list.setFilters({ status: OpnameStatusEnum.safeParse(value).data }),
			}}
			toolbar={
				<TableToolbar
					dateRange={{
						key: 'createdAt',
						label: 'Date',
						value:
							search.dateFrom && search.dateTo
								? { from: new Date(search.dateFrom), to: new Date(search.dateTo) }
								: undefined,
						onChange: (range) =>
							list.setFilters({
								dateFrom: range?.from.toISOString(),
								dateTo: range?.to.toISOString(),
							}),
						placeholder: 'Filter by stock count date',
					}}
				/>
			}
		/>
	)
}

function OpnameDetailSheet({ id }: { id: number }) {
	const navigate = useNavigate({ from: Route.fullPath })
	const canReadAudit = usePermissionCheck({ permission: 'audit.read' })
	const query = useQuery({ ...opnameResource.detail.queryOptions({ id }), throwOnError: false })
	const opname = query.data?.data
	return (
		<RecordSheet
			open
			onOpenChange={(open) => {
				if (!open) void navigate({ search: (prev) => ({ ...prev, id: undefined }) })
			}}
			title={opname?.opnameNo ?? 'Stock count details'}
			status={
				opname && (
					<StatusBadge variant={labels[opname.status].variant}>
						{labels[opname.status].label}
					</StatusBadge>
				)
			}
			tabs={
				opname && [
					{
						id: 'details',
						label: 'Details',
						content: <OpnameSession key={opname.id} opname={opname} />,
					},
					...(canReadAudit
						? [{ id: 'activity', label: 'Activity', content: <OpnameActivity id={opname.id} /> }]
						: []),
				]
			}
		>
			<DetailBoundary query={query}>
				{(response) => (
					<StatusFlow
						steps={STATUS_STEPS}
						current={response.data.status}
						label="Stock count status"
					/>
				)}
			</DetailBoundary>
		</RecordSheet>
	)
}

function OpnameSession({ opname }: { opname: OpnameDetailDto }) {
	const scope = useEditorLocationScope(opname.locationId)
	const canUpdate = usePermissionCheck({ permission: 'opname.update' })
	const canComplete = usePermissionCheck({ permission: 'opname.complete' })
	const actions = useOpnameActions({})
	if (!scope.location) return null
	return (
		<OpnameCountForm
			opname={opname}
			scope={{ ...scope, location: scope.location }}
			canUpdate={canUpdate}
			canComplete={canComplete}
			completing={actions.completing}
			onComplete={(expectedCounts) => actions.complete({ ...opname, expectedCounts })}
		/>
	)
}

function OpnameActivity({ id }: { id: number }) {
	const query = useQuery({
		...auditResource.byEntity.queryOptions({ entity: 'stock_opname', entityId: id }),
		throwOnError: false,
	})
	const entries = query.data?.data
	return (
		<PageSection title="Activity" description="Changes made to these stock counts.">
			{query.isError && (
				<InlineAlert
					variant="warning"
					title={entries ? 'Could not reload activity' : 'Could not load activity'}
				>
					<p>
						{entries ? 'Showing the last loaded history.' : 'History is unavailable, not empty.'}
					</p>
					<Button
						size="sm"
						variant="outline"
						disabled={query.isFetching}
						onClick={() => void query.refetch()}
					>
						Reload
					</Button>
				</InlineAlert>
			)}
			{(entries || !query.isError) && (
				<AuditTrail
					entries={entries ?? []}
					isLoading={query.isLoading}
					emptyMessage="No changes recorded for this stock count yet."
				/>
			)}
		</PageSection>
	)
}
