import { useCallback, useMemo, useState } from 'react'

import { useQuery } from '@tanstack/react-query'
import { createColumnHelper, type ColumnDef } from '@tanstack/react-table'

import type { ListSearch } from '@/components/data-table'
import {
	CurrencyCell,
	NumericCell,
	rightAlignedHeader,
	TextCell,
} from '@/components/data-table/cell'
import { useServerTable } from '@/components/data-table/use-server-table'
import { EmptyState, ResourceGrid } from '@/components/ikki'
import type { ResourceGridTabs } from '@/components/ikki'
import type { DataGridFeatures } from '@/components/reui/data-grid/data-grid'
import { StatusBadge, type StatusBadgeVariant } from '@/components/shared/status-badge'

import { stockBalanceList } from '@/features/inventory/api.ts'
import { StockStatusEnum } from '@/features/inventory/dto/index.ts'
import type { StockBalanceDto } from '@/features/inventory/dto/index.ts'

// ─── Stock Status ───

/** Badge per server-computed status; the server owns the rule (no quantity math here). */
export const STOCK_STATUS_CONFIG: Record<
	StockStatusEnum,
	{ label: string; variant: StatusBadgeVariant }
> = {
	ok: { label: 'In stock', variant: 'success' },
	low: { label: 'Low stock', variant: 'warning' },
	out: { label: 'Out of stock', variant: 'destructive' },
	negative: { label: 'Negative stock', variant: 'destructive' },
}

export const STOCK_STATUS_TABS: ResourceGridTabs['items'] = [
	{ label: 'All', value: 'all' },
	...Object.entries(STOCK_STATUS_CONFIG).map(([value, { label }]) => ({ label, value })),
]

/** Tab value to list filter: 'all' (or anything unknown) clears it. */
export const stockStatusFilter = (tab: string) => StockStatusEnum.safeParse(tab).data

// ─── Columns ───

const col = createColumnHelper<DataGridFeatures, StockBalanceDto>()

const baseColumns = [
	col.accessor('materialCode', {
		header: 'Code',
		size: 90,
		cell: ({ getValue }) => <TextCell value={getValue()} mono muted />,
	}),
	col.accessor('materialName', {
		header: 'Material',
		size: 220,
		cell: ({ getValue }) => <TextCell value={getValue()} truncate className="font-medium" />,
	}),
	col.accessor('quantity', {
		header: rightAlignedHeader('Stock'),
		size: 110,
		cell: ({ row }) => <NumericCell value={row.original.quantity} unit={row.original.uomCode} />,
	}),
	col.accessor('minStock', {
		header: rightAlignedHeader('Min. stock'),
		size: 100,
		cell: ({ getValue, row }) => (
			<NumericCell value={getValue()} unit={row.original.uomCode} muted />
		),
	}),
	col.accessor('costPrice', {
		header: rightAlignedHeader('Cost price'),
		size: 140,
		cell: ({ getValue }) => <CurrencyCell value={getValue()} />,
	}),
	col.display({
		id: 'status',
		header: 'Status',
		size: 130,
		cell: ({ row }) => {
			const config = STOCK_STATUS_CONFIG[row.original.status]
			return <StatusBadge variant={config.variant}>{config.label}</StatusBadge>
		},
	}),
]

// ─── Props ───

interface StockTableProps {
	locationId: number
	status?: StockStatusEnum
	onStatusChange: (status: StockStatusEnum | undefined) => void
	onRowClick?: (balance: StockBalanceDto) => void
}

// Embedded (non-route) table: its pagination isn't a shareable URL, so it holds
// the same URL-shaped `ListSearch` state locally and feeds it to the hook.
const INITIAL_SEARCH: ListSearch = { page: 1, pageSize: 10 }

export function StockTable({ locationId, status, onStatusChange, onRowClick }: StockTableProps) {
	// Pagination belongs to one status: a status change (tab or KPI tile) starts at page 1.
	const [paged, setPaged] = useState({ status, search: INITIAL_SEARCH })
	const search = paged.status === status ? paged.search : INITIAL_SEARCH
	const setSearch = useCallback((next: ListSearch) => setPaged({ status, search: next }), [status])

	const listQuery = useQuery(
		stockBalanceList.queryOptions(
			{ locationId, status, page: search.page, limit: search.pageSize },
			{ enabled: locationId > 0 },
		),
	)

	const data = listQuery.data?.data ?? []
	const totalCount = listQuery.data?.meta?.total ?? 0

	const columns = useMemo(() => baseColumns as ColumnDef<DataGridFeatures, StockBalanceDto>[], [])

	const { table } = useServerTable({
		data,
		columns,
		totalCount,
		search,
		onSearchChange: setSearch,
	})

	// First-run empty state only when unfiltered; a filtered-empty or failed list keeps the tabs.
	const isEmpty = !listQuery.isLoading && !listQuery.isError && data.length === 0 && !status

	if (isEmpty) {
		return (
			<EmptyState
				title="No stock yet"
				description="Stock appears after goods are received at this location."
			/>
		)
	}

	return (
		<ResourceGrid
			table={table}
			recordCount={totalCount}
			isLoading={listQuery.isLoading}
			emptyMessage="No stock in this status."
			isError={listQuery.isError}
			errorTitle="Could not load stock"
			errorMessage="Cannot reach the server. Check your connection and try again."
			onRetry={() => listQuery.refetch()}
			onRowClick={onRowClick}
			tabs={{
				label: 'Stock status',
				items: STOCK_STATUS_TABS,
				value: status ?? 'all',
				onValueChange: (v) => onStatusChange(stockStatusFilter(v)),
			}}
		/>
	)
}
