import { useMemo } from 'react'

import { useQuery } from '@tanstack/react-query'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import type { ColumnDef } from '@tanstack/react-table'

import { CheckCircleIcon, PlusIcon } from 'lucide-react'
import { z } from 'zod'

import { toDisplayCurrency } from '@/lib/currency.ts'

import { createEntityColumns, listSearchSchema, useResourceList } from '@/components/data-table'
import { RecordSheet, StatusFlow } from '@/components/ikki'
import type { DataGridFeatures } from '@/components/reui/data-grid/data-grid'
import { AuditTrail } from '@/components/shared/audit-trail'
import type { DateRange } from '@/components/shared/date-range-filter'
import { DetailBoundary } from '@/components/shared/detail-boundary'
import { DetailList } from '@/components/shared/detail-list'
import { EntityListPage } from '@/components/shared/entity-list-page'
import { InlineAlert } from '@/components/shared/inline-alert'
import { LocationRequiredPage } from '@/components/shared/location-required-page'
import { PageError } from '@/components/shared/page-error'
import { PageSection } from '@/components/shared/page-section'
import { usePermissionCheck } from '@/components/shared/permission-gate'
import { StatusBadge } from '@/components/shared/status-badge'
import type { StatusBadgeVariant } from '@/components/shared/status-badge'
import { TableToolbar } from '@/components/shared/table-toolbar'

import { Button } from '@/components/ui/button'

import { auditResource } from '@/features/audit/api.ts'
import type { AuthLocation } from '@/features/auth/dto/index.ts'
import { receivingResource } from '@/features/inventory/api.ts'
import {
	InventoryLineLocation,
	InventoryLineMaterial,
	InventoryLineSupplier,
	InventoryLineUom,
} from '@/features/inventory/components/inventory-line-labels.tsx'
import { RECEIVING_STATUS_LABELS, ReceivingStatusEnum } from '@/features/inventory/dto/index.ts'
import type { ReceivingDetailDto, ReceivingDto } from '@/features/inventory/dto/index.ts'
import { calculateReceivingAmounts } from '@/features/inventory/receiving-amounts.ts'
import { useReceivingConfirmation } from '@/features/inventory/use-receiving-actions.ts'

import { useLocationContext } from '@/providers/location-provider.tsx'

const isoTimestamp = z
	.string()
	.refine((value) => !Number.isNaN(Date.parse(value)))
	.optional()
	.catch(undefined)

// No server-side text search or sorting on this endpoint: status, date range, and pagination only.
const receivingSearchSchema = listSearchSchema.omit({ q: true, sort: true }).extend({
	status: ReceivingStatusEnum.optional().catch(undefined),
	dateFrom: isoTimestamp,
	dateTo: isoTimestamp,
	/** Selected receiving; keeps filters and page so Back and reload restore the same view. */
	id: z.coerce.number().int().positive().optional().catch(undefined),
})

export const Route = createFileRoute('/_authenticated/inventory/receiving/')({
	validateSearch: receivingSearchSchema,
	component: ReceivingRoute,
})

const TITLE = 'Goods receipts'

const STATUS_VARIANTS: Record<ReceivingStatusEnum, StatusBadgeVariant> = {
	draft: 'warning',
	confirmed: 'success',
}

const STATUS_LABELS = {
	draft: { label: RECEIVING_STATUS_LABELS.draft, variant: STATUS_VARIANTS.draft },
	confirmed: { label: RECEIVING_STATUS_LABELS.confirmed, variant: STATUS_VARIANTS.confirmed },
} as const

const STATUS_STEPS = ReceivingStatusEnum.options.map((value) => ({
	value,
	label: RECEIVING_STATUS_LABELS[value],
}))

const STATUS_TABS = [{ value: 'all', label: 'All' }, ...STATUS_STEPS]

const col = createEntityColumns<ReceivingDto>()

function createReceivingColumns(onOpen: (id: number) => void) {
	return [
		col.code('receivingNo', { header: 'Goods receipt no.', size: 160, enableSorting: false }),
		col.status('status', STATUS_LABELS, { header: 'Status', size: 130, enableSorting: false }),
		{
			id: 'supplier',
			header: 'Supplier',
			size: 180,
			enableSorting: false,
			cell: ({ row }) => <InventoryLineSupplier id={row.original.supplierId} />,
		} satisfies ColumnDef<DataGridFeatures, ReceivingDto>,
		col.text('notes', { header: 'Notes', size: 200, enableSorting: false }),
		col.date('createdAt', { header: 'Date', size: 140, enableSorting: false }),
		{
			id: 'actions',
			size: 90,
			enableSorting: false,
			cell: ({ row }) => (
				<Button
					size="sm"
					variant="ghost"
					aria-label={`View ${row.original.receivingNo}`}
					onClick={() => onOpen(row.original.id)}
				>
					View details
				</Button>
			),
		} satisfies ColumnDef<DataGridFeatures, ReceivingDto>,
	] as ColumnDef<DataGridFeatures, ReceivingDto>[]
}

