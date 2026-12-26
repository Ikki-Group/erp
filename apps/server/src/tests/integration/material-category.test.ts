import { loginAs } from '../helpers/auth.ts'
import { expectError, uniqueSuffix } from '../helpers/fixtures.ts'
import { GET, POST, json } from '../helpers/request.ts'
import { SEED_LOCATION_ID, SEED_USERS, SEED_WAREHOUSE_ID } from '../helpers/seed.ts'
import { describe, expect, test } from 'bun:test'

describe('material category', () => {
	// The material form resolves its selected category through this route.
	test('detail returns one category and 404 for an unknown id', async () => {
		const token = await loginAs(SEED_USERS.owner.username)
		const name = `Category ${uniqueSuffix()}`
		const created = await POST('/material/category/create', { token, body: { name } })
		expect(created.status).toBe(200)
		const { id } = (await json(created)).data

		const detail = await GET('/material/category/detail', { token, query: { id } })
		expect(detail.status).toBe(200)
		expect((await json(detail)).data).toMatchObject({ id, name })

		// material.read at the active location, as the web sends it: warehouse staff yes, cashier no.
		const warehouse = await loginAs(SEED_USERS.warehouse.username)
		const cashier = await loginAs(SEED_USERS.cashier.username)
		expect(
			(
				await GET('/material/category/detail', {
					token: warehouse,
					locationId: SEED_WAREHOUSE_ID,
					query: { id },
				})
			).status,
		).toBe(200)
		expect(
			(
				await GET('/material/category/detail', {
					token: cashier,
					locationId: SEED_LOCATION_ID,
					query: { id },
				})
			).status,
		).toBe(403)

		await expectError(
			await GET('/material/category/detail', { token, query: { id: '999999' } }),
			404,
			'MATERIAL_CATEGORY_NOT_FOUND',
		)
	})
})
