import { useMemo, useState } from 'react'

import { useQuery } from '@tanstack/react-query'
import { createFileRoute, Link } from '@tanstack/react-router'

import { format } from 'date-fns'
import {
	AlertTriangleIcon,
	ArrowRightIcon,
	CalendarIcon,
	ClipboardListIcon,
	HistoryIcon,
	InboxIcon,
	RefreshCwIcon,
	TruckIcon,
} from 'lucide-react'

import { EmptyState, PageHeader } from '@/components/ikki'
import { AuditTrail, DataCard, StatCard, StatGrid, StatusBadge } from '@/components/shared'
import { InlineTip } from '@/components/shared/inline-tip.tsx'
import { usePermissionCheck } from '@/components/shared/permission-gate.tsx'

import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'

import { auditResource } from '@/features/audit/api.ts'
import { companyOverview } from '@/features/company/api.ts'
import {
	opnameResource,
	receivingResource,
	stockBalanceList,
	transferResource,
} from '@/features/inventory/api.ts'
import { RECEIVING_STATUS_LABELS, TRANSFER_STATUS_LABELS } from '@/features/inventory/dto/index.ts'

import { useAuth } from '@/providers/auth-provider.tsx'
import { useLocationContext } from '@/providers/location-provider.tsx'

export const Route = createFileRoute('/_authenticated/')({
	component: DashboardPage,
})