function ReceivingRoute() {
	const canRead = usePermissionCheck({ permission: 'receiving.read' })
	const { isConsolidated, activeLocation } = useLocationContext()

	if (!canRead) {
		return (
			<PageError
				title="Access denied"
				message="You do not have permission to view goods receipts."
			/>
		)
	}

	if (isConsolidated || !activeLocation) {
		return (
			<LocationRequiredPage
				title={TITLE}
				description="Record goods received from suppliers."
				message="Select an active location to view goods receipts."
			/>
		)
	}

	// Keyed so a header location change cannot carry rows, selection, or dialogs across locations.
	return <ReceivingScope key={activeLocation.id} location={activeLocation} />
}

function ReceivingScope({ location }: { location: AuthLocation }) {
	const { id } = Route.useSearch()
	return (
		<>
			<ReceivingListPage location={location} />
			{id !== undefined && <ReceivingDetailSheet key={id} id={id} location={location} />}
		</>
	)
}

// ─── List ───

function ReceivingListPage({ location }: { location: AuthLocation }) {
	const search = Route.useSearch()
	const navigate = useNavigate({ from: Route.fullPath })
	const canCreate = usePermissionCheck({ permission: 'receiving.create' })

	const listQuery = useQuery({
		...receivingResource.list.queryOptions({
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
		() => createReceivingColumns((id) => navigate({ search: (prev) => ({ ...prev, id }) })),
		[navigate],
	)

	const list = useResourceList({
		query: listQuery,
		columns,
		search,
		onSearchChange: (next) => navigate({ search: next }),
		hasFilters: (value) => Boolean(value.status || value.dateFrom || value.dateTo),
	})

	const dateRange: DateRange | undefined =
		search.dateFrom && search.dateTo
			? { from: new Date(search.dateFrom), to: new Date(search.dateTo) }
			: undefined

	const createAction = canCreate ? (
		<Button onClick={() => navigate({ to: '/inventory/receiving/new' })}>
			<PlusIcon />
			Create goods receipt
		</Button>
	) : undefined

	return (
		<EntityListPage
			title={TITLE}
			description={`Goods received from suppliers at ${location.name}`}
			list={list}
			createAction={createAction}
			emptyState={{
				title: 'No goods receipts yet',
				description: 'Create your first goods receipt to record stock received from a supplier.',
			}}
			emptyMessage="No goods receipts found."
			tabs={{
				label: 'Status',
				items: STATUS_TABS,
				value: search.status ?? 'all',
				onValueChange: (value) =>
					list.setFilters({ status: ReceivingStatusEnum.safeParse(value).data }),
			}}
			toolbar={
				<TableToolbar
					dateRange={{
						key: 'createdAt',
						label: 'Date',
						value: dateRange,
						onChange: (range) =>
							list.setFilters({
								dateFrom: range?.from.toISOString(),
								dateTo: range?.to.toISOString(),
							}),
						placeholder: 'Filter by goods receipt date',
					}}
				/>
			}
		/>
	)
}

// ─── Detail ───

function ReceivingDetailSheet({ id, location }: { id: number; location: AuthLocation }) {
	const navigate = useNavigate({ from: Route.fullPath })
	const confirmation = useReceivingConfirmation()
	const canReadAudit = usePermissionCheck({ permission: 'audit.read' })

	const detailQuery = useQuery({
		...receivingResource.detail.queryOptions({ id }),
		throwOnError: false,
	})
	const receiving = detailQuery.data?.data
	const inScope = receiving?.locationId === location.id

	return (
		<RecordSheet
			open
			onOpenChange={(open) => {
				if (!open) void navigate({ search: (prev) => ({ ...prev, id: undefined }) })
			}}
			title={receiving?.receivingNo ?? 'Goods receipt details'}
			status={
				receiving && (
					<StatusBadge variant={STATUS_VARIANTS[receiving.status]}>
						{RECEIVING_STATUS_LABELS[receiving.status]}
					</StatusBadge>
				)
			}
			actions={
				receiving && inScope && receiving.status === 'draft' && confirmation.canConfirm ? (
					<Button
						size="sm"
						disabled={confirmation.isPending}
						onClick={() =>
							void confirmation.run({
								...receiving,
								review: {
									items: receiving.lines.length,
									total: calculateReceivingAmounts(
										receiving.lines.map((line) => ({
											qty: line.quantity,
											unitCost: line.unitCost,
										})),
									).total,
									locationName: location.name,
								},
							})
						}
					>
						<CheckCircleIcon />
						Confirm
					</Button>
				) : undefined
			}
			tabs={
				receiving && inScope
					? [
							{
								id: 'details',
								label: 'Details',
								content: <ReceivingDetailContent receiving={receiving} />,
							},
							...(canReadAudit
								? [
										{
											id: 'activity',
											label: 'Activity',
											content: <ReceivingActivity receivingId={receiving.id} />,
										},
									]
								: []),
						]
					: undefined
			}
		>
			<DetailBoundary
				query={detailQuery}
				notFound={
					<PageError
						title="Not found"
						message="This goods receipt was not found at this location."
					/>
				}
			>
				{({ data }) =>
					data.locationId === location.id ? (
						<StatusFlow steps={STATUS_STEPS} current={data.status} label="Goods receipt status" />
					) : (
						<PageError
							title="Wrong location"
							message="This goods receipt belongs to another location. Change the active location to view it."
						/>
					)
				}
			</DetailBoundary>
		</RecordSheet>
	)
}

function ReceivingDetailContent({ receiving }: { receiving: ReceivingDetailDto }) {
	const amounts = calculateReceivingAmounts(
		receiving.lines.map((line) => ({ qty: line.quantity, unitCost: line.unitCost })),
	)

	return (
		<div className="min-w-0 space-y-6">
			<DetailList
				items={[
					{ label: 'Location', value: <InventoryLineLocation id={receiving.locationId} /> },
					{ label: 'Supplier', value: <InventoryLineSupplier id={receiving.supplierId} /> },
					{
						label: 'Status',
						value: (
							<StatusBadge variant={STATUS_VARIANTS[receiving.status]}>
								{RECEIVING_STATUS_LABELS[receiving.status]}
							</StatusBadge>
						),
					},
					{
						label: 'Date',
						value: new Date(receiving.createdAt).toLocaleDateString('en-GB'),
					},
					{ label: 'Notes', value: receiving.notes ?? '—' },
				]}
			/>

			<div className="space-y-3">
				<h3 className="font-heading text-sm font-semibold tracking-tight">
					Receipt items ({receiving.lines.length})
				</h3>
				<div className="overflow-x-auto rounded-md border">
					<table className="w-full min-w-[40rem] text-sm">
						<thead className="bg-muted/50">
							<tr>
								<th className="min-w-40 px-3 py-2 text-left font-medium">Material</th>
								<th className="px-3 py-2 text-right font-medium">Quantity</th>
								<th className="px-3 py-2 text-left font-medium">UOM</th>
								<th className="px-3 py-2 text-right font-medium">Unit cost</th>
								<th className="px-3 py-2 text-right font-medium">Subtotal</th>
							</tr>
						</thead>
						<tbody>
							{receiving.lines.map((line, index) => {
								const subtotal = amounts.subtotals[index]
								return (
									<tr key={line.id} className="border-t">
										<td className="px-3 py-2">
											<InventoryLineMaterial id={line.materialId} />
										</td>
										<td className="px-3 py-2 text-right font-mono tabular-nums">{line.quantity}</td>
										<td className="px-3 py-2">
											<InventoryLineUom id={line.uomId} />
										</td>
										<td className="px-3 py-2 text-right font-mono tabular-nums">
											{toDisplayCurrency(line.unitCost)}
										</td>
										<td className="px-3 py-2 text-right font-mono text-sm font-medium tabular-nums">
											{subtotal === undefined ? '—' : toDisplayCurrency(subtotal)}
										</td>
									</tr>
								)
							})}
						</tbody>
						<tfoot className="border-t bg-muted/30">
							<tr>
								<td colSpan={4} className="px-3 py-2 text-right font-medium">
									Total
								</td>
								<td className="px-3 py-2 text-right font-mono text-sm font-medium tabular-nums">
									{amounts.total === undefined ? '—' : toDisplayCurrency(amounts.total)}
								</td>
							</tr>
						</tfoot>
					</table>
				</div>
			</div>
		</div>
	)
}

function ReceivingActivity({ receivingId }: { receivingId: number }) {
	const query = useQuery({
		...auditResource.byEntity.queryOptions({ entity: 'receiving', entityId: receivingId }),
		throwOnError: false,
	})
	const entries = query.data?.data

	return (
		<PageSection title="Activity" description="Changes made to this goods receipt.">
			{query.isError && (
				<InlineAlert
					variant="warning"
					title={entries ? 'Could not reload activity' : 'Could not load activity'}
					className="mb-3"
				>
					<p>
						{entries ? 'Showing the last loaded history.' : 'History is unavailable, not empty.'}
					</p>
					<Button
						type="button"
						variant="outline"
						size="sm"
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
					emptyMessage="No changes recorded for this goods receipt yet."
				/>
			)}
		</PageSection>
	)
}
