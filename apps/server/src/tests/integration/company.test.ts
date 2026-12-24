import { loginAs } from '../helpers/auth.ts'
import { GET, PUT, json } from '../helpers/request.ts'
import { SEED_USERS } from '../helpers/seed.ts'
import { describe, expect, test } from 'bun:test'

describe('company', () => {
	test('owner can read company settings', async () => {
		const response = await GET('/company/settings', {
			token: await loginAs(SEED_USERS.owner.username),
		})

		expect(response.status).toBe(200)
		const body = await json(response)
		expect(body.success).toBe(true)
		expect(body.data.name).toBe('Kedai Kopi Nusantara')
		expect(body.data.taxRate).toBe('11.00')
	})

	test('cashier cannot update company settings', async () => {
		const response = await PUT('/company/settings', {
			token: await loginAs(SEED_USERS.cashier.username),
			body: {
				id: 1,
				name: 'Unauthorized update',
				address: null,
				phone: null,
				email: null,
				taxId: null,
				taxRate: '11.00',
				currencyCode: 'IDR',
				currencySymbol: 'Rp',
				logoUrl: null,
				receiptFooter: null,
			},
		})

		expect(response.status).toBe(403)
		expect(await json(response)).toMatchObject({
			success: false,
			error: { code: 'PERMISSION_DENIED' },
		})
	})
	test('update stamps updatedBy and updatedAt with the acting user', async () => {
		const token = await loginAs(SEED_USERS.owner.username)
		const me = await json<{ data: { user: { id: number } } }>(await GET('/auth/me', { token }))
		const read = async () =>
			(await json(await GET('/company/settings', { token }))).data as {
				updatedBy: number | null
				updatedAt: string
				[key: string]: unknown
			}
		const before = await read()
		await new Promise((resolve) => setTimeout(resolve, 20))
		const { createdAt: _c, createdBy: _cb, updatedAt: _u, updatedBy: _ub, ...fields } = before
		const response = await PUT('/company/settings', { token, body: fields })
		expect(response.status).toBe(200)
		const after = await read()
		expect(after.updatedBy).toBe(me.data.user.id)
		expect(new Date(after.updatedAt).getTime()).toBeGreaterThan(
			new Date(before.updatedAt).getTime(),
		)
	})
})
