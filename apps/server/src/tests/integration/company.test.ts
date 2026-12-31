import { loginAs } from '../helpers/auth.ts'
import { expectError } from '../helpers/fixtures.ts'
import { GET, PUT, json } from '../helpers/request.ts'
import { SEED_USERS } from '../helpers/seed.ts'
import { describe, expect, test } from 'bun:test'

type Settings = Record<string, unknown> & { offlineWarnHours: number; offlineBlockHours: number }

/** The settings as a PUT body: the read fields without the audit stamps. */
async function settingsBody(token: string): Promise<Settings> {
	const read = await json<{ data: Settings }>(await GET('/company/settings', { token }))
	const { createdAt: _c, createdBy: _cb, updatedAt: _u, updatedBy: _ub, ...fields } = read.data
	return fields
}

describe('company', () => {
	// Serial: company settings are shared; a concurrent test changing them breaks this one.
	test.serial('owner can read company settings', async () => {
		const response = await GET('/company/settings', {
			token: await loginAs(SEED_USERS.owner.username),
		})

		expect(response.status).toBe(200)
		const body = await json(response)
		expect(body.success).toBe(true)
		expect(body.data.name).toBe('Kedai Kopi Nusantara')
		expect(body.data.taxRate).toBe('11.00')
		// Offline limits for POS tablets (ADR-0023 §10): defaults on an existing database.
		expect(body.data.offlineWarnHours).toBe(4)
		expect(body.data.offlineBlockHours).toBe(24)
	})

	// Serial: company settings are shared; a concurrent test changing them breaks this one.
	test.serial('offline limits are whole hours 1..168 with warn below block', async () => {
		const token = await loginAs(SEED_USERS.owner.username)
		const fields = await settingsBody(token)
		for (const limits of [
			{ offlineWarnHours: 0, offlineBlockHours: 24 },
			{ offlineWarnHours: 4, offlineBlockHours: 169 },
			{ offlineWarnHours: 2.5, offlineBlockHours: 24 },
			{ offlineWarnHours: '4', offlineBlockHours: 24 },
			{ offlineWarnHours: 24, offlineBlockHours: 24 },
			{ offlineWarnHours: 30, offlineBlockHours: 24 },
		]) {
			await expectError(
				await PUT('/company/settings', { token, body: { ...fields, ...limits } }),
				422,
				'VALIDATION_ERROR',
			)
		}
		expect(await settingsBody(token)).toEqual(fields)
	})

	// Serial: company settings are shared; a concurrent test changing them breaks this one.
	test.serial('owner changes the offline limits', async () => {
		const token = await loginAs(SEED_USERS.owner.username)
		const fields = await settingsBody(token)
		try {
			const response = await PUT('/company/settings', {
				token,
				body: { ...fields, offlineWarnHours: 1, offlineBlockHours: 168 },
			})
			expect(response.status).toBe(200)
			expect(await settingsBody(token)).toMatchObject({
				offlineWarnHours: 1,
				offlineBlockHours: 168,
			})
		} finally {
			// Shared settings: other tests read the defaults.
			await PUT('/company/settings', { token, body: fields })
		}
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
