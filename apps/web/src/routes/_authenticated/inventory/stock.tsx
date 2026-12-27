import { useCallback, useState } from 'react'

import { useQuery } from '@tanstack/react-query'
import { createFileRoute, useNavigate } from '@tanstack/react-router'

import {
	AlertTriangleIcon,
	ArrowLeftIcon,
	BoxesIcon,
	CircleMinusIcon,
	HistoryIcon,
	PackageIcon,
	PackageXIcon,
	WalletIcon,
} from 'lucide-react'
import { z } from 'zod'

import { EmptyState, KpiStrip, KpiTile, PageHeader } from '@/components/ikki'
import { CurrencyDisplay } from '@/components/shared/currency-display'
import { LocationRequiredPage } from '@/components/shared/location-required-page.tsx'
import { PageTabs, pageTabPanelId } from '@/components/shared/page-tabs'
import type { PageTab } from '@/components/shared/page-tabs'

import { Button } from '@/components/ui/button'

import { stockSummary } from '@/features/inventory/api.ts'
import { MovementHistory } from '@/features/inventory/components/movement-history.tsx'
import { StockTable } from '@/features/inventory/components/stock-table.tsx'
import { StockStatusEnum } from '@/features/inventory/dto/index.ts'
import type { StockBalanceDto } from '@/features/inventory/dto/index.ts'

import { useLocationContext } from '@/providers/location-provider.tsx'

const stockSearchSchema = z.object({
	/** Balance status tab; shareable so a link can open the filtered list. */
	status: StockStatusEnum.optional().catch(undefined),
})

export const Route = createFileRoute('/_authenticated/inventory/stock')({
	staticData: { anyOf: ['stock.read'] },
	validateSearch: stockSearchSchema,
	component: StockPage,
})

// ─── Tabs ───

const TABS: PageTab[] = [
	{ id: 'balances', label: 'Stock balances', icon: <BoxesIcon className="size-3.5" /> },
	{ id: 'movements', label: 'Movement history', icon: <HistoryIcon className="size-3.5" /> },
]

// ─── Page ───

function StockPage() {
	const { activeLocation } = useLocationContext()
	const { status } = Route.useSearch()
	const navigate = useNavigate({ from: Route.fullPath })
	const [activeTab, setActiveTab] = useState('balances')
	const [selectedMaterial, setSelectedMaterial] = useState<StockBalanceDto | null>(null)

	const locationId = activeLocation?.id ?? 0
	const summaryQuery = useQuery(
		stockSummary.queryOptions({ locationId }, { enabled: locationId > 0 }),
	)
	const summary = summaryQuery.data?.data

	const handleRowClick = useCallback((balance: StockBalanceDto) => {
		setSelectedMaterial(balance)
		setActiveTab('movements')
	}, [])

	const handleTabChange = useCallback((tabId: string) => {
		setActiveTab(tabId)
		if (tabId === 'balances') {
			setSelectedMaterial(null)
		}
	}, [])

	const handleStatusChange = useCallback(
		(next: StockStatusEnum | undefined) => {
			handleTabChange('balances')
			void navigate({ search: { status: next } })
		},
		[handleTabChange, navigate],
	)

	if (!activeLocation) {
		return (
			<LocationRequiredPage
				title="Stock"
				description="View stock balances and movement history."
				message="Select a location to view stock."
				icon={<PackageIcon />}
			/>
		)
	}

	return (
		<div className="space-y-6">
			<PageHeader title="Stock" description={`Stock balances at ${activeLocation.name}`} />

			<KpiStrip>
				<KpiTile
					label="Stock value"
					value={summary ? <CurrencyDisplay value={summary.stockValue} /> : '—'}
					icon={<WalletIcon className="size-4" />}
					description="At cost, positive balances"
					isLoading={summaryQuery.isLoading}
					isError={summaryQuery.isError}
					onRetry={() => void summaryQuery.refetch()}
				/>
				<KpiTile
					label="Low stock"
					value={summary?.counts.low ?? 0}
					icon={<AlertTriangleIcon className="size-4" />}
					description="Below minimum"
					tone={summary?.counts.low ? 'warning' : 'default'}
					isLoading={summaryQuery.isLoading}
					isError={summaryQuery.isError}
					onRetry={() => void summaryQuery.refetch()}
					onClick={() => handleStatusChange('low')}
				/>
				<KpiTile
					label="Out of stock"
					value={summary?.counts.out ?? 0}
					icon={<PackageXIcon className="size-4" />}
					description="Zero on hand"
					tone={summary?.counts.out ? 'destructive' : 'default'}
					isLoading={summaryQuery.isLoading}
					isError={summaryQuery.isError}
					onRetry={() => void summaryQuery.refetch()}
					onClick={() => handleStatusChange('out')}
				/>
				<KpiTile
					label="Negative stock"
					value={summary?.counts.negative ?? 0}
					icon={<CircleMinusIcon className="size-4" />}
					description="Below zero, needs a stock count"
					tone={summary?.counts.negative ? 'destructive' : 'default'}
					isLoading={summaryQuery.isLoading}
					isError={summaryQuery.isError}
					onRetry={() => void summaryQuery.refetch()}
					onClick={() => handleStatusChange('negative')}
				/>
			</KpiStrip>

			<PageTabs tabs={TABS} activeTab={activeTab} onTabChange={handleTabChange} />

			<div role="tabpanel" id={pageTabPanelId(activeTab)} aria-labelledby={`tab-${activeTab}`}>
				{activeTab === 'balances' && (
					<StockTable
						locationId={activeLocation.id}
						status={status}
						onStatusChange={handleStatusChange}
						onRowClick={handleRowClick}
					/>
				)}

				{activeTab === 'movements' && selectedMaterial && (
					<div className="space-y-3">
						<div className="flex items-center gap-3">
							<Button size="sm" variant="ghost" onClick={() => handleTabChange('balances')}>
								<ArrowLeftIcon />
								Back
							</Button>
							<p className="text-sm text-muted-foreground">
								Movement history —{' '}
								<span className="font-medium text-foreground">
									{selectedMaterial.materialName}
								</span>{' '}
								({selectedMaterial.materialCode})
							</p>
						</div>
						<MovementHistory
							materialId={selectedMaterial.materialId}
							locationId={activeLocation.id}
						/>
					</div>
				)}

				{activeTab === 'movements' && !selectedMaterial && (
					<EmptyState
						title="Select a material"
						description="Click a row in the stock table to view its movement history."
						icon={<HistoryIcon className="size-5" />}
					/>
				)}
			</div>
		</div>
	)
}
