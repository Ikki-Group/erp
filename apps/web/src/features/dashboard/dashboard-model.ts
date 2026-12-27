import type { AuditLogDto } from '@/features/audit/dto/index.ts'

/** Where an attention item opens: a list route with the filter already applied. */
export type AttentionLink =
	| { to: '/inventory/stock'; status: 'low' | 'out' | 'negative' }
	| { to: '/inventory/receiving'; status: 'draft' }
	| { to: '/inventory/transfers'; status: 'in_transit' }
	| { to: '/inventory/opname'; status: 'draft' }

export interface AttentionItem {
	key: string
	label: string
	/** One line saying what to do or where it sits. */
	detail: string
	count: number
	/** `destructive` is for things already wrong (out of stock); `warning` for work waiting. */
	tone: 'warning' | 'destructive' | 'info'
	link: AttentionLink
}

type LoadState = 'loading' | 'error' | 'ready'

export interface SalesModel {
	state: LoadState
	ordersToday: number
	/** 0 dp decimal string, never a JS number (ADR-0017). */
	revenueToday: string
	ordersYesterday: number | null
	revenueYesterday: string | null
	days: readonly { date: string; orders: number; revenue: string }[]
	totals: { orders: number; revenue: string }
	/** Percent change of revenue against the previous period, 1 dp string, or null. */
	revenueChange: string | null
	period: { from: string; to: string }
	previousPeriod: { from: string; to: string }
}

export interface SiteSales {
	id: number
	name: string
	type: 'store' | 'warehouse'
	orders: number
	revenue: string
}

export interface DashboardModel {
	locationLabel: string
	isConsolidated: boolean
	businessDate: Date
	firstName?: string
	/** `null` when the user may not read sales. */
	sales: SalesModel | null
	/** `null` when the user holds none of the permissions behind the queue. */
	attention: { state: LoadState; items: readonly AttentionItem[] } | null
	/** Per-location figures; shown only when the scope covers more than one location. */
	sites: readonly SiteSales[] | null
	activity: { state: LoadState; entries: readonly AuditLogDto[] } | null
}

export interface AttentionCounts {
	lowStock: number
	/** Balances at zero and below zero; the overview reports them, list fallbacks do not. */
	outOfStock?: number
	negativeStock?: number
	draftReceivings: number
	transfersInTransit: number
	openStockCounts: number
}
export interface AttentionAccess {
	stock: boolean
	receiving: boolean
	transfer: boolean
	opname: boolean
}

/**
 * The queue: one row per kind of work that is waiting, only for permissions the
 * user holds, only when the count is above zero. `affectedLocations` words the
 * detail in All locations mode, where the list itself needs a location first.
 */
export function buildAttentionItems(input: {
	counts: AttentionCounts
	access: AttentionAccess
	isConsolidated: boolean
	affectedLocations?: Partial<Record<keyof AttentionCounts, number>>
}): AttentionItem[] {
	const { counts, access, isConsolidated, affectedLocations = {} } = input
	const detail = (key: keyof AttentionCounts, here: string) => {
		if (!isConsolidated) return here
		const n = affectedLocations[key]
		return n === undefined
			? 'Pick a location to open the list.'
			: `${n} ${n === 1 ? 'location' : 'locations'}. Pick one to open the list.`
	}
	const items: AttentionItem[] = []
	const { negativeStock = 0, outOfStock = 0 } = counts
	if (access.stock && negativeStock > 0) {
		items.push({
			key: 'negative-stock',
			label: negativeStock === 1 ? 'Material below zero' : 'Materials below zero',
			detail: detail('negativeStock', 'Sold past the stock; receive or count it'),
			count: negativeStock,
			tone: 'destructive',
			link: { to: '/inventory/stock', status: 'negative' },
		})
	}
	if (access.stock && outOfStock > 0) {
		items.push({
			key: 'out-of-stock',
			label: outOfStock === 1 ? 'Material out of stock' : 'Materials out of stock',
			detail: detail('outOfStock', 'Receive or transfer stock in'),
			count: outOfStock,
			tone: 'destructive',
			link: { to: '/inventory/stock', status: 'out' },
		})
	}
	if (access.stock && counts.lowStock > 0) {
		items.push({
			key: 'low-stock',
			label: counts.lowStock === 1 ? 'Material below minimum' : 'Materials below minimum',
			detail: detail('lowStock', 'Reorder or receive stock'),
			count: counts.lowStock,
			tone: 'warning',
			link: { to: '/inventory/stock', status: 'low' },
		})
	}
	if (access.receiving && counts.draftReceivings > 0) {
		items.push({
			key: 'draft-receipts',
			label: counts.draftReceivings === 1 ? 'Draft goods receipt' : 'Draft goods receipts',
			detail: detail('draftReceivings', 'Review and confirm to add the stock'),
			count: counts.draftReceivings,
			tone: 'warning',
			link: { to: '/inventory/receiving', status: 'draft' },
		})
	}
	if (access.transfer && counts.transfersInTransit > 0) {
		items.push({
			key: 'transfers',
			label: counts.transfersInTransit === 1 ? 'Transfer in transit' : 'Transfers in transit',
			detail: detail('transfersInTransit', 'Confirm receipt when the goods arrive'),
			count: counts.transfersInTransit,
			tone: 'info',
			link: { to: '/inventory/transfers', status: 'in_transit' },
		})
	}
	if (access.opname && counts.openStockCounts > 0) {
		items.push({
			key: 'stock-counts',
			label: counts.openStockCounts === 1 ? 'Stock count in progress' : 'Stock counts in progress',
			detail: detail('openStockCounts', 'Finish counting and complete it'),
			count: counts.openStockCounts,
			tone: 'info',
			link: { to: '/inventory/opname', status: 'draft' },
		})
	}
	return items
}
