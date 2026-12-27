import { useState } from 'react'

import { useQuery } from '@tanstack/react-query'
import { createFileRoute, Link } from '@tanstack/react-router'

import { parseISO } from 'date-fns'
import { ShoppingCartIcon } from 'lucide-react'

import { usePermissionCheck } from '@/components/shared/permission-gate.tsx'

import { Button } from '@/components/ui/button'

import { auditResource } from '@/features/audit/api.ts'
import { companyOverview, companyTrends } from '@/features/company/api.ts'
import { buildAttentionItems, type DashboardModel } from '@/features/dashboard/dashboard-model.ts'
import { DashboardView } from '@/features/dashboard/dashboard-view.tsx'
import {
	opnameResource,
	receivingResource,
	stockBalanceList,
	transferResource,
} from '@/features/inventory/api.ts'

import { useAuth } from '@/providers/auth-provider.tsx'
import { useLocationContext } from '@/providers/location-provider.tsx'
export const Route = createFileRoute('/_authenticated/')({
	staticData: { public: true },
	component: DashboardPage,
})

function DashboardPage() {
	const [today] = useState(() => new Date())
	const { access, user } = useAuth()
	const { activeLocation, isConsolidated } = useLocationContext()
	const locationId = activeLocation?.id
	const scopeLabel = isConsolidated ? 'All locations' : (activeLocation?.name ?? 'All locations')

	// Real-time query configuration
	const REFETCH_INTERVAL_MS = 30000 // 30 seconds
	const STALE_TIME_MS = 20000 // 20 seconds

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

	// ─── Sales trends (last 7 business days) ───
	// Without an active location the server covers every location with `order.read`;
	// with one, it needs `order.read` there, so the tiles follow the same rule.
	const atAnyLocation = (permission: string) =>
		Object.values(access).some((permissions) => permissions.includes(permission))
	const hereOrders = usePermissionCheck({ permission: 'order.read' })
	const showSales = isConsolidated ? hereOrders || atAnyLocation('order.read') : hereOrders
	const trendsQuery = useQuery({
		...companyTrends.queryOptions(isConsolidated ? {} : { locationId }),
		enabled: showSales,
		refetchInterval: REFETCH_INTERVAL_MS,
		staleTime: STALE_TIME_MS,
	})
	const trends = trendsQuery.data?.data
	const salesToday = trends?.days.at(-1)
	const salesYesterday = trends?.days.at(-2)

	// Per-location queries run only with the permission at the active location (no 403s).
	const hereStock = usePermissionCheck({ permission: 'stock.read' })
	const hereTransfer = usePermissionCheck({ permission: 'transfer.read' })
	const hereOpname = usePermissionCheck({ permission: 'opname.read' })
	const hereReceiving = usePermissionCheck({ permission: 'receiving.read' })
	const canAudit = usePermissionCheck({ permission: 'audit.read' })

	// ─── Low stock at the active location (server filter, same rule as the Stock page Low tab) ───
	const stockQuery = useQuery({
		...stockBalanceList.queryOptions({
			page: 1,
			limit: 1,
			locationId: locationId!,
			status: 'low',
		}),
		enabled: locationId !== undefined && hereStock,
		refetchInterval: REFETCH_INTERVAL_MS,
		staleTime: STALE_TIME_MS,
	})
	const lowStockListCount = stockQuery.data?.meta?.total

	// ─── Transfers in transit (either direction) at the active location ───
	const transfersQuery = useQuery({
		...transferResource.list.queryOptions({
			page: 1,
			limit: 6,
			locationId: locationId!,
			status: 'in_transit',
		}),
		enabled: locationId !== undefined && hereTransfer,
		refetchInterval: REFETCH_INTERVAL_MS,
		staleTime: STALE_TIME_MS,
	})
	const inTransitCount = transfersQuery.data?.meta?.total

	// ─── Active stock counts (draft opnames) at the active location ───
	const opnameQuery = useQuery({
		...opnameResource.list.queryOptions({
			page: 1,
			limit: 1,
			locationId: locationId!,
			status: 'draft',
		}),
		enabled: locationId !== undefined && hereOpname,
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
		enabled: locationId !== undefined && hereReceiving,
		refetchInterval: REFETCH_INTERVAL_MS,
		staleTime: STALE_TIME_MS,
	})
	const draftReceivingCount = receivingQuery.data?.meta?.total

	// ─── Recent activity (audit log — works consolidated) ───
	const activityQuery = useQuery({
		...auditResource.list.queryOptions({ page: 1, limit: 6 }),
		enabled: canAudit,
		refetchInterval: REFETCH_INTERVAL_MS,
		staleTime: STALE_TIME_MS,
	})
	const recentActivity = activityQuery.data?.data ?? []

	// Prefer the overview aggregate; fall back to the list-page totals while the
	// call is loading or when the caller lacks `company.read`.
	const hasOverview = scopedSites.length > 0 || (canReadOverview && overviewQuery.isSuccess)
	const lowStockCount = hasOverview ? sumSites((site) => site.stock.low) : (lowStockListCount ?? 0)
	// Out and negative balances come from the overview only.
	const outOfStockCount = hasOverview ? sumSites((site) => site.stock.out) : 0
	const negativeStockCount = hasOverview ? sumSites((site) => site.stock.negative) : 0
	const transfersInTransitCount = hasOverview
		? sumSites((site) => site.transfersInTransit)
		: (inTransitCount ?? 0)
	const openOpnameCount = hasOverview
		? sumSites((site) => site.openOpnames)
		: (activeOpnameCount ?? 0)
	const draftReceivingCountTotal = hasOverview
		? sumSites((site) => site.draftReceivings)
		: (draftReceivingCount ?? 0)

	// Each section renders only for users who hold its permission. The queries
	// above run only with the permission at the active location; tiles are gated below.
	// The KPI tiles count across locations, so a permission held at any location
	// shows them, including in All locations mode.
	// Summary tiles count every location the user can read; the per-location
	// detail cards query the active location, so they need permission there.
	const canStock = hereStock || atAnyLocation('stock.read')
	const canTransfer = hereTransfer || atAnyLocation('transfer.read')
	const canOpname = hereOpname || atAnyLocation('opname.read')
	const canReceiving = hereReceiving || atAnyLocation('receiving.read')
	const canCreateOrder = usePermissionCheck({ permission: 'order.create' })
	const overviewSites = overviewQuery.data?.data?.sites ?? []
	const businessDate = overviewQuery.data?.data?.businessDate
		? parseISO(overviewQuery.data.data.businessDate)
		: today

	const attentionAccess = {
		stock: canStock,
		receiving: canReceiving,
		transfer: canTransfer,
		opname: canOpname,
	}
	const hasAnyAttentionAccess = Object.values(attentionAccess).some(Boolean)
	const attentionLoading =
		overviewQuery.isLoading ||
		(!hasOverview &&
			(stockQuery.isLoading ||
				transfersQuery.isLoading ||
				opnameQuery.isLoading ||
				receivingQuery.isLoading))
	// At a location a list total stands in for a failed overview. A kind the user may see
	// without its list running here has only the overview, so a failed overview is an
	// error for it, never a silent 0.
	const listRuns = (here: boolean) => locationId !== undefined && here
	const overviewOnly =
		(canStock && !listRuns(hereStock)) ||
		(canTransfer && !listRuns(hereTransfer)) ||
		(canOpname && !listRuns(hereOpname)) ||
		(canReceiving && !listRuns(hereReceiving))
	const attentionError =
		!hasOverview &&
		(stockQuery.isError ||
			transfersQuery.isError ||
			opnameQuery.isError ||
			receivingQuery.isError ||
			(overviewQuery.isError && overviewOnly))
	const affected = (pick: (site: (typeof scopedSites)[number]) => number) =>
		scopedSites.filter((site) => pick(site) > 0).length
	const attentionItems = buildAttentionItems({
		counts: {
			lowStock: lowStockCount,
			outOfStock: outOfStockCount,
			negativeStock: negativeStockCount,
			draftReceivings: draftReceivingCountTotal,
			transfersInTransit: transfersInTransitCount,
			openStockCounts: openOpnameCount,
		},
		access: attentionAccess,
		isConsolidated,
		affectedLocations: hasOverview
			? {
					lowStock: affected((site) => site.stock.low),
					outOfStock: affected((site) => site.stock.out),
					negativeStock: affected((site) => site.stock.negative),
					draftReceivings: affected((site) => site.draftReceivings),
					transfersInTransit: affected((site) => site.transfersInTransit),
					openStockCounts: affected((site) => site.openOpnames),
				}
			: undefined,
	})

	const model: DashboardModel = {
		locationLabel: scopeLabel,
		isConsolidated,
		businessDate,
		firstName: user?.name?.split(' ')[0],
		sales: showSales
			? {
					state: trendsQuery.isLoading ? 'loading' : trendsQuery.isError ? 'error' : 'ready',
					ordersToday: salesToday?.orders ?? 0,
					revenueToday: salesToday?.revenue ?? '0',
					ordersYesterday: salesYesterday?.orders ?? null,
					revenueYesterday: salesYesterday?.revenue ?? null,
					days: trends?.days ?? [],
					totals: trends?.totals ?? { orders: 0, revenue: '0' },
					revenueChange: trends?.change.revenue ?? null,
					period: { from: trends?.from ?? '', to: trends?.to ?? '' },
					previousPeriod: {
						from: trends?.previous.from ?? '',
						to: trends?.previous.to ?? '',
					},
				}
			: null,
		attention: hasAnyAttentionAccess
			? {
					state: attentionError ? 'error' : attentionLoading ? 'loading' : 'ready',
					items: attentionItems,
				}
			: null,
		sites:
			isConsolidated && canReadOverview && overviewSites.length > 0
				? overviewSites.map((site) => ({
						id: site.id,
						name: site.name,
						type: site.type,
						orders: site.salesToday.orders,
						revenue: site.salesToday.revenue,
					}))
				: null,
		activity: canAudit
			? {
					state: activityQuery.isLoading ? 'loading' : activityQuery.isError ? 'error' : 'ready',
					entries: recentActivity,
				}
			: null,
	}
	return (
		<DashboardView
			model={model}
			onRetrySales={() => void trendsQuery.refetch()}
			onRetryAttention={() => {
				if (canReadOverview) void overviewQuery.refetch()
				for (const query of [stockQuery, transfersQuery, opnameQuery, receivingQuery]) {
					if (query.isError) void query.refetch()
				}
			}}
			primaryAction={
				canCreateOrder && !isConsolidated ? (
					<Button nativeButton={false} render={<Link to="/pos/new-order" />}>
						<ShoppingCartIcon />
						New order
					</Button>
				) : undefined
			}
		/>
	)
}
