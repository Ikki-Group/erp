// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'

import type { OrderDetailDto } from '@/features/pos/dto/index.ts'

import { OrderReceipt } from './order-receipt'

const order = (overrides: Partial<OrderDetailDto>): OrderDetailDto => ({
	id: 1,
	orderNo: 'T01-000001',
	locationId: 1,
	tableId: 5,
	shiftId: 1,
	type: 'dine_in',
	status: 'open',
	subtotal: '50000',
	discountAmount: '0',
	taxAmount: '5500',
	total: '55500',
	voucherId: null,
	voucherCode: null,
	source: 'pos',
	externalRef: null,
	notes: null,
	orderedAt: '2026-12-31T02:00:00.000Z',
	completedAt: null,
	flags: [],
	flagsReviewedAt: null,
	flagsReviewedBy: null,
	createdAt: new Date('2026-12-31T02:00:00.000Z'),
	updatedAt: new Date('2026-12-31T02:00:00.000Z'),
	createdBy: null,
	updatedBy: null,
	lines: [],
	payments: [],
	device: { id: 9, code: 'T01', revoked: false },
	...overrides,
})

const reason = 'Open on tablet T01. Revoke the tablet to take it over.'

afterEach(cleanup)

it("says a live tablet's open order is changed on the tablet", () => {
	render(<OrderReceipt open onOpenChange={() => {}} order={order({})} locationName="Store" />)
	expect(screen.getByText(reason)).toBeTruthy()
})

it.each([
	['a revoked tablet', { device: { id: 9, code: 'T01', revoked: true } }],
	['a completed tablet order', { status: 'completed' as const }],
	['a web order', { device: null }],
])('says nothing for %s', (_, overrides) => {
	render(
		<OrderReceipt open onOpenChange={() => {}} order={order(overrides)} locationName="Store" />,
	)
	expect(screen.queryByText(reason)).toBeNull()
})

it('marks a voided line instead of charging it', () => {
	const line = {
		orderId: 1,
		quantity: '1.000000',
		modifiers: [],
		modifierTotal: '0',
		discountAmount: '0',
		notes: null,
	}
	render(
		<OrderReceipt
			open
			onOpenChange={() => {}}
			order={order({
				status: 'completed',
				lines: [
					{
						...line,
						id: 1,
						menuItemId: 8,
						menuItemName: 'Special fried rice',
						unitPrice: '35000',
						lineTotal: '35000',
						status: 'active',
					},
					{
						...line,
						id: 2,
						menuItemId: 7,
						menuItemName: 'Croissant',
						unitPrice: '18000',
						lineTotal: '18000',
						status: 'voided',
					},
				],
			})}
			locationName="Store"
		/>,
	)
	expect(screen.getByText('Void')).toBeTruthy()
	expect(screen.queryByText('Rp 18.000')).toBeNull()
	expect(screen.getAllByText('Rp 35.000')).not.toHaveLength(0)
})
