import { loginAs } from '../helpers/auth.ts'
import { createLocation, expectError, uniqueSuffix } from '../helpers/fixtures.ts'
import { DELETE, GET, POST, PUT, json } from '../helpers/request.ts'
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
	test('modifier group edit shows on cached item and group detail', async () => {
		const token = await loginAs(SEED_USERS.owner.username)
		const item = await createItem(token, SEED_LOCATION_ID)
		const name = `Suhu ${uniqueSuffix()}`
		const created = await POST('/menu/modifier/create', {
			token,
			body: { locationId: SEED_LOCATION_ID, name, options: [{ name: 'Panas' }] },
		})
		expect(created.status).toBe(200)
		const groupId = (await json(created)).data.id as number
		const synced = await POST('/menu/item/modifiers/sync', {
			token,
			body: { menuItemId: item.id, groups: [{ groupId }] },
		})
		expect(synced.status).toBe(200)
		const optionNames = async () => {
			const itemDetail = await GET('/menu/item/detail', { token, query: { id: String(item.id) } })
			const groupDetail = await GET('/menu/modifier/detail', {
				token,
				query: { id: String(groupId) },
			})
			type Group = { id: number; options: Array<{ name: string }> }
			const group = (
				await json<{ data: { modifierGroups: Group[] } }>(itemDetail)
			).data.modifierGroups.find((g) => g.id === groupId)
			return {
				item: group?.options.map((o) => o.name),
				group: (await json<{ data: Group }>(groupDetail)).data.options.map((o) => o.name),
			}
		}
		expect(await optionNames()).toEqual({ item: ['Panas'], group: ['Panas'] })
		const updated = await PUT('/menu/modifier/update', {
			token,
			body: { id: groupId, name, options: [{ name: 'Dingin' }] },
		})
		expect(updated.status).toBe(200)
		expect(await optionNames()).toEqual({ item: ['Dingin'], group: ['Dingin'] })
	})

	test('modifier group delete clears it from the cached item detail', async () => {
		const token = await loginAs(SEED_USERS.owner.username)
		const item = await createItem(token, SEED_LOCATION_ID)
		const created = await POST('/menu/modifier/create', {
			token,
			body: {
				locationId: SEED_LOCATION_ID,
				name: `Gula ${uniqueSuffix()}`,
				options: [{ name: 'Normal' }],
			},
		})
		expect(created.status).toBe(200)
		const groupId = (await json(created)).data.id as number
		const synced = await POST('/menu/item/modifiers/sync', {
			token,
			body: { menuItemId: item.id, groups: [{ groupId }] },
		})
		expect(synced.status).toBe(200)
		const groupIds = async () => {
			const detail = await GET('/menu/item/detail', { token, query: { id: String(item.id) } })
			type Detail = { data: { modifierGroups: Array<{ id: number }> } }
			return (await json<Detail>(detail)).data.modifierGroups.map((g) => g.id)
		}
		// The first read fills the item detail cache with the group.
		expect(await groupIds()).toEqual([groupId])
		const removed = await DELETE('/menu/modifier/remove', {
			token,
			query: { id: String(groupId) },
		})
		expect(removed.status).toBe(200)
		expect(await groupIds()).toEqual([])
		const groupDetail = await GET('/menu/modifier/detail', {
			token,
			query: { id: String(groupId) },
		})
		expect(groupDetail.status).toBe(404)
	})
})
