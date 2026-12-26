import { stockBalances } from '@/db/schema/inventory.ts'
import { materials } from '@/db/schema/material.ts'

import { db, eq } from '@/infra/database/index.ts'

import { loginAs } from '../helpers/auth.ts'
import { createAssignedMaterial, createLocation, uomIds } from '../helpers/fixtures.ts'
import { GET, POST, json } from '../helpers/request.ts'
import {
	SEED_LOCATION_ID,
	SEED_MATERIAL_ID,
	SEED_USERS,
	SEED_WAREHOUSE_ID,
} from '../helpers/seed.ts'
import { describe, expect, test, beforeAll } from 'bun:test'

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- test assertions on untyped JSON
type Json = any

type StockMovement = {
	referenceId: number | null
	type: string
	direction: string
	quantity: string
}

/**
 * Stock integration tests via the receiving flow.
 *
 * NOTE: Integration tests run concurrently (bunfig concurrentTestGlob).
 * Each test is self-contained — verifies by reference ID, not absolute qty.
 */
describe('inventory/stock', () => {
	let token: string

	const SEED_SUPPLIER_ID = 1
	const SEED_UOM_ID = 1

	beforeAll(async () => {
		token = await loginAs(SEED_USERS.owner.username)
	})

	// ─── Receiving → Stock Movement ───

	test('receiving creates stock inbound and updates balance', async () => {
		// Create receiving (draft)
		const createRes = await POST('/inventory/receiving/create', {
			token,
			body: {
				locationId: SEED_LOCATION_ID,
				supplierId: SEED_SUPPLIER_ID,
				notes: 'Test receiving',
				lines: [
					{
						materialId: SEED_MATERIAL_ID,
						qty: '7.000000',
						unitCost: '5000.0000',
						uomId: SEED_UOM_ID,
					},
				],
			},
		})
		expect(createRes.status).toBe(200)
		const createBody: Json = await createRes.json()
		const receivingId = createBody.data.id
		expect(receivingId).toBeGreaterThan(0)

		// Confirm receiving → triggers stock inbound
		const confirmRes = await POST('/inventory/receiving/confirm', {
			token,
			body: { receivingId },
		})
		expect(confirmRes.status).toBe(200)

		// Verify balance exists and is positive
		const afterRes = await GET('/inventory/stock/balance', {
			token,
			query: {
				materialId: String(SEED_MATERIAL_ID),
				locationId: String(SEED_LOCATION_ID),
			},
		})
		expect(afterRes.status).toBe(200)
		const afterBody: Json = await afterRes.json()
		expect(Number(afterBody.data.quantity)).toBeGreaterThan(0)
		expect(Number(afterBody.data.costPrice)).toBeGreaterThan(0)

		// Verify our specific movement was recorded
		const movRes = await GET('/inventory/stock/movements', {
			token,
			query: {
				materialId: String(SEED_MATERIAL_ID),
				locationId: String(SEED_LOCATION_ID),
				page: '1',
				limit: '100',
			},
		})
		expect(movRes.status).toBe(200)
		const movBody: Json = await movRes.json()
		const ourMovement = (movBody.data as StockMovement[]).find((m) => m.referenceId === receivingId)
		if (!ourMovement) throw new Error('Expected receiving stock movement')
		expect(ourMovement.direction).toBe('in')
		expect(Number(ourMovement.quantity)).toBe(7)
	})

	// ─── Weighted Average Cost ───

	test('receiving updates weighted avg cost correctly', async () => {
		// Get current balance
		const beforeRes = await GET('/inventory/stock/balance', {
			token,
			query: {
				materialId: String(SEED_MATERIAL_ID),
				locationId: String(SEED_LOCATION_ID),
			},
		})
		const before: Json = await beforeRes.json()
		const oldQty = Number(before.data.quantity)
		const oldCost = Number(before.data.costPrice)

		// Create + confirm a receiving with a different cost
		const inQty = 5
		const inCost = 8000
		const createRes = await POST('/inventory/receiving/create', {
			token,
			body: {
				locationId: SEED_LOCATION_ID,
				supplierId: SEED_SUPPLIER_ID,
				lines: [
					{
						materialId: SEED_MATERIAL_ID,
						qty: `${inQty}.000000`,
						unitCost: `${inCost}.0000`,
						uomId: SEED_UOM_ID,
					},
				],
			},
		})
		const createBody: Json = await createRes.json()
		await POST('/inventory/receiving/confirm', {
			token,
			body: { receivingId: createBody.data.id },
		})

		// Check new balance
		const afterRes = await GET('/inventory/stock/balance', {
			token,
			query: {
				materialId: String(SEED_MATERIAL_ID),
				locationId: String(SEED_LOCATION_ID),
			},
		})
		const after: Json = await afterRes.json()
		const newQty = Number(after.data.quantity)
		const newCost = Number(after.data.costPrice)

		// Qty should have increased (at least by inQty, potentially more from concurrency)
		expect(newQty - oldQty).toBeGreaterThanOrEqual(inQty)

		// Cost should be weighted average formula applied
		// Since concurrent tests may interfere, just verify cost is between old and new
		if (inCost > oldCost) {
			expect(newCost).toBeGreaterThanOrEqual(oldCost)
			expect(newCost).toBeLessThanOrEqual(inCost)
		} else {
			expect(newCost).toBeLessThanOrEqual(oldCost)
			expect(newCost).toBeGreaterThanOrEqual(inCost)
		}
	})

	// ─── Stock Movement Records ───

	test('stock movements are recorded', async () => {
		const createRes = await POST('/inventory/receiving/create', {
			token,
			body: {
				locationId: SEED_LOCATION_ID,
				supplierId: SEED_SUPPLIER_ID,
				lines: [
					{
						materialId: SEED_MATERIAL_ID,
						qty: '3.000000',
						unitCost: '6000.0000',
						uomId: SEED_UOM_ID,
					},
				],
			},
		})
		const createBody: Json = await createRes.json()
		const receivingId = createBody.data.id
		const confirmRes = await POST('/inventory/receiving/confirm', {
			token,
			body: { receivingId },
		})
		expect(confirmRes.status).toBe(200)

		const res = await GET('/inventory/stock/movements', {
			token,
			query: {
				materialId: String(SEED_MATERIAL_ID),
				locationId: String(SEED_LOCATION_ID),
				type: 'purchase_receipt',
				page: '1',
				limit: '50',
			},
		})
		expect(res.status).toBe(200)
		const body: Json = await res.json()
		const movement = (body.data as StockMovement[]).find((m) => m.referenceId === receivingId)
		if (!movement) throw new Error('Expected receiving stock movement')
		expect(movement.type).toBe('purchase_receipt')
		expect(movement.direction).toBe('in')
		expect(Number(movement.quantity)).toBe(3)
	})

	// ─── Read Endpoints ───

	test('balance list by location', async () => {
		const res = await GET('/inventory/stock/list', {
			token,
			query: {
				locationId: String(SEED_LOCATION_ID),
				page: '1',
				limit: '10',
			},
		})
		expect(res.status).toBe(200)

		const body: Json = await res.json()
		expect(body.data.length).toBeGreaterThanOrEqual(1)
		expect(body.meta).toBeDefined()
	})

	test('balance for non-existent material returns error', async () => {
		const res = await GET('/inventory/stock/balance', {
			token,
			query: {
				materialId: '99999',
				locationId: String(SEED_LOCATION_ID),
			},
		})
		expect(res.status).toBeGreaterThanOrEqual(400)
	})

	test('movements without auth rejects', async () => {
		const res = await GET('/inventory/stock/movements', {
			query: {
				materialId: String(SEED_MATERIAL_ID),
				locationId: String(SEED_LOCATION_ID),
				page: '1',
				limit: '10',
			},
		})
		expect(res.status).toBeGreaterThanOrEqual(400)
	})

	// ─── Status and Summary ───

	test('balances carry a status, filter by it and roll up into the summary', async () => {
		const locationId = await createLocation(token, 'warehouse')
		const { kg } = await uomIds(token)
		// [quantity, costPrice, minStock, expected status]
		const cases = [
			['-2.000000', '1000.0000', null, 'negative'],
			['0.000000', '1000.0000', '5.000000', 'out'],
			['3.000000', '1500.5000', '5.000000', 'low'],
			['10.000000', '2000.0000', '5.000000', 'ok'],
		] as const
		const expected = new Map<number, string>()
		for (const [quantity, costPrice, minStock, status] of cases) {
			const materialId = await createAssignedMaterial(token, {
				baseUomId: kg,
				locationIds: [locationId],
			})
			await db.update(materials).set({ minStock }).where(eq(materials.id, materialId))
			await db.insert(stockBalances).values({ materialId, locationId, quantity, costPrice })
			expected.set(materialId, status)
		}

		const list = await json(
			await GET('/inventory/stock/list', {
				token,
				query: { locationId: String(locationId), page: '1', limit: '10' },
			}),
		)
		expect(list.data).toHaveLength(4)
		for (const row of list.data) expect(row.status).toBe(expected.get(row.materialId))

		const lowRes = await GET('/inventory/stock/list', {
			token,
			query: { locationId: String(locationId), status: 'low', page: '1', limit: '10' },
		})
		expect(lowRes.status).toBe(200)
		const low = await json<{ data: { status: string }[]; meta: { total: number } }>(lowRes)
		expect(low.data.map((row) => row.status)).toEqual(['low'])
		expect(low.meta.total).toBe(1)

		const summaryRes = await GET('/inventory/stock/summary', {
			token,
			query: { locationId: String(locationId) },
		})
		expect(summaryRes.status).toBe(200)
		const summary = await json(summaryRes)
		// 3 x 1500.5 + 10 x 2000 = 24501.5, HALF_UP; the negative balance adds no value.
		expect(summary.data).toEqual({
			stockValue: '24502',
			counts: { all: 4, ok: 1, low: 1, out: 1, negative: 1 },
		})
	})

	test('cashier cannot read the warehouse stock list or summary', async () => {
		const cashier = await loginAs(SEED_USERS.cashier.username)
		const query = { locationId: String(SEED_WAREHOUSE_ID) }
		const listRes = await GET('/inventory/stock/list', {
			token: cashier,
			query: { ...query, page: '1', limit: '10' },
		})
		expect(listRes.status).toBe(403)
		const summaryRes = await GET('/inventory/stock/summary', { token: cashier, query })
		expect(summaryRes.status).toBe(403)
	})
})
