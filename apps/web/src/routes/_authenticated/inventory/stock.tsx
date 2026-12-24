import { useCallback, useState } from 'react'

import { createFileRoute } from '@tanstack/react-router'

import { ArrowLeftIcon, BoxesIcon, HistoryIcon, PackageIcon } from 'lucide-react'

import { EmptyState } from '@/components/shared/empty-state'
import { LocationRequiredPage } from '@/components/shared/location-required-page.tsx'
import { PageHeader } from '@/components/shared/page-header'
import { PageTabs, pageTabPanelId } from '@/components/shared/page-tabs'
import type { PageTab } from '@/components/shared/page-tabs'

import { Button } from '@/components/ui/button'

import { MovementHistory } from '@/features/inventory/components/movement-history.tsx'
import { StockTable } from '@/features/inventory/components/stock-table.tsx'
import type { StockBalanceDto } from '@/features/inventory/dto/index.ts'

import { useLocationContext } from '@/providers/location-provider.tsx'

export const Route = createFileRoute('/_authenticated/inventory/stock')({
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
	const [activeTab, setActiveTab] = useState('balances')
	const [selectedMaterial, setSelectedMaterial] = useState<StockBalanceDto | null>(null)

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

			<PageTabs tabs={TABS} activeTab={activeTab} onTabChange={handleTabChange} />

			<div role="tabpanel" id={pageTabPanelId(activeTab)} aria-labelledby={`tab-${activeTab}`}>
				{activeTab === 'balances' && (
					<StockTable locationId={activeLocation.id} onRowClick={handleRowClick} />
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
