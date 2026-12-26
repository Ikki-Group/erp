import { expect, it } from 'vitest'

import { StockStatusEnum } from '@/features/inventory/dto/index.ts'

import { STOCK_STATUS_CONFIG, STOCK_STATUS_TABS, stockStatusFilter } from './stock-table'

it('labels every server stock status', () => {
	expect(STOCK_STATUS_CONFIG).toEqual({
		ok: { label: 'In stock', variant: 'success' },
		low: { label: 'Low stock', variant: 'warning' },
		out: { label: 'Out of stock', variant: 'destructive' },
		negative: { label: 'Negative stock', variant: 'destructive' },
	})
})

it('maps each status tab to its list filter', () => {
	expect(STOCK_STATUS_TABS.map((tab) => tab.label)).toEqual([
		'All',
		'In stock',
		'Low stock',
		'Out of stock',
		'Negative stock',
	])
	expect(stockStatusFilter('all')).toBeUndefined()
	expect(stockStatusFilter('bogus')).toBeUndefined()
	for (const status of StockStatusEnum.options) expect(stockStatusFilter(status)).toBe(status)
})
