import { locations } from '@/db/schema/core.ts'
import { users } from '@/db/schema/iam.ts'
import { stockBalances, stockOpnames, transferRequests } from '@/db/schema/inventory.ts'
import { materials } from '@/db/schema/material.ts'
import { cashierShifts } from '@/db/schema/pos.ts'

import { and, db, eq } from '@/infra/database/index.ts'

import { loginAs } from '../helpers/auth.ts'
import {
	SEED_SUPPLIER_ID,
	createAssignedMaterial,
	createLocation,
	receiveStock,
	uniqueSuffix,
	uomIds,
} from '../helpers/fixtures.ts'
import { GET, POST, json } from '../helpers/request.ts'
import { SEED_LOCATION_ID, SEED_USERS, SEED_WAREHOUSE_ID } from '../helpers/seed.ts'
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

const DAY_MS = 24 * 60 * 60 * 1000

async function userId(username: string): Promise<number> {
	const [row] = await db.select({ id: users.id }).from(users).where(eq(users.username, username))
	if (!row) throw new Error(`Seeded user "${username}" not found`)
	return row.id
}

/** An in-transit transfer row; the numbering and shipping flow are not under test. */
async function insertInTransit(fromLocationId: number, toLocationId: number): Promise<number> {
	const [row] = await db
		.insert(transferRequests)
		.values({
			transferNo: `TRF-N-${uniqueSuffix()}`,
			fromLocationId,
			toLocationId,
			status: 'in_transit',
		})
		.returning({ id: transferRequests.id })
	return row!.id
}

async function insertDraftOpname(locationId: number): Promise<number> {
	const [row] = await db
		.insert(stockOpnames)
		.values({ opnameNo: `OPN-N-${uniqueSuffix()}`, locationId, status: 'draft' })
		.returning({ id: stockOpnames.id })
	return row!.id
}

async function insertOpenShift(locationId: number, user: number, openedAt: Date): Promise<number> {
	const [row] = await db
		.insert(cashierShifts)
		.values({ locationId, userId: user, status: 'open', openedAt })
		.returning({ id: cashierShifts.id })
	return row!.id
}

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

	test('every kind counts at its own location', async () => {
		const owner = await loginAs(SEED_USERS.owner.username)
		const locationId = await createLocation(owner, 'warehouse')
		const uomId = (await uomIds(owner)).kg
		const negativeId = await createAssignedMaterial(owner, {
			baseUomId: uomId,
			locationIds: [locationId],
		})
		const outId = await createAssignedMaterial(owner, {
			baseUomId: uomId,
			locationIds: [locationId],
		})
		for (const materialId of [negativeId, outId]) {
			await receiveStock(owner, { locationId, materialId, uomId, qty: '1', unitCost: '1000' })
		}
		const balanceOf = (materialId: number) =>
			and(eq(stockBalances.materialId, materialId), eq(stockBalances.locationId, locationId))
		await db.update(stockBalances).set({ quantity: '-1' }).where(balanceOf(negativeId))
		await db.update(stockBalances).set({ quantity: '0' }).where(balanceOf(outId))

		const warehouse = await loginAs(SEED_USERS.warehouse.username)
		const outgoingBefore = countOf(
			await notifications(warehouse),
			'transfer_incoming',
			SEED_WAREHOUSE_ID,
		)
		// Seeded warehouse counts elsewhere read transfers, so this row is removed at the end.
		const transferId = await insertInTransit(SEED_WAREHOUSE_ID, locationId)
		try {
			await insertDraftOpname(locationId)
			// Opened two days ago is stale; opened now is today's shift and not listed.
			await insertOpenShift(locationId, await userId('manager'), new Date(Date.now() - 2 * DAY_MS))
			await insertOpenShift(locationId, await userId('cashier'), new Date())

			expect(await notifications(owner, { locationId: String(locationId) })).toEqual([
				expect.objectContaining({ kind: 'negative_stock', locationId, count: 1 }),
				expect.objectContaining({ kind: 'out_of_stock', locationId, count: 1 }),
				expect.objectContaining({ kind: 'stale_shift', locationId, count: 1 }),
				expect.objectContaining({ kind: 'transfer_incoming', locationId, count: 1 }),
				expect.objectContaining({ kind: 'draft_opname', locationId, count: 1 }),
			])
			// The transfer counts at its destination, not at the warehouse it left.
			expect(countOf(await notifications(warehouse), 'transfer_incoming', SEED_WAREHOUSE_ID)).toBe(
				outgoingBefore,
			)
		} finally {
			await db.delete(transferRequests).where(eq(transferRequests.id, transferId))
		}
	})

	test('transfer, stock count and shift kinds need their permission at the location', async () => {
		const owner = await loginAs(SEED_USERS.owner.username)
		const cashier = await loginAs(SEED_USERS.cashier.username)
		const store = String(SEED_LOCATION_ID)
		const transferId = await insertInTransit(SEED_WAREHOUSE_ID, SEED_LOCATION_ID)
		const shiftId = await insertOpenShift(
			SEED_LOCATION_ID,
			await userId('manager'),
			new Date(Date.now() - 2 * DAY_MS),
		)
		// The store allows one draft stock count; reuse one another test left behind.
		const [existingOpname] = await db
			.select({ id: stockOpnames.id })
			.from(stockOpnames)
			.where(and(eq(stockOpnames.locationId, SEED_LOCATION_ID), eq(stockOpnames.status, 'draft')))
		const opnameId = existingOpname ? undefined : await insertDraftOpname(SEED_LOCATION_ID)
		try {
			const ownerKinds = (await notifications(owner, { locationId: store })).map((i) => i.kind)
			expect(ownerKinds).toEqual(
				expect.arrayContaining(['transfer_incoming', 'draft_opname', 'stale_shift']),
			)
			// The cashier reads stock at the store but cannot receive, complete or close these.
			const cashierKinds = (await notifications(cashier, { locationId: store })).map((i) => i.kind)
			for (const kind of ['transfer_incoming', 'draft_opname', 'stale_shift', 'draft_receiving']) {
				expect(cashierKinds).not.toContain(kind)
			}
		} finally {
			await db.delete(transferRequests).where(eq(transferRequests.id, transferId))
			await db.delete(cashierShifts).where(eq(cashierShifts.id, shiftId))
			if (opnameId) await db.delete(stockOpnames).where(eq(stockOpnames.id, opnameId))
		}
	})

	test('an inactive location drops out', async () => {
		const owner = await loginAs(SEED_USERS.owner.username)
		const locationId = await createLocation(owner, 'warehouse')
		await insertDraftOpname(locationId)
		expect(countOf(await notifications(owner), 'draft_opname', locationId)).toBe(1)

		await db.update(locations).set({ isActive: false }).where(eq(locations.id, locationId))
		expect((await notifications(owner)).some((i) => i.locationId === locationId)).toBe(false)
	})
})
