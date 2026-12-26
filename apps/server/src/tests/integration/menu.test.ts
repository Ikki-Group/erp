import { loginAs } from '../helpers/auth.ts'
import { createLocation, expectError, uniqueSuffix } from '../helpers/fixtures.ts'
import { GET, POST, json } from '../helpers/request.ts'
import { SEED_LOCATION_ID, SEED_USERS } from '../helpers/seed.ts'
import { describe, expect, test } from 'bun:test'

describe('menu', () => {
	test('category name is unique per location, not globally', async () => {
		const token = await loginAs(SEED_USERS.owner.username)
		const storeA = await createLocation(token, 'store')
		const storeB = await createLocation(token, 'store')
		const name = `Kategori ${uniqueSuffix()}`

		const first = await POST('/menu/category/create', {
			token,
			body: { locationId: storeA, name, sortOrder: 0 },
		})
		expect(first.status).toBe(200)

		const second = await POST('/menu/category/create', {
			token,
			body: { locationId: storeB, name, sortOrder: 0 },
		})
		expect(second.status).toBe(200)

		const duplicate = await POST('/menu/category/create', {
			token,
			body: { locationId: storeA, name, sortOrder: 0 },
		})
		await expectError(duplicate, 409, 'MENU_CATEGORY_NAME_EXISTS')
	})

	test('modifier group name is unique per location, not globally', async () => {
		const token = await loginAs(SEED_USERS.owner.username)
		const storeA = await createLocation(token, 'store')
		const storeB = await createLocation(token, 'store')
		const name = `Grup ${uniqueSuffix()}`

		for (const locationId of [storeA, storeB]) {
			const created = await POST('/menu/modifier/create', {
				token,
				body: { locationId, name, options: [{ name: 'Panas' }] },
			})
			expect(created.status).toBe(200)
		}

		const duplicate = await POST('/menu/modifier/create', {
			token,
			body: { locationId: storeA, name, options: [{ name: 'Panas' }] },
		})
		await expectError(duplicate, 409, 'MODIFIER_GROUP_NAME_EXISTS')
	})

	// ─── Availability (sold out) ───

	async function createItem(
		token: string,
		locationId: number,
	): Promise<{ id: number; sku: string }> {
		const sku = `SO-${uniqueSuffix()}`
		const res = await POST('/menu/item/create', {
			token,
			body: { locationId, sku, name: `Sold Out ${sku}`, basePrice: '15000' },
		})
		expect(res.status).toBe(200)
		return { id: (await json(res)).data.id as number, sku }
	}

	async function soldOutState(token: string, item: { id: number; sku: string }) {
		const list = await GET('/menu/item/list', {
			token,
			locationId: SEED_LOCATION_ID,
			query: { locationId: String(SEED_LOCATION_ID), q: item.sku },
		})
		const detail = await GET('/menu/item/detail', {
			token,
			locationId: SEED_LOCATION_ID,
			query: { id: String(item.id) },
		})
		const rows = (await json<{ data: Array<{ id: number; isSoldOut: boolean }> }>(list)).data
		return {
			list: rows.find((row) => row.id === item.id)?.isSoldOut,
			detail: (await json<{ data: { isSoldOut: boolean } }>(detail)).data.isSoldOut,
		}
	}

	test('cashier marks a store item sold out and available again', async () => {
		const owner = await loginAs(SEED_USERS.owner.username)
		const cashier = await loginAs(SEED_USERS.cashier.username)
		const item = await createItem(owner, SEED_LOCATION_ID)
		expect(await soldOutState(cashier, item)).toEqual({ list: false, detail: false })

		for (const isSoldOut of [true, false]) {
			const res = await POST('/menu/item/availability', {
				token: cashier,
				locationId: SEED_LOCATION_ID,
				body: { id: item.id, isSoldOut },
			})
			expect(res.status).toBe(200)
			expect(await soldOutState(cashier, item)).toEqual({ list: isSoldOut, detail: isSoldOut })
		}
	})

	test('availability needs item.availability at the item location', async () => {
		const owner = await loginAs(SEED_USERS.owner.username)
		const cashier = await loginAs(SEED_USERS.cashier.username)
		const warehouse = await loginAs(SEED_USERS.warehouse.username)
		const otherStore = await createLocation(owner, 'store')
		const foreign = await createItem(owner, otherStore)
		const local = await createItem(owner, SEED_LOCATION_ID)

		const elsewhere = await POST('/menu/item/availability', {
			token: cashier,
			locationId: SEED_LOCATION_ID,
			body: { id: foreign.id, isSoldOut: true },
		})
		expect(elsewhere.status).toBe(403)

		const noPermission = await POST('/menu/item/availability', {
			token: warehouse,
			body: { id: local.id, isSoldOut: true },
		})
		expect(noPermission.status).toBe(403)
	})
})
