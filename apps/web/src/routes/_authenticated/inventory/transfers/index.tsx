import { useMemo } from 'react'

import { useQuery } from '@tanstack/react-query'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import type { ColumnDef } from '@tanstack/react-table'

import { EyeIcon, PlusIcon, SendIcon, TruckIcon } from 'lucide-react'
import { z } from 'zod'

import { createEntityColumns, listSearchSchema, useResourceList } from '@/components/data-table'
import { RecordSheet, StatusFlow, tabFilterValue } from '@/components/ikki'
import type { DataGridFeatures } from '@/components/reui/data-grid/data-grid'
import { AuditTrail } from '@/components/shared/audit-trail'
import { DetailBoundary } from '@/components/shared/detail-boundary'
import { DetailList } from '@/components/shared/detail-list'
import { EntityListPage } from '@/components/shared/entity-list-page'
import { InlineAlert } from '@/components/shared/inline-alert'
import { LocationRequiredPage } from '@/components/shared/location-required-page'
import { PageError } from '@/components/shared/page-error'
import { PageSection } from '@/components/shared/page-section'
import { usePermissionCheck } from '@/components/shared/permission-gate'
import type { StatusBadgeVariant } from '@/components/shared/status-badge'
import { StatusBadge } from '@/components/shared/status-badge'
import { TableToolbar } from '@/components/shared/table-toolbar'

import { Button } from '@/components/ui/button'

import { auditResource } from '@/features/audit/api.ts'
import type { AuthLocation } from '@/features/auth/dto/index.ts'
import { transferResource } from '@/features/inventory/api.ts'
import {
	InventoryLineLocation,
	InventoryLineMaterial,
	InventoryLineUom,
} from '@/features/inventory/components/inventory-line-labels.tsx'
import { TRANSFER_STATUS_LABELS, TransferStatusEnum } from '@/features/inventory/dto/index.ts'
import type { TransferDetailDto, TransferDto } from '@/features/inventory/dto/index.ts'
import { useTransferActions } from '@/features/inventory/use-transfer-actions.ts'

import { useLocationContext } from '@/providers/location-provider.tsx'

// The list endpoint filters by status and createdAt range only (no q/sort); the selected transfer
// lives in the URL so Back, refresh, and shared links restore it with the list filters intact.
const isoDateTime = z.string().datetime({ offset: true }).optional().catch(undefined)

const transfersSearchSchema = listSearchSchema.omit({ q: true, sort: true }).extend({
	status: TransferStatusEnum.optional().catch(undefined),
	dateFrom: isoDateTime,
	dateTo: isoDateTime,
	id: z.coerce.number().int().positive().optional().catch(undefined),
})

type TransfersSearch = z.infer<typeof transfersSearchSchema>

export const Route = createFileRoute('/_authenticated/inventory/transfers/')({
	validateSearch: transfersSearchSchema,
	component: TransfersRoute,
})

const STATUS_VARIANTS: Record<TransferStatusEnum, StatusBadgeVariant> = {
	requested: 'info',
	in_transit: 'warning',
	received: 'success',
	cancelled: 'destructive',
}

const STATUS_COLUMN_LABELS = Object.fromEntries(
	TransferStatusEnum.options.map((status) => [
		status,
		{ label: TRANSFER_STATUS_LABELS[status], variant: STATUS_VARIANTS[status] },
	]),
) as Record<TransferStatusEnum, { label: string; variant: StatusBadgeVariant }>

const STATUS_TABS = [
	{ value: 'all', label: 'All' },
	...TransferStatusEnum.options.map((value) => ({ value, label: TRANSFER_STATUS_LABELS[value] })),
]

// A cancelled transfer leaves this flow, so its sheet shows only the status badge.
const STATUS_STEPS = (['requested', 'in_transit', 'received'] as const).map((value) => ({
	value,
	label: TRANSFER_STATUS_LABELS[value],
}))

const col = createEntityColumns<TransferDto>()

const fromColumn: ColumnDef<DataGridFeatures, TransferDto> = {
	accessorKey: 'fromLocationId',
	header: 'From',
	size: 140,
	enableSorting: false,
	cell: ({ row }) => <InventoryLineLocation id={row.original.fromLocationId} />,
}

const toColumn: ColumnDef<DataGridFeatures, TransferDto> = {
	accessorKey: 'toLocationId',
	header: 'To',
	size: 140,
	enableSorting: false,
	cell: ({ row }) => <InventoryLineLocation id={row.original.toLocationId} />,
}

function TransfersRoute() {
	const { activeLocation } = useLocationContext()
	const canRead = usePermissionCheck({ permission: 'transfer.read' })
	const search = Route.useSearch()

	if (!canRead) {
		return (
			<PageError title="No access" message="You do not have permission to view stock transfers." />
		)
	}
	if (!activeLocation) {
		return (
			<LocationRequiredPage
				title="Stock transfers"
				description="Move materials between locations."
				message="Select an active location to view transfers."
			/>
		)
	}
	// Keyed by location so a header switch never leaves a stale list, dialog owner, or selection.
	return <TransfersScope key={activeLocation.id} location={activeLocation} id={search.id} />
}

