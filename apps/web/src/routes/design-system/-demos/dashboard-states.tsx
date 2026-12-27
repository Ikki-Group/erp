import { useState } from 'react'

import { ShoppingCartIcon } from 'lucide-react'

import { Button } from '@/components/ui/button'

import type { AuditLogDto } from '@/features/audit/dto/index.ts'
import {
	buildAttentionItems,
	type DashboardModel,
	type SalesModel,
} from '@/features/dashboard/dashboard-model.ts'
import { DashboardView } from '@/features/dashboard/dashboard-view.tsx'

// Illustrative figures. Revenue is a 0 dp decimal string, as the server sends it.

const DATE = new Date('2026-12-24T09:00:00')
const day = (offset: number) => `2026-12-${String(24 - offset).padStart(2, '0')}`

function week(orders: number[], revenue: string[]): SalesModel['days'] {
	return orders.map((count, index) => ({
		date: day(orders.length - 1 - index),
		orders: count,
		revenue: revenue[index] ?? '0',
	}))
}

const ENTRY = (id: number, action: string, summary: string, user: string): AuditLogDto => ({
	id,
	timestamp: new Date(DATE.getTime() - id * 25 * 60_000),
	userId: id,
	userName: user,
	locationId: 1,
	module: 'inventory',
	entity: 'receiving',
	entityId: id,
	action,
	summary,
})

const QUIET_SALES: SalesModel = {
	state: 'ready',
	ordersToday: 0,
	revenueToday: '0',
	ordersYesterday: 38,
	revenueYesterday: '2840000',
	days: week(
		[41, 36, 44, 39, 47, 38, 0],
		['3120000', '2710000', '3350000', '2960000', '3580000', '2840000', '0'],
	),
	totals: { orders: 245, revenue: '18560000' },
	revenueChange: '-4.2',
	period: { from: day(6), to: day(0) },
	previousPeriod: { from: day(13), to: day(7) },
}
const NORMAL_SALES: SalesModel = {
	...QUIET_SALES,
	ordersToday: 52,
	revenueToday: '4125000',
	days: week(
		[41, 36, 44, 39, 47, 38, 52],
		['3120000', '2710000', '3350000', '2960000', '3580000', '2840000', '4125000'],
	),
	totals: { orders: 297, revenue: '22685000' },
	revenueChange: '12.5',
}

const STORE = (id: number, name: string, orders: number, revenue: string) => ({
	id,
	name,
	type: 'store' as const,
	orders,
	revenue,
})

export type DashboardScenario = 'quiet' | 'normal' | 'exceptions'

const ALL_ACCESS = { stock: true, receiving: true, transfer: true, opname: true }

export function dashboardScenario(
	scenario: DashboardScenario,
	scope: 'location' | 'all',
): DashboardModel {
	const consolidated = scope === 'all'
	const sales = scenario === 'quiet' ? QUIET_SALES : NORMAL_SALES
	const counts =
		scenario === 'quiet'
			? { lowStock: 0, draftReceivings: 0, transfersInTransit: 0, openStockCounts: 0 }
			: scenario === 'normal'
				? { lowStock: 0, draftReceivings: 1, transfersInTransit: 0, openStockCounts: 0 }
				: { lowStock: 7, draftReceivings: 4, transfersInTransit: 3, openStockCounts: 1 }
	const sites =
		scenario === 'quiet'
			? [
					STORE(1, 'Kedai Kopi Nusantara', 0, '0'),
					STORE(2, 'Kedai Kemang', 0, '0'),
					{ ...STORE(3, 'Warehouse Pusat', 0, '0'), type: 'warehouse' as const },
				]
			: [
					STORE(1, 'Kedai Kopi Nusantara', 52, '4125000'),
					STORE(2, 'Kedai Kemang', 31, '2380000'),
					{ ...STORE(3, 'Warehouse Pusat', 0, '0'), type: 'warehouse' as const },
				]
	return {
		locationLabel: consolidated ? 'All locations' : 'Kedai Kopi Nusantara',
		isConsolidated: consolidated,
		businessDate: DATE,
		firstName: 'Ana',
		sales,
		attention: {
			state: 'ready',
			items: buildAttentionItems({
				counts,
				access: ALL_ACCESS,
				isConsolidated: consolidated,
				affectedLocations: {
					lowStock: 2,
					draftReceivings: 2,
					transfersInTransit: 1,
					openStockCounts: 1,
				},
			}),
		},
		sites: consolidated ? sites : null,
		activity: {
			state: 'ready',
			entries:
				scenario === 'quiet'
					? []
					: [
							ENTRY(1, 'confirm', 'Confirmed goods receipt GR-0112', 'Siti Rahma'),
							ENTRY(2, 'create', 'Created goods receipt GR-0113', 'Budi Santoso'),
						],
		},
	}
}

const SCENARIOS: { value: DashboardScenario; label: string }[] = [
	{ value: 'quiet', label: 'Quiet day' },
	{ value: 'normal', label: 'Normal trading day' },
	{ value: 'exceptions', label: 'Multiple exceptions' },
]
type Special = 'none' | 'loading' | 'error' | 'limited'

/** Pure-view preview of the shipped dashboard; every state is illustrative. */
export function DashboardStatesDemo() {
	const [scenario, setScenario] = useState<DashboardScenario>('exceptions')
	const [scope, setScope] = useState<'location' | 'all'>('location')
	const [special, setSpecial] = useState<Special>('none')
	let model = dashboardScenario(scenario, scope)
	if (special === 'loading') {
		model = {
			...model,
			sales: { ...(model.sales as SalesModel), state: 'loading' },
			attention: { state: 'loading', items: [] },
		}
	} else if (special === 'error') {
		model = { ...model, attention: { state: 'error', items: [] } }
	} else if (special === 'limited') {
		// A cashier: sales only, no stock, receipt, transfer or audit permissions.
		model = { ...model, attention: null, sites: null, activity: null }
	}
	return (
		<div className="space-y-4">
			<div className="flex flex-wrap items-center gap-x-4 gap-y-2">
				<div role="group" aria-label="Data set" className="flex flex-wrap gap-2">
					{SCENARIOS.map((item) => (
						<Button
							key={item.value}
							size="sm"
							variant={scenario === item.value ? 'default' : 'outline'}
							aria-pressed={scenario === item.value}
							onClick={() => setScenario(item.value)}
						>
							{item.label}
						</Button>
					))}
				</div>
				<div role="group" aria-label="Scope" className="flex gap-2">
					{(['location', 'all'] as const).map((value) => (
						<Button
							key={value}
							size="sm"
							variant={scope === value ? 'secondary' : 'ghost'}
							aria-pressed={scope === value}
							onClick={() => setScope(value)}
						>
							{value === 'location' ? 'One location' : 'All locations'}
						</Button>
					))}
				</div>
				<div role="group" aria-label="State" className="flex gap-2">
					{(['none', 'loading', 'error', 'limited'] as const).map((value) => (
						<Button
							key={value}
							size="sm"
							variant={special === value ? 'secondary' : 'ghost'}
							aria-pressed={special === value}
							onClick={() => setSpecial(value)}
							className="capitalize"
						>
							{value === 'none' ? 'Loaded' : value === 'limited' ? 'Cashier (limited)' : value}
						</Button>
					))}
				</div>
			</div>
			<div className="rounded-xl border bg-background p-4 sm:p-6">
				<DashboardView
					model={model}
					primaryAction={
						scope === 'location' ? (
							<Button>
								<ShoppingCartIcon />
								New order
							</Button>
						) : undefined
					}
				/>
			</div>
		</div>
	)
}
