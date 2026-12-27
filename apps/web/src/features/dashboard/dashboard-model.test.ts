import { expect, it } from 'vitest'

import { buildAttentionItems } from './dashboard-model.ts'

const counts = { lowStock: 3, draftReceivings: 1, transfersInTransit: 2, openStockCounts: 0 }
const all = { stock: true, receiving: true, transfer: true, opname: true }

it('lists only non-zero work the user may open, each linking to a filtered list', () => {
	const items = buildAttentionItems({ counts, access: all, isConsolidated: false })
	expect(items.map((item) => item.key)).toEqual(['low-stock', 'draft-receipts', 'transfers'])
	expect(items[1]?.link).toEqual({ to: '/inventory/receiving', status: 'draft' })
})

it('hides rows for permissions the user does not hold', () => {
	const items = buildAttentionItems({
		counts,
		access: { ...all, stock: false, transfer: false },
		isConsolidated: false,
	})
	expect(items.map((item) => item.key)).toEqual(['draft-receipts'])
})

it('is empty on a quiet day and names affected locations in All locations mode', () => {
	const quiet = { lowStock: 0, draftReceivings: 0, transfersInTransit: 0, openStockCounts: 0 }
	expect(buildAttentionItems({ counts: quiet, access: all, isConsolidated: false })).toEqual([])
	const [first] = buildAttentionItems({
		counts,
		access: all,
		isConsolidated: true,
		affectedLocations: { lowStock: 2 },
	})
	expect(first?.detail).toBe('2 locations. Pick one to open the list.')
})

it('puts negative and out-of-stock rows first, linked to their Stock tab', () => {
	const items = buildAttentionItems({
		counts: { ...counts, negativeStock: 1, outOfStock: 2 },
		access: all,
		isConsolidated: false,
	})
	expect(items.slice(0, 3).map((item) => [item.key, item.count, item.tone])).toEqual([
		['negative-stock', 1, 'destructive'],
		['out-of-stock', 2, 'destructive'],
		['low-stock', 3, 'warning'],
	])
	expect(items[1]?.link).toEqual({ to: '/inventory/stock', status: 'out' })
})