function TransfersScope({ location, id }: { location: AuthLocation; id: number | undefined }) {
	return (
		<>
			<TransfersPage location={location} />
			{id !== undefined && <TransferDetailSheet key={id} location={location} id={id} />}
		</>
	)
}

function toDateRange(search: TransfersSearch) {
	if (!search.dateFrom || !search.dateTo) return undefined
	return { from: new Date(search.dateFrom), to: new Date(search.dateTo) }
}

function TransfersPage({ location }: { location: AuthLocation }) {
	const navigate = useNavigate({ from: Route.fullPath })
	const search = Route.useSearch()
	const canCreate = usePermissionCheck({ permission: 'transfer.create' })
	const actions = useTransferActions()

	const listQuery = useQuery({
		...transferResource.list.queryOptions({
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
				col.code('transferNo', { header: 'Stock transfer no.', size: 140, enableSorting: false }),
				col.status('status', STATUS_COLUMN_LABELS, {
					header: 'Status',
					size: 130,
					enableSorting: false,
				}),
				fromColumn,
				toColumn,
				col.text('notes', { header: 'Notes', size: 200, enableSorting: false }),
				col.date('createdAt', { header: 'Date', size: 140, enableSorting: false }),
				col.actions({
					// oxlint-disable-next-line react/no-unstable-nested-components
					getItems: (transfer) => [
						{
							label: 'View details',
							icon: <EyeIcon />,
							onClick: () => navigate({ search: { ...search, id: transfer.id } }),
						},
						actions.canShipTransfer(transfer) && {
							label: 'Ship transfer',
							icon: <SendIcon />,
							onClick: () => actions.ship(transfer),
							disabled: actions.isPending,
						},
						actions.canReceiveTransfer(transfer) && {
							label: 'Receive transfer',
							icon: <TruckIcon />,
							onClick: () => actions.receive(transfer),
							disabled: actions.isPending,
						},
					],
				}),
			] as ColumnDef<DataGridFeatures, TransferDto>[],
		[actions, navigate, search],
	)

	const list = useResourceList({
		query: listQuery,
		columns,
		search,
		onSearchChange: (next) => navigate({ search: next }),
		hasFilters: (value) => Boolean(value.status || value.dateFrom || value.dateTo),
	})

	const createAction = canCreate ? (
		<Button onClick={() => navigate({ to: '/inventory/transfers/new' })}>
			<PlusIcon />
			Create transfer
		</Button>
	) : undefined

	return (
		<EntityListPage
			title="Stock transfers"
			description={`Stock transfers to and from ${location.name}`}
			createAction={createAction}
			list={list}
			emptyState={{
				title: 'No transfers yet',
				description: 'Create your first transfer to move materials between locations.',
			}}
			emptyMessage="No transfers found."
			tabs={{
				label: 'Status',
				items: STATUS_TABS,
				value: search.status ?? 'all',
				onValueChange: (value) =>
					list.setFilters({
						status: tabFilterValue<TransferStatusEnum>(value),
					}),
			}}
			toolbar={
				<TableToolbar
					dateRange={{
						key: 'createdAt',
						label: 'Date',
						value: toDateRange(search),
						onChange: (range) =>
							list.setFilters({
								dateFrom: range?.from.toISOString(),
								dateTo: range?.to.toISOString(),
							}),
						placeholder: 'Filter by transfer date',
					}}
				/>
			}
		/>
	)
}

function TransferDetailSheet({ location, id }: { location: AuthLocation; id: number }) {
	const navigate = useNavigate({ from: Route.fullPath })
	const canReadAudit = usePermissionCheck({ permission: 'audit.read' })
	const actions = useTransferActions()
	const query = useQuery({
		...transferResource.detail.queryOptions({ id }),
		throwOnError: false,
	})
	const transfer = query.data?.data

	return (
		<RecordSheet
			open
			onOpenChange={(open) => {
				if (!open) void navigate({ search: (prev) => ({ ...prev, id: undefined }) })
			}}
			title={transfer?.transferNo ?? 'Stock transfer details'}
			description={query.isLoading ? 'Loading...' : undefined}
			status={
				transfer && (
					<StatusBadge variant={STATUS_VARIANTS[transfer.status]}>
						{TRANSFER_STATUS_LABELS[transfer.status]}
					</StatusBadge>
				)
			}
			actions={
				transfer &&
				(actions.canShipTransfer(transfer) || actions.canReceiveTransfer(transfer)) && (
					<>
						{actions.canShipTransfer(transfer) && (
							<Button size="sm" disabled={actions.isPending} onClick={() => actions.ship(transfer)}>
								<SendIcon />
								Ship transfer
							</Button>
						)}
						{actions.canReceiveTransfer(transfer) && (
							<Button
								size="sm"
								disabled={actions.isPending}
								onClick={() => actions.receive(transfer)}
							>
								<TruckIcon />
								Receive transfer
							</Button>
						)}
					</>
				)
			}
			tabs={
				transfer && [
					{ id: 'details', label: 'Details', content: <TransferDetails transfer={transfer} /> },
					...(canReadAudit
						? [
								{
									id: 'activity',
									label: 'Activity',
									content: <TransferActivity transferId={transfer.id} />,
								},
							]
						: []),
				]
			}
		>
			<DetailBoundary
				query={query}
				loading={<span className="sr-only">Loading transfer</span>}
				notFound={<PageError title="Stock transfer not found" />}
				error={<PageError title="Could not load transfer" onRetry={() => void query.refetch()} />}
			>
				{(response) => <TransferSummary transfer={response.data} location={location} />}
			</DetailBoundary>
		</RecordSheet>
	)
}

function TransferSummary({
	transfer,
	location,
}: {
	transfer: TransferDetailDto
	location: AuthLocation
}) {
	const inScope = transfer.fromLocationId === location.id || transfer.toLocationId === location.id
	return (
		<>
			{transfer.status !== 'cancelled' && (
				<StatusFlow steps={STATUS_STEPS} current={transfer.status} label="Stock transfer status" />
			)}
			{!inScope && (
				<InlineAlert variant="warning" title="This transfer does not belong to the active location">
					<p>
						This transfer does not involve {location.name}. Switch to the source or destination
						location to ship or receive it.
					</p>
				</InlineAlert>
			)}
		</>
	)
}

function TransferDetails({ transfer }: { transfer: TransferDetailDto }) {
	return (
		<div className="space-y-6">
			<DetailList
				items={[
					{ label: 'From', value: <InventoryLineLocation id={transfer.fromLocationId} /> },
					{ label: 'To', value: <InventoryLineLocation id={transfer.toLocationId} /> },
					{
						label: 'Status',
						value: (
							<StatusBadge variant={STATUS_VARIANTS[transfer.status]}>
								{TRANSFER_STATUS_LABELS[transfer.status]}
							</StatusBadge>
						),
					},
					{ label: 'Date', value: new Date(transfer.createdAt).toLocaleDateString('en-GB') },
					{ label: 'Notes', value: transfer.notes ?? '—' },
				]}
			/>

			<div className="space-y-3">
				<h3 className="font-heading text-sm font-semibold tracking-tight">
					Stock transfer items ({transfer.lines.length})
				</h3>
				<div className="overflow-x-auto rounded-md border">
					<table className="w-full text-sm">
						<thead className="bg-muted/50">
							<tr>
								<th className="min-w-40 px-3 py-2 text-left font-medium">Material</th>
								<th className="px-3 py-2 text-right font-medium">Requested</th>
								<th className="px-3 py-2 text-right font-medium">Shipped</th>
								<th className="px-3 py-2 text-right font-medium">Received</th>
								<th className="px-3 py-2 text-left font-medium">UOM</th>
							</tr>
						</thead>
						<tbody>
							{transfer.lines.map((line) => (
								<tr key={line.id} className="border-t">
									<td className="px-3 py-2">
										<InventoryLineMaterial id={line.materialId} />
									</td>
									<td className="px-3 py-2 text-right font-mono tabular-nums">
										{line.requestedQty}
									</td>
									<td className="px-3 py-2 text-right font-mono tabular-nums">
										{line.shippedQty ?? <span className="text-muted-foreground">—</span>}
									</td>
									<td className="px-3 py-2 text-right font-mono tabular-nums">
										{line.receivedQty ?? <span className="text-muted-foreground">—</span>}
									</td>
									<td className="px-3 py-2">
										<InventoryLineUom id={line.uomId} />
									</td>
								</tr>
							))}
						</tbody>
					</table>
				</div>
			</div>
		</div>
	)
}

function TransferActivity({ transferId }: { transferId: number }) {
	const auditQuery = useQuery({
		...auditResource.byEntity.queryOptions({ entity: 'transfer_request', entityId: transferId }),
		throwOnError: false,
	})

	return (
		<PageSection title="Activity" description="Changes made to this transfer.">
			{auditQuery.isError && auditQuery.data === undefined ? (
				<PageError title="Could not load history" onRetry={() => void auditQuery.refetch()} />
			) : (
				<>
					{auditQuery.isError && (
						<InlineAlert variant="warning" title="History could not be refreshed">
							<Button
								type="button"
								variant="outline"
								size="sm"
								onClick={() => void auditQuery.refetch()}
							>
								Try again
							</Button>
						</InlineAlert>
					)}
					<AuditTrail
						entries={auditQuery.data?.data ?? []}
						isLoading={auditQuery.isLoading}
						emptyMessage="No changes recorded for this transfer yet."
					/>
				</>
			)}
		</PageSection>
	)
}
