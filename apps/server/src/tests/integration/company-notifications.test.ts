import { materials } from '@/db/schema/material.ts'

import { db, eq } from '@/infra/database/index.ts'

import { loginAs } from '../helpers/auth.ts'
import {
	SEED_SUPPLIER_ID,
	createAssignedMaterial,
	createLocation,
	receiveStock,
	uomIds,
} from '../helpers/fixtures.ts'
import { GET, POST, json } from '../helpers/request.ts'
import { SEED_USERS, SEED_WAREHOUSE_ID } from '../helpers/seed.ts'
import { describe, expect, test } from 'bun:test'

interface Item {
	kind: string
	locationId: number
	locationName: string
	count: number
}

async function notifications(token: string, query: Record<string, string> = {}): Promise<Item[]> {
	const response = await GET('/company/notifications', { token, query })
	expect(response.status).toBe(200)
	return (await json(response)).data.items
}

const countOf = (items: Item[], kind: string, locationId: number) =>
	items.find((i) => i.kind === kind && i.locationId === locationId)?.count ?? 0

describe('company notifications', () => {
	test('a draft receiving shows for whoever may confirm it there', async () => {
		const owner = await loginAs(SEED_USERS.owner.username)
		const locationId = await createLocation(owner, 'warehouse')
		const uomId = (await uomIds(owner)).kg
		const materialId = await createAssignedMaterial(owner, {
			baseUomId: uomId,
			locationIds: [locationId],
		})
		const created = await POST('/inventory/receiving/create', {
			token: owner,
			body: {
				locationId,
				supplierId: SEED_SUPPLIER_ID,
				lines: [{ materialId, qty: '1', unitCost: '1000', uomId }],
			},
		})
		expect(created.status).toBe(200)

		const ownerItems = await notifications(owner)
		expect(ownerItems.find((i) => i.locationId === locationId)).toMatchObject({
			kind: 'draft_receiving',
			count: 1,
		})
		for (const item of ownerItems) expect(item.count).toBeGreaterThan(0)

		const narrowed = await notifications(owner, { locationId: String(locationId) })
		expect(narrowed).toEqual([
			expect.objectContaining({ kind: 'draft_receiving', locationId, count: 1 }),
		])

		const cashier = await loginAs(SEED_USERS.cashier.username)
		expect((await notifications(cashier)).some((i) => i.locationId === locationId)).toBe(false)
		expect(await notifications(cashier, { locationId: String(locationId) })).toEqual([])
	})

	test('a low-stock balance shows for the warehouse user at the warehouse only', async () => {
		const owner = await loginAs(SEED_USERS.owner.username)
		const warehouse = await loginAs(SEED_USERS.warehouse.username)
		const before = countOf(await notifications(warehouse), 'low_stock', SEED_WAREHOUSE_ID)

		const uomId = (await uomIds(owner)).kg
		const materialId = await createAssignedMaterial(owner, {
			baseUomId: uomId,
			locationIds: [SEED_WAREHOUSE_ID],
		})
		await receiveStock(owner, {
			locationId: SEED_WAREHOUSE_ID,
			materialId,
			uomId,
			qty: '1',
			unitCost: '1000',
		})
		await db.update(materials).set({ minStock: '10' }).where(eq(materials.id, materialId))

		const items = await notifications(warehouse)
		expect(countOf(items, 'low_stock', SEED_WAREHOUSE_ID)).toBe(before + 1)
		expect(items.every((i) => i.locationId === SEED_WAREHOUSE_ID)).toBe(true)
		// The warehouse role cannot close other cashiers' shifts.
		expect(items.some((i) => i.kind === 'stale_shift')).toBe(false)
	})
})
