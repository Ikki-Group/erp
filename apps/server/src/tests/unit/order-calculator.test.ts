import fixture from '@/modules/pos/order/calculator.fixture.json'
import { calculateLineTotal, calculateOrderTotals } from '@/modules/pos/order/order.calculator.ts'

import { describe, expect, test } from 'bun:test'

// The fixture is shared with the POS tablet's Dart calculator (ADR-0022 §4).
describe('calculateLineTotal', () => {
	for (const c of fixture.lineCases) {
		test(c.name, () => {
			expect(calculateLineTotal(c.input)).toEqual(c.expected)
		})
	}
})

describe('calculateOrderTotals', () => {
	for (const c of fixture.orderCases) {
		test(c.name, () => {
			expect(calculateOrderTotals(c.input)).toEqual(c.expected)
		})
	}
})
