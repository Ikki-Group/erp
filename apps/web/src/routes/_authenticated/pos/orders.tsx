import { useCallback, useMemo, useState } from 'react'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { createColumnHelper, type ColumnDef } from '@tanstack/react-table'

import { BanIcon, ClipboardCheckIcon, EyeIcon } from 'lucide-react'
import { z } from 'zod'

import { CurrencyCell, rightAlignedHeader, useServerTable } from '@/components/data-table'
import { listSearchSchema } from '@/components/data-table/list-search.ts'
import { EmptyState, PageHeader, ResourceGrid, tabFilterValue } from '@/components/ikki'
import type { DataGridFeatures } from '@/components/reui/data-grid/data-grid'
import type { DateRange } from '@/components/shared/date-range-filter'
import { LocationRequiredPage } from '@/components/shared/location-required-page.tsx'
import { PageError } from '@/components/shared/page-error'
import { usePermissionCheck } from '@/components/shared/permission-gate'
import { StatusBadge } from '@/components/shared/status-badge'
import { TableToolbar } from '@/components/shared/table-toolbar'

import { Button } from '@/components/ui/button'
import {
	Dialog,
	DialogContent,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { toast } from '@/components/ui/toast'

import { orderResource } from '@/features/pos/api.ts'
import {
	OrderFlagBadges,
	needsReview,
	reviewOrderFlags,
} from '@/features/pos/components/order-flags.tsx'
import { OrderReceipt } from '@/features/pos/components/order-receipt.tsx'
import { OrderStatusEnum } from '@/features/pos/dto/index.ts'
import type { OrderDetailDto, OrderDto } from '@/features/pos/dto/index.ts'

import { useLocationContext } from '@/providers/location-provider.tsx'

const ordersSearchSchema = listSearchSchema
	.extend({
		status: OrderStatusEnum.optional(),
		/** Flagged orders waiting for review (the header notification links here). */
		flagged: z.boolean().optional().catch(undefined),
	})
	.extend({ pageSize: z.coerce.number().int().min(1).max(100).catch(20).default(20) })

export const Route = createFileRoute('/_authenticated/pos/orders')({
	staticData: { anyOf: ['order.read'] },
	validateSearch: ordersSearchSchema,
	component: OrdersPage,
})

// ─── Table Columns ───

const col = createColumnHelper<DataGridFeatures, OrderDto>()

const baseColumns = [
	col.accessor('orderNo', {
		header: 'Order no.',
		size: 120,
	}),
	col.accessor('status', {
		header: 'Status',
		size: 100,
		cell: ({ getValue }) => {
			const status = getValue()
			const variant =
				status === 'completed' ? 'success' : status === 'voided' ? 'destructive' : 'warning'
			const label = status === 'completed' ? 'Completed' : status === 'voided' ? 'Voided' : 'Open'
			return <StatusBadge variant={variant}>{label}</StatusBadge>
		},
	}),
	col.accessor('type', {
		header: 'Type',
		size: 90,
		cell: ({ getValue }) => (getValue() === 'dine_in' ? 'Dine in' : 'Takeaway'),
	}),
	col.display({
		id: 'flags',
		header: 'Flags',
		size: 220,
		// oxlint-disable-next-line react/no-unstable-nested-components
		cell: ({ row }) => <OrderFlagBadges order={row.original} />,
	}),
	col.accessor('total', {
		header: rightAlignedHeader('Total'),
		size: 130,
		// oxlint-disable-next-line react/no-unstable-nested-components
		cell: ({ getValue }) => <CurrencyCell value={getValue()} />,
	}),
	col.accessor('orderedAt', {
		header: 'Time',
		size: 160,
		cell: ({ getValue }) => new Date(getValue()).toLocaleString('en-GB'),
	}),
]

// ─── Order Row Actions ───

function OrderActions({
	order,
	canVoid,
	canReview,
	onView,
	onVoid,
}: {
	order: OrderDto
	canVoid: boolean
	canReview: boolean
	onView: (order: OrderDto) => void
	onVoid: (order: OrderDto) => void
}) {
	return (
		<div className="flex items-center gap-1">
			<Button
				variant="ghost"
				size="icon-sm"
				aria-label={`View order ${order.orderNo}`}
				onClick={() => onView(order)}
			>
				<EyeIcon />
			</Button>
			{order.status === 'completed' && canVoid && (
				<Button
					variant="ghost"
					size="icon-sm"
					aria-label={`Void order ${order.orderNo}`}
					onClick={() => onVoid(order)}
				>
					<BanIcon className="text-destructive" />
				</Button>
			)}
			{canReview && needsReview(order) && (
				<Button
					variant="ghost"
					size="icon-sm"
					aria-label={`Mark order ${order.orderNo} reviewed`}
					title="Mark reviewed"
					onClick={() => void reviewOrderFlags(order)}
				>
					<ClipboardCheckIcon />
				</Button>
			)}
		</div>
	)
}

// ─── Page Component ───

function OrdersPage() {
	const { activeLocation } = useLocationContext()
	const navigate = useNavigate({ from: Route.fullPath })
	const search = Route.useSearch()
	const locationId = activeLocation?.id
	const canVoid = usePermissionCheck({ permission: 'order.void' })
	const canReview = usePermissionCheck({ permission: 'order.review' })

	const [dateRange, setDateRange] = useState<DateRange | undefined>(undefined)
	const [selectedOrder, setSelectedOrder] = useState<OrderDetailDto | null>(null)
	const [showReceipt, setShowReceipt] = useState(false)
	const [showVoidDialog, setShowVoidDialog] = useState(false)
	const [voidOrderId, setVoidOrderId] = useState<number | null>(null)
	const [voidReason, setVoidReason] = useState('')

	const queryClient = useQueryClient()

	const listQuery = useQuery({
		...orderResource.list.queryOptions({
			page: search.page,
			limit: search.pageSize,
			q: search.q,
			status: search.status,
			flagged: search.flagged,
			locationId: locationId!,
			dateFrom: dateRange?.from.toISOString(),
			dateTo: dateRange?.to.toISOString(),
		}),
		enabled: !!locationId,
	})

	const voidMut = useMutation(orderResource.void.mutationOptions())

	// Server filters by date range (OrderFilterDto.dateFrom/dateTo), so the page
	// and total count both honor the active range — no client-side slicing.
	const data = listQuery.data?.data ?? []
	const totalCount = listQuery.data?.meta?.total ?? 0

	const handleViewOrder = useCallback(
		async (order: OrderDto) => {
			try {
				const result = await queryClient.fetchQuery(
					orderResource.detail.queryOptions({ id: order.id }),
				)
				setSelectedOrder(result.data as OrderDetailDto)
				setShowReceipt(true)
			} catch {
				toast.add({ title: 'Failed to load order details', type: 'error' })
			}
		},
		[queryClient],
	)

	const handleVoidOrder = useCallback((order: OrderDto) => {
		setVoidOrderId(order.id)
		setVoidReason('')
		setShowVoidDialog(true)
	}, [])

	const handleConfirmVoid = useCallback(async () => {
		if (!voidOrderId || voidReason.trim().length < 3) return
		try {
			await voidMut.mutateAsync({ orderId: voidOrderId, reason: voidReason.trim() })
			toast.add({ title: 'Order voided', type: 'success' })
			setShowVoidDialog(false)
		} catch {
			toast.add({ title: 'Failed to void order', type: 'error' })
		}
	}, [voidOrderId, voidReason, voidMut])

	// ─── Action column ───
	const actionsColumn = useMemo(() => {
		return col.display({
			id: 'actions',
			size: 120,
			// oxlint-disable-next-line react/no-unstable-nested-components
			cell: ({ row }) => (
				<OrderActions
					order={row.original}
					canVoid={canVoid}
					canReview={canReview}
					onView={handleViewOrder}
					onVoid={handleVoidOrder}
				/>
			),
		})
	}, [canVoid, canReview, handleViewOrder, handleVoidOrder])

	const columns = useMemo(
		() => [...baseColumns, actionsColumn] as ColumnDef<DataGridFeatures, OrderDto>[],
		[actionsColumn],
	)

	const { table, globalFilter } = useServerTable({
		data,
		columns,
		totalCount,
		search,
		onSearchChange: (next) => navigate({ search: next }),
	})

	if (!locationId) {
		return (
			<LocationRequiredPage
				title="Order history"
				description="POS orders."
				message="Select a location to view order history."
			/>
		)
	}

	return (
		<div className="space-y-6">
			<PageHeader title="Order history" description="POS orders for this location." />

			{listQuery.isError ? (
				<PageError
					title="Failed to load order history"
					message="Cannot reach the server. Check your connection and try again."
					onRetry={() => listQuery.refetch()}
				/>
			) : data.length === 0 &&
			  !listQuery.isLoading &&
			  !globalFilter &&
			  !search.status &&
			  !search.flagged ? (
				<EmptyState title="No orders yet" description="Orders you create will appear here." />
			) : (
				<ResourceGrid
					table={table}
					recordCount={totalCount}
					isLoading={listQuery.isFetching}
					emptyMessage={search.flagged ? 'No flagged orders to review.' : 'No orders found.'}
					tabs={{
						label: 'Status',
						items: [
							{ label: 'All', value: 'all' },
							{ label: 'Open', value: 'open' },
							{ label: 'Completed', value: 'completed' },
							{ label: 'Voided', value: 'voided' },
							{ label: 'Flagged', value: 'flagged' },
						],
						value: search.flagged ? 'flagged' : (search.status ?? 'all'),
						onValueChange: (v) =>
							navigate({
								search: {
									...search,
									page: 1,
									status: v === 'flagged' ? undefined : tabFilterValue<OrderDto['status']>(v),
									flagged: v === 'flagged' ? true : undefined,
								},
							}),
					}}
					toolbar={
						<TableToolbar
							searchValue={globalFilter}
							onSearchChange={(value) => table.setGlobalFilter(value)}
							searchPlaceholder="Search order number..."
							dateRange={{
								key: 'orderedAt',
								label: 'Date',
								value: dateRange,
								onChange: (v) => {
									setDateRange(v)
									if (search.page !== 1) navigate({ search: { ...search, page: 1 } })
								},
								placeholder: 'Filter by order date',
							}}
						/>
					}
				/>
			)}

			{/* Receipt viewer */}
			<OrderReceipt
				open={showReceipt}
				onOpenChange={setShowReceipt}
				order={selectedOrder}
				locationName={activeLocation?.name ?? ''}
			/>

			{/* Void confirmation */}
			<Dialog open={showVoidDialog} onOpenChange={setShowVoidDialog}>
				<DialogContent className="sm:max-w-xs">
					<DialogHeader>
						<DialogTitle>Void this order?</DialogTitle>
					</DialogHeader>
					<div className="space-y-2">
						<Label className="text-xs">Reason for voiding (at least 3 characters)</Label>
						<Input
							value={voidReason}
							onChange={(e) => setVoidReason(e.target.value)}
							placeholder="Enter a reason..."
						/>
					</div>
					<DialogFooter>
						<Button variant="outline" size="sm" onClick={() => setShowVoidDialog(false)}>
							Cancel
						</Button>
						<Button
							variant="destructive"
							size="sm"
							onClick={handleConfirmVoid}
							disabled={voidReason.trim().length < 3 || voidMut.isPending}
						>
							Void order
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</div>
	)
}
