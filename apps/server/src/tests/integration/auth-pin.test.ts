import { auditLogs } from '@/db/schema/audit.ts'
import { users } from '@/db/schema/iam.ts'

import { and, db, eq } from '@/infra/database/index.ts'

import { loginAs } from '../helpers/auth.ts'
import { expectError, uniqueSuffix } from '../helpers/fixtures.ts'
import { DELETE, GET, POST, PUT, json } from '../helpers/request.ts'
import { SEED_USERS } from '../helpers/seed.ts'
import { afterAll, beforeAll, describe, expect, test } from 'bun:test'

const PASSWORD = 'password123'

async function storedPinHash(userId: number): Promise<string | null> {
	const [row] = await db.select({ pinHash: users.pinHash }).from(users).where(eq(users.id, userId))
	if (!row) throw new Error(`user ${userId} missing`)
	return row.pinHash
}

async function auditText(userId: number): Promise<string> {
	const rows = await db
		.select()
		.from(auditLogs)
		.where(and(eq(auditLogs.entity, 'user'), eq(auditLogs.entityId, userId)))
	return JSON.stringify(rows)
}

async function auditActions(userId: number): Promise<string[]> {
	const rows = await db
		.select({ action: auditLogs.action })
		.from(auditLogs)
		.where(and(eq(auditLogs.entity, 'user'), eq(auditLogs.entityId, userId)))
	return rows.map((row) => row.action)
}

