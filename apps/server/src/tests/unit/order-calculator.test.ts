import fixture from '@/modules/pos/order/calculator.fixture.json'
import {
	calculateLineTotal,
	calculateOrderTotals,
	voucherDiscount,
} from '@/modules/pos/order/order.calculator.ts'
import type { DiscountInput, VoucherDiscountInput } from '@/modules/pos/order/order.calculator.ts'

import { describe, expect, test } from 'bun:test'

// The fixture is shared with the POS tablet's Dart calculator (ADR-0022 §4).
describe('calculateLineTotal', () => {
	for (const c of fixture.lineCases) {
		test(c.name, () => {
			const { discount, ...rest } = c.input as typeof c.input & { discount?: DiscountInput }
			expect(calculateLineTotal({ ...rest, discount })).toEqual(c.expected)
		})
	}
})

describe('calculateOrderTotals', () => {
	for (const c of fixture.orderCases) {
		test(c.name, () => {
			const { manualDiscount, ...rest } = c.input as typeof c.input & {
				manualDiscount?: DiscountInput
			}
			expect(calculateOrderTotals({ ...rest, manualDiscount })).toEqual(c.expected)
		})
	}
})

describe('voucherDiscount', () => {
	for (const c of fixture.voucherCases) {
		test(c.name, () => {
			const voucher = c.input.voucher as VoucherDiscountInput
			expect({ discountAmount: voucherDiscount(voucher, c.input.subtotal) }).toEqual(c.expected)
		})
	}
})
