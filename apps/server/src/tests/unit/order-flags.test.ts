import { Money } from '@/shared/domain/money.ts'

import { deviceOrderFlags, reviewAfterRevision } from '@/modules/pos/order/order.flags.ts'

import { describe, expect, test } from 'bun:test'

const totals = { subtotal: '50000', discountAmount: '0', taxAmount: '5500', total: '55500' }
const clean = {
	itemUnavailable: false,
	voucherInvalid: false,
	serverTotals: totals,
	deviceTotals: totals,
	paid: Money.of('55500'),
	completed: true,
	tableClash: false,
}

describe('deviceOrderFlags', () => {
	test('a clean order has no flag', () => {
		expect(deviceOrderFlags(clean)).toEqual([])
	})

	test('paying more than the server total is not short', () => {
		expect(deviceOrderFlags({ ...clean, paid: Money.of('60000') })).toEqual([])
	})

	test('payments short of the server total flag only a completed order', () => {
		expect(deviceOrderFlags({ ...clean, paid: Money.of('55499') })).toEqual(['payment_short'])
		expect(deviceOrderFlags({ ...clean, paid: Money.zero(), completed: false })).toEqual([])
	})

	test('any differing amount flags totals_mismatch', () => {
		expect(deviceOrderFlags({ ...clean, deviceTotals: { ...totals, taxAmount: '5501' } })).toEqual([
			'totals_mismatch',
		])
	})

	test('an invalid or unknown voucher flags voucher_invalid', () => {
		expect(deviceOrderFlags({ ...clean, voucherInvalid: true })).toEqual(['voucher_invalid'])
	})

	test('a table held by another open order flags table_clash', () => {
		expect(deviceOrderFlags({ ...clean, tableClash: true })).toEqual(['table_clash'])
	})

	test('flags come in the declared order', () => {
		expect(
			deviceOrderFlags({
				itemUnavailable: true,
				voucherInvalid: true,
				serverTotals: totals,
				deviceTotals: { ...totals, total: '1' },
				paid: Money.of('1'),
				completed: true,
				tableClash: true,
			}),
		).toEqual([
			'item_unavailable',
			'voucher_invalid',
			'totals_mismatch',
			'payment_short',
			'table_clash',
		])
	})
})

describe('reviewAfterRevision', () => {
	const reviewedAt = new Date('2026-12-31T10:00:00Z')
	const reviewed = {
		flags: ['totals_mismatch' as const],
		flagsReviewedAt: reviewedAt,
		flagsReviewedBy: 7,
	}

	test('the same or fewer flags keep the review', () => {
		expect(reviewAfterRevision(reviewed, ['totals_mismatch'])).toEqual(reviewed)
		expect(reviewAfterRevision(reviewed, [])).toEqual({ ...reviewed, flags: [] })
	})

	test('a flag the reviewed revision did not have reopens the review', () => {
		expect(reviewAfterRevision(reviewed, ['totals_mismatch', 'payment_short'])).toEqual({
			flags: ['totals_mismatch', 'payment_short'],
			flagsReviewedAt: null,
			flagsReviewedBy: null,
		})
	})

	test('an unreviewed order takes the new flags', () => {
		const open = { flags: [], flagsReviewedAt: null, flagsReviewedBy: null }
		expect(reviewAfterRevision(open, ['item_unavailable'])).toEqual({
			flags: ['item_unavailable'],
			flagsReviewedAt: null,
			flagsReviewedBy: null,
		})
	})
})