function DashboardPage() {
	const [today] = useState(() => new Date())
	const { user } = useAuth()
	const { activeLocation, isConsolidated, locations } = useLocationContext()
	const locationId = activeLocation?.id
	const scopeLabel = isConsolidated ? 'All locations' : (activeLocation?.name ?? 'All locations')

	const locationNameById = useMemo(() => new Map(locations.map((l) => [l.id, l.name])), [locations])

	// Real-time query configuration
	const REFETCH_INTERVAL_MS = 30000 // 30 seconds
	const STALE_TIME_MS = 20000 // 20 seconds
	// `zq.pagination` caps `limit` at 100, so 100 is the most the scan can read.
	const STOCK_SCAN_LIMIT = 100

	// ─── Aggregate counts across every accessible location ───
	// `/company/overview` already returns per-site counts, so consolidated mode
	// (and the active-location cards) no longer need to sum list pages client-side.
	const canReadOverview = usePermissionCheck({ permission: 'company.read' })
	const overviewQuery = useQuery({
		...companyOverview.queryOptions(),
		enabled: canReadOverview,
		refetchInterval: REFETCH_INTERVAL_MS,
		staleTime: STALE_TIME_MS,
	})
	const scopedSites = isConsolidated
		? (overviewQuery.data?.data?.sites ?? [])
		: (overviewQuery.data?.data?.sites ?? []).filter((site) => site.id === locationId)
	const sumSites = (pick: (site: (typeof scopedSites)[number]) => number) =>
		scopedSites.reduce((total, site) => total + pick(site), 0)

	// ─── Low stock (materials below their minimum at the active location) ───
	// ponytail: reads only the first STOCK_SCAN_LIMIT balances and filters
	// client-side; a location with more balances under-reports. Fine for a
	// dashboard glance — a server-side "low stock" count endpoint is the upgrade
	// path. The card labels the list "sebagian" when the cap is hit.
	const stockQuery = useQuery({
		...stockBalanceList.queryOptions({ page: 1, limit: STOCK_SCAN_LIMIT, locationId: locationId! }),
		enabled: locationId !== undefined,
		refetchInterval: REFETCH_INTERVAL_MS,
		staleTime: STALE_TIME_MS,
	})
	const lowStockItems = (stockQuery.data?.data ?? []).filter(
		(b) => b.minStock !== null && Number(b.quantity) < Number(b.minStock),
	)
	const lowStockTruncated = (stockQuery.data?.meta?.total ?? 0) > STOCK_SCAN_LIMIT

	// ─── Transfers in transit (either direction) at the active location ───
	const transfersQuery = useQuery({
		...transferResource.list.queryOptions({
			page: 1,
			limit: 6,
			locationId: locationId!,
			status: 'in_transit',
		}),
		enabled: locationId !== undefined,
		refetchInterval: REFETCH_INTERVAL_MS,
		staleTime: STALE_TIME_MS,
	})
	const inTransitTransfers = transfersQuery.data?.data ?? []
	const inTransitCount = transfersQuery.data?.meta?.total

	// ─── Active stock counts (draft opnames) at the active location ───
	const opnameQuery = useQuery({
		...opnameResource.list.queryOptions({
			page: 1,
			limit: 1,
			locationId: locationId!,
			status: 'draft',
		}),
		enabled: locationId !== undefined,
		refetchInterval: REFETCH_INTERVAL_MS,
		staleTime: STALE_TIME_MS,
	})
	const activeOpnameCount = opnameQuery.data?.meta?.total

	// ─── Draft receivings awaiting confirmation at the active location ───
	const receivingQuery = useQuery({
		...receivingResource.list.queryOptions({
			page: 1,
			limit: 6,
			locationId: locationId!,
			status: 'draft',
		}),
		enabled: locationId !== undefined,
		refetchInterval: REFETCH_INTERVAL_MS,
		staleTime: STALE_TIME_MS,
	})
	const draftReceivings = receivingQuery.data?.data ?? []
	const draftReceivingCount = receivingQuery.data?.meta?.total

	// ─── Recent activity (audit log — works consolidated) ───
	const activityQuery = useQuery({
		...auditResource.list.queryOptions({ page: 1, limit: 6 }),
		refetchInterval: REFETCH_INTERVAL_MS,
		staleTime: STALE_TIME_MS,
	})
	const recentActivity = activityQuery.data?.data ?? []

	// Prefer the overview aggregate; fall back to the list-page totals while the
	// call is loading or when the caller lacks `company.read`.
	const hasOverview = scopedSites.length > 0 || (canReadOverview && overviewQuery.isSuccess)
	const lowStockCount = hasOverview ? sumSites((site) => site.lowStock) : lowStockItems.length
	const transfersInTransitCount = hasOverview
		? sumSites((site) => site.transfersInTransit)
		: (inTransitCount ?? 0)
	const openOpnameCount = hasOverview
		? sumSites((site) => site.openOpnames)
		: (activeOpnameCount ?? 0)
	const draftReceivingCountTotal = hasOverview
		? sumSites((site) => site.draftReceivings)
		: (draftReceivingCount ?? 0)

	return (
		<div className="space-y-6">
			{/* Screen reader announcement for location and alerts */}
			<div className="sr-only" aria-live="polite" aria-atomic="true">
				{scopeLabel}
				{lowStockCount > 0 &&
					`: ${lowStockCount} ${lowStockCount === 1 ? 'item needs' : 'items need'} attention`}
			</div>

			<PageHeader
				title={`Welcome, ${user?.name?.split(' ')[0] ?? 'back'}`}
				description={
					isConsolidated
						? 'Operations overview for all locations.'
						: `Operations overview for ${scopeLabel}.`
				}
				actions={
					<div className="hidden items-center gap-1.5 rounded-md border bg-muted/40 px-2.5 py-1.5 text-xs text-muted-foreground sm:flex">
						<CalendarIcon className="size-3.5" />
						{format(today, 'EEEE, d MMMM yyyy')}
					</div>
				}
			/>

			<StatGrid>
				<StatCard
					title="Low stock"
					value={lowStockCount}
					icon={<AlertTriangleIcon className="size-4" />}
					description={isConsolidated ? 'Total for all locations' : 'Below minimum'}
					tone={lowStockCount > 0 ? 'warning' : 'default'}
					isLoading={overviewQuery.isLoading || (!isConsolidated && stockQuery.isLoading)}
				/>
				<StatCard
					title="Stock transfers in transit"
					value={transfersInTransitCount}
					icon={<TruckIcon className="size-4" />}
					description={isConsolidated ? 'Total for all locations' : 'On the way'}
					isLoading={overviewQuery.isLoading || (!isConsolidated && transfersQuery.isLoading)}
				/>
				<StatCard
					title="Active stock counts"
					value={openOpnameCount}
					icon={<ClipboardListIcon className="size-4" />}
					description={isConsolidated ? 'Total for all locations' : 'In progress'}
					isLoading={overviewQuery.isLoading || (!isConsolidated && opnameQuery.isLoading)}
				/>
				<StatCard
					title="Draft goods receipts"
					value={draftReceivingCountTotal}
					icon={<InboxIcon className="size-4" />}
					description={isConsolidated ? 'Total for all locations' : 'Waiting for confirmation'}
					isLoading={overviewQuery.isLoading || (!isConsolidated && receivingQuery.isLoading)}
				/>
			</StatGrid>

			{isConsolidated && (
				<InlineTip label="All locations">
					The figures above cover all locations. Pick one location in the header to see the
					transfer, low stock and draft goods receipt lists.
				</InlineTip>
			)}
			{!isConsolidated && (
				<div className="grid gap-4 lg:grid-cols-3">
					<DataCard
						title="Stock transfers in transit"
						description="Stock moving between locations."
						icon={<TruckIcon className="size-4" />}
						tone="default"
						noPadding
						className="lg:col-span-2"
					>
						{isConsolidated ? (
							<div className="p-4">
								<EmptyState
									title="Pick a location for details"
									description="The figures above already cover all locations."
								/>
							</div>
						) : transfersQuery.isLoading ? (
							<div className="space-y-2 p-4">
								<Skeleton className="h-10 w-full" />
								<Skeleton className="h-10 w-full" />
								<Skeleton className="h-10 w-full" />
							</div>
						) : transfersQuery.isError ? (
							<div className="space-y-2 p-4">
								<p className="text-xs text-destructive">Could not load transfers.</p>
								<Button variant="ghost" size="sm" onClick={() => transfersQuery.refetch()}>
									<RefreshCwIcon />
									Try again
								</Button>
							</div>
						) : inTransitTransfers.length === 0 ? (
							<div className="p-4">
								<EmptyState
									title="No transfers in transit"
									description="All transfers have been received."
								/>
							</div>
						) : (
							<>
								<div className="divide-y">
									{inTransitTransfers.map((t) => (
										<div key={t.id} className="flex items-center justify-between gap-3 px-4 py-3">
											<div className="space-y-0.5">
												<p className="font-mono text-sm font-medium">{t.transferNo}</p>
												<p className="text-xs text-muted-foreground">
													{locationNameById.get(t.fromLocationId) ?? '—'}
													{' → '}
													{locationNameById.get(t.toLocationId) ?? '—'}
												</p>
											</div>
											<StatusBadge variant="warning">
												{TRANSFER_STATUS_LABELS[t.status]}
											</StatusBadge>
										</div>
									))}
								</div>
								<div className="border-t px-4 py-3">
									<Button
										variant="ghost"
										size="sm"
										className="w-full justify-between"
										nativeButton={false}
										render={<Link to="/inventory/transfers" />}
									>
										View all transfers
										<ArrowRightIcon />
									</Button>
								</div>
							</>
						)}
					</DataCard>

					<DataCard
						title="Low stock"
						description="Needs attention soon."
						icon={<AlertTriangleIcon className="size-4" />}
						tone={lowStockCount > 0 ? 'warning' : 'default'}
						noPadding
					>
						{isConsolidated ? (
							<div className="p-4">
								<EmptyState
									title="Pick a location for details"
									description="The figures above already cover all locations."
								/>
							</div>
						) : stockQuery.isLoading ? (
							<div className="space-y-2 p-4">
								<Skeleton className="h-10 w-full" />
								<Skeleton className="h-10 w-full" />
								<Skeleton className="h-10 w-full" />
							</div>
						) : stockQuery.isError ? (
							<div className="space-y-2 p-4">
								<p className="text-xs text-destructive">Could not load stock.</p>
								<Button variant="ghost" size="sm" onClick={() => stockQuery.refetch()}>
									<RefreshCwIcon />
									Try again
								</Button>
							</div>
						) : lowStockItems.length === 0 ? (
							<div className="p-4">
								<EmptyState
									title="All stock levels are fine"
									description="No materials are below minimum."
								/>
							</div>
						) : (
							<>
								<div className="divide-y">
									{lowStockItems.slice(0, 6).map((item) => (
										<div
											key={item.materialId}
											className="flex items-center justify-between gap-3 px-4 py-3"
										>
											<div className="space-y-0.5">
												<p className="text-sm font-medium">{item.materialName}</p>
												<p className="text-xs font-mono text-muted-foreground">
													{item.materialCode}
												</p>
											</div>
											<StatusBadge variant="warning">
												<span className="tabular-nums">{Number(item.quantity)}</span> {item.uomCode}
											</StatusBadge>
										</div>
									))}
								</div>
								{lowStockTruncated && (
									<p className="px-4 pt-3 text-xs text-muted-foreground">
										Showing some materials only. The list is capped at {STOCK_SCAN_LIMIT} rows.
									</p>
								)}
								<div className="border-t px-4 py-3">
									<Button
										variant="ghost"
										size="sm"
										className="w-full justify-between"
										nativeButton={false}
										render={<Link to="/inventory/stock" />}
									>
										View all stock
										<ArrowRightIcon />
									</Button>
								</div>
							</>
						)}
					</DataCard>
				</div>
			)}
			<div className="grid gap-4 lg:grid-cols-3">
				{!isConsolidated && (
					<DataCard
						title="Draft goods receipts"
						description="Goods receipts waiting for confirmation."
						icon={<InboxIcon className="size-4" />}
						noPadding
						className="lg:col-span-2"
					>
						{isConsolidated ? (
							<div className="p-4">
								<EmptyState
									title="Pick a location for details"
									description="The figures above already cover all locations."
								/>
							</div>
						) : receivingQuery.isLoading ? (
							<div className="space-y-2 p-4">
								<Skeleton className="h-10 w-full" />
								<Skeleton className="h-10 w-full" />
								<Skeleton className="h-10 w-full" />
							</div>
						) : receivingQuery.isError ? (
							<div className="space-y-2 p-4">
								<p className="text-xs text-destructive">Could not load goods receipts.</p>
								<Button variant="ghost" size="sm" onClick={() => receivingQuery.refetch()}>
									<RefreshCwIcon />
									Try again
								</Button>
							</div>
						) : draftReceivings.length === 0 ? (
							<div className="p-4">
								<EmptyState
									title="No draft goods receipts"
									description="All goods receipts are confirmed."
								/>
							</div>
						) : (
							<>
								<div className="divide-y">
									{draftReceivings.map((r) => (
										<div key={r.id} className="flex items-center justify-between gap-3 px-4 py-3">
											<div className="space-y-0.5">
												<p className="font-mono text-sm font-medium">{r.receivingNo}</p>
												<p className="text-xs text-muted-foreground">
													{locationNameById.get(r.locationId) ?? '—'}
												</p>
											</div>
											<StatusBadge variant="warning">
												{RECEIVING_STATUS_LABELS[r.status]}
											</StatusBadge>
										</div>
									))}
								</div>
								<div className="border-t px-4 py-3">
									<Button
										variant="ghost"
										size="sm"
										className="w-full justify-between"
										nativeButton={false}
										render={<Link to="/inventory/receiving" />}
									>
										View all goods receipts
										<ArrowRightIcon />
									</Button>
								</div>
							</>
						)}
					</DataCard>
				)}
				<DataCard
					title="Recent activity"
					icon={<HistoryIcon className="size-4" />}
					className={isConsolidated ? 'lg:col-span-3' : undefined}
				>
					{activityQuery.isError ? (
						<div className="space-y-2">
							<p className="text-xs text-destructive">Could not load activity.</p>
							<Button variant="ghost" size="sm" onClick={() => activityQuery.refetch()}>
								<RefreshCwIcon />
								Try again
							</Button>
						</div>
					) : (
						<AuditTrail
							entries={recentActivity}
							isLoading={activityQuery.isLoading}
							emptyMessage="Recent activity will show up here."
						/>
					)}
				</DataCard>
			</div>
		</div>
	)
}
