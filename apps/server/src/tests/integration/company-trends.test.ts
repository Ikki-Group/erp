import { orders } from '@/db/schema/pos.ts'

import { db, eq, sql } from '@/infra/database/index.ts'

import { loginAs } from '../helpers/auth.ts'
import {
	createOrderWithLines,
	createStoreFixture,
	expectError,
	payAndComplete,
} from '../helpers/fixtures.ts'
import { GET, json } from '../helpers/request.ts'
import { SEED_USERS, SEED_WAREHOUSE_ID } from '../helpers/seed.ts'
import { describe, expect, test } from 'bun:test'

interface Day {
	date: string
	orders: number
	revenue: string
}

async function trends(token: string, query: Record<string, string> = {}) {
	const response = await GET('/company/trends', { token, query })
	expect(response.status).toBe(200)
	return (await json(response)).data
}

describe('company trends', () => {
	test('defaults to the 7 business days ending today', async () => {
		const owner = await loginAs(SEED_USERS.owner.username)
		const overview = (await json(await GET('/company/overview', { token: owner }))).data
		const data = await trends(owner)
		expect(data.to).toBe(overview.businessDate)
		expect(data.days).toHaveLength(7)
		expect(data.days[0].date).toBe(data.from)
		expect(data.days.at(-1).date).toBe(data.to)
		expect(data.previous.to < data.from).toBe(true)
		for (const day of data.days as Day[]) expect(day.revenue).toMatch(/^\d+$/u)
	})

	test('a completed order raises today at its store', async () => {
		const owner = await loginAs(SEED_USERS.owner.username)
		const store = await createStoreFixture(owner, { basePrice: '25000' })
		const query = { locationId: String(store.locationId) }
		const before = await trends(owner, query)
		expect(before.days.at(-1)).toMatchObject({ orders: 0, revenue: '0' })
		expect(before.change).toEqual({ orders: null, revenue: null })

		const { orderId, total } = await createOrderWithLines(owner, {
			locationId: store.locationId,
			lines: [{ menuItemId: store.menuItemId, qty: 2 }],
		})
		await payAndComplete(owner, store.locationId, orderId)

		const after = await trends(owner, query)
		expect(after.days.at(-1)).toMatchObject({ orders: 1, revenue: String(total) })
		expect(after.totals).toEqual({ orders: 1, revenue: String(total) })
		expect(after.previous).toMatchObject({ orders: 0, revenue: '0' })
	})

	test('change is a 1 dp percent against the previous period', async () => {
		const owner = await loginAs(SEED_USERS.owner.username)
		const store = await createStoreFixture(owner, { basePrice: '10000' })
		const order = async (qty: number) => {
			const created = await createOrderWithLines(owner, {
				locationId: store.locationId,
				lines: [{ menuItemId: store.menuItemId, qty }],
			})
			await payAndComplete(owner, store.locationId, created.orderId)
			return created
		}
		const yesterday = await order(1)
		const today = await order(3)
		expect(today.total).toBe(yesterday.total * 3)
		await db
			.update(orders)
			.set({ completedAt: sql`now() - interval '1 day'` })
			.where(eq(orders.id, yesterday.orderId))

		const date = (await trends(owner)).to
		// Today alone; the previous period is yesterday alone.
		const data = await trends(owner, { locationId: String(store.locationId), from: date, to: date })
		expect(data.days).toHaveLength(1)
		expect(data.previous.from).toBe(data.previous.to)
		expect(data.previous).toMatchObject({ orders: 1, revenue: String(yesterday.total) })
		expect(data.change).toEqual({ orders: '0.0', revenue: '200.0' })
	})

	test('a named location needs order.read there', async () => {
		const cashier = await loginAs(SEED_USERS.cashier.username)
		const response = await GET('/company/trends', {
			token: cashier,
			query: { locationId: String(SEED_WAREHOUSE_ID) },
		})
		expect(response.status).toBe(403)
	})

	test('a user without order.read anywhere gets zero series', async () => {
		const warehouse = await loginAs(SEED_USERS.warehouse.username)
		const data = await trends(warehouse)
		expect(data.days).toHaveLength(7)
		expect(data.totals).toEqual({ orders: 0, revenue: '0' })
		for (const day of data.days as Day[]) expect(day).toMatchObject({ orders: 0, revenue: '0' })
	})

	test('rejects a backwards or too long range', async () => {
		const owner = await loginAs(SEED_USERS.owner.username)
		await expectError(
			await GET('/company/trends', {
				token: owner,
				query: { from: '2026-02-10', to: '2026-02-01' },
			}),
			400,
			'TRENDS_INVALID_RANGE',
		)
		await expectError(
			await GET('/company/trends', {
				token: owner,
				query: { from: '2026-01-01', to: '2026-06-01' },
			}),
			400,
			'TRENDS_INVALID_RANGE',
		)
		const exact = await trends(owner, { from: '2026-01-01', to: '2026-04-02' })
		expect(exact.days).toHaveLength(92)
	})
})