describe('cashier PIN', () => {
	const suffix = uniqueSuffix()
	const created: number[] = []
	let ownerToken: string

	/** Integration tests run concurrently, so every test gets its own role-less user. */
	async function freshUser(tag: string): Promise<{ id: number; token: string }> {
		const username = `pin-${tag}-${suffix}`
		const res = await POST('/iam/user/create', {
			token: ownerToken,
			body: { username, email: `${username}@example.com`, name: 'PIN Fixture', password: PASSWORD },
		})
		expect(res.status).toBe(200)
		const id: number = (await json(res)).data.id
		created.push(id)
		return { id, token: await loginAs(username) }
	}

	async function setPin(token: string, pin: string): Promise<Response> {
		return POST('/auth/pin', { token, body: { currentPassword: PASSWORD, pin } })
	}

	beforeAll(async () => {
		ownerToken = await loginAs(SEED_USERS.owner.username)
	})

	afterAll(async () => {
		for (const id of created) {
			await DELETE('/iam/user/deactivate', { token: ownerToken, query: { id: String(id) } })
		}
	})

	/** Setting a PIN needs the account password (any session, no role) and stores bcrypt cost 10. */
	test('sets own PIN with the current password and stores only a bcrypt hash', async () => {
		const { id, token } = await freshUser('set')

		const before = await json(await GET('/auth/me', { token }))
		expect(before.data.user.hasPin).toBe(false)

		expect(
			(await POST('/auth/pin', { body: { currentPassword: PASSWORD, pin: '482915' } })).status,
		).toBe(401)
		const wrong = await POST('/auth/pin', {
			token,
			body: { currentPassword: 'not-the-password', pin: '482915' },
		})
		await expectError(wrong, 400, 'INVALID_CURRENT_PASSWORD')
		expect(await storedPinHash(id)).toBeNull()

		const set = await setPin(token, '482915')
		const setText = await set.text()
		expect(set.status).toBe(200)
		expect(JSON.parse(setText).data).toEqual({ id })

		const hash = await storedPinHash(id)
		expect(hash).toMatch(/^\$2b\$10\$/u)
		expect(await Bun.password.verify('482915', hash!)).toBe(true)
		expect(setText).not.toContain('482915')
		expect(setText).not.toContain(hash!)
		expect(await auditActions(id)).toContain('set-pin')

		const meText = await (await GET('/auth/me', { token })).text()
		expect(JSON.parse(meText).data.user.hasPin).toBe(true)
		expect(meText).not.toContain(hash!)

		const detailText = await (
			await GET('/iam/user/detail', { token: ownerToken, query: { id: String(id) } })
		).text()
		expect(JSON.parse(detailText).data.hasPin).toBe(true)
		expect(detailText).not.toContain(hash!)
	})

	/** Changing replaces the hash; the old PIN no longer verifies. Audit holds neither PIN nor hash. */
	test('changes own PIN and audits without the PIN or its hash', async () => {
		const { id, token } = await freshUser('change')
		expect((await setPin(token, '135790')).status).toBe(200)
		const firstHash = await storedPinHash(id)

		expect((await setPin(token, '246802')).status).toBe(200)
		const hash = await storedPinHash(id)
		expect(hash).not.toBe(firstHash)
		expect(await Bun.password.verify('246802', hash!)).toBe(true)
		expect(await Bun.password.verify('135790', hash!)).toBe(false)

		expect(await auditActions(id)).toEqual(expect.arrayContaining(['set-pin', 'change-pin']))
		const audit = await auditText(id)
		for (const secret of ['135790', '246802', hash!, firstHash!]) {
			expect(audit).not.toContain(secret)
		}
	})

	/** Only exactly six ASCII digits pass the trust boundary; the 422 echoes neither PIN nor password. */
	test('rejects a PIN that is not exactly six digits', async () => {
		const { id, token } = await freshUser('format')
		for (const pin of ['12345', '1234567', '12345a', ' 123456', '١٢٣٤٥٦', '']) {
			const res = await setPin(token, pin)
			const text = await res.text()
			expect({ pin, status: res.status }).toEqual({ pin, status: 422 })
			expect(JSON.parse(text).error.code).toBe('VALIDATION_ERROR')
			if (pin) expect(text).not.toContain(pin)
			expect(text).not.toContain(PASSWORD)
		}
		const numeric = await POST('/auth/pin', {
			token,
			body: { currentPassword: PASSWORD, pin: 123456 },
		})
		expect(numeric.status).toBe(422)
		expect(await storedPinHash(id)).toBeNull()
	})

	/** Owner reset clears the PIN; the user can set a new one afterwards. */
	test('owner reset clears the PIN', async () => {
		const { id, token } = await freshUser('reset')
		expect((await setPin(token, '975310')).status).toBe(200)
		expect(await storedPinHash(id)).not.toBeNull()

		const reset = await PUT('/iam/user/reset-pin', { token: ownerToken, body: { id } })
		expect(reset.status).toBe(200)
		expect((await json(reset)).data).toEqual({ id })
		expect(await storedPinHash(id)).toBeNull()
		expect(await auditActions(id)).toContain('reset-pin')
		expect(await auditText(id)).not.toContain('975310')

		const detail = await json(
			await GET('/iam/user/detail', { token: ownerToken, query: { id: String(id) } }),
		)
		expect(detail.data.hasPin).toBe(false)

		expect((await setPin(token, '864200')).status).toBe(200)
		expect(await storedPinHash(id)).not.toBeNull()
	})

	/** Resetting someone else's PIN needs iam.update; a cashier or manager gets 403. */
	test('non-owner reset is forbidden and leaves the PIN', async () => {
		const { id, token } = await freshUser('forbidden')
		expect((await setPin(token, '192837')).status).toBe(200)
		const before = await storedPinHash(id)

		for (const username of [SEED_USERS.cashier.username, SEED_USERS.multiLocation.username]) {
			const res = await PUT('/iam/user/reset-pin', { token: await loginAs(username), body: { id } })
			await expectError(res, 403, 'PERMISSION_DENIED')
		}
		await expectError(
			await PUT('/iam/user/reset-pin', { token, body: { id } }),
			403,
			'PERMISSION_DENIED',
		)
		expect(await storedPinHash(id)).toBe(before)

		const missing = await PUT('/iam/user/reset-pin', {
			token: ownerToken,
			body: { id: 2_000_000_000 },
		})
		await expectError(missing, 404, 'USER_NOT_FOUND')
	})
})

describe('seed PINs', () => {
	/** Each seed user has a distinct PIN so the tablet can be tried locally (docs/server/06). */
	test('seed users carry distinct bcrypt PIN hashes', async () => {
		const seedPins: Record<string, string> = {
			owner: '100001',
			manager: '200002',
			cashier: '300003',
			warehouse: '400004',
			'multi-location': '500005',
		}
		for (const [username, pin] of Object.entries(seedPins)) {
			const [row] = await db
				.select({ pinHash: users.pinHash })
				.from(users)
				.where(eq(users.username, username))
			expect(row?.pinHash).toMatch(/^\$2b\$10\$/u)
			expect({ username, ok: await Bun.password.verify(pin, row!.pinHash!) }).toEqual({
				username,
				ok: true,
			})
		}
	})
})
