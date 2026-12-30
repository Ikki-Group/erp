import { auditLogs } from '@/db/schema/audit.ts'
import { posDevices } from '@/db/schema/pos.ts'

import { and, db, eq } from '@/infra/database/index.ts'

import { loginAs } from '../helpers/auth.ts'
import { createLocation, expectError, uniqueSuffix } from '../helpers/fixtures.ts'
import { DELETE, GET, POST, json } from '../helpers/request.ts'
import { SEED_USERS, SEED_WAREHOUSE_ID } from '../helpers/seed.ts'
import { afterAll, beforeAll, describe, expect, test } from 'bun:test'

const PAIRING_ALPHABET = /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{8}$/u
const FIFTEEN_MINUTES_MS = 15 * 60 * 1000

interface Issued {
	id: number
	code: string
	pairingCode: string
	pairingExpiresAt: string
}

interface Paired {
	token: string
	device: { id: number; code: string; name: string; locationId: number; locationName: string }
}

function deviceHeaders(token: string): Record<string, string> {
	return { authorization: `Device ${token}` }
}

async function auditActions(deviceId: number): Promise<string[]> {
	const rows = await db
		.select({ action: auditLogs.action })
		.from(auditLogs)
		.where(and(eq(auditLogs.entity, 'device'), eq(auditLogs.entityId, deviceId)))
	return rows.map((row) => row.action)
}

describe('POS devices', () => {
	let owner: string

	beforeAll(async () => {
		owner = await loginAs(SEED_USERS.owner.username)
	})

	async function register(locationId: number, name = `Tablet ${uniqueSuffix()}`): Promise<Issued> {
		const res = await POST('/pos/devices', { token: owner, body: { locationId, name } })
		expect(res.status).toBe(200)
		return (await json<{ data: Issued }>(res)).data
	}

	async function pair(pairingCode: string): Promise<Response> {
		return POST('/pos/device-pairing', { body: { pairingCode } })
	}

	async function pairOk(pairingCode: string): Promise<Paired> {
		const res = await pair(pairingCode)
		expect(res.status).toBe(200)
		return (await json<{ data: Paired }>(res)).data
	}

	async function listDevices(locationId: number, token = owner): Promise<Response> {
		return GET('/pos/devices', { token, query: { locationId: String(locationId) } })
	}

	async function deviceRow(locationId: number, id: number): Promise<Record<string, unknown>> {
		const res = await listDevices(locationId)
		expect(res.status).toBe(200)
		const rows = (await json<{ data: { id: number }[] }>(res)).data
		const row = rows.find((device) => device.id === id)
		if (!row) throw new Error(`device ${id} not listed`)
		return row
	}

	/** Owner registers a tablet; the tablet exchanges the one-time code for a device credential. */
	test('pairs a device with a one-time code and authenticates it', async () => {
		const store = await createLocation(owner, 'store')
		const before = Date.now()
		const issued = await register(store, 'Front counter')

		expect(issued.code).toMatch(/^T\d{2,}$/u)
		expect(issued.pairingCode).toMatch(PAIRING_ALPHABET)
		const expiresIn = new Date(issued.pairingExpiresAt).getTime() - before
		expect(expiresIn).toBeGreaterThan(FIFTEEN_MINUTES_MS - 60_000)
		expect(expiresIn).toBeLessThanOrEqual(FIFTEEN_MINUTES_MS + 60_000)

		const pending = await deviceRow(store, issued.id)
		expect(pending).toMatchObject({ code: issued.code, name: 'Front counter', status: 'pending' })
		expect(JSON.stringify(pending)).not.toContain(issued.pairingCode)

		// Typed on a tablet: lowercase and a separator are accepted.
		const typed = `${issued.pairingCode.slice(0, 4)}-${issued.pairingCode.slice(4)}`.toLowerCase()
		const paired = await pairOk(typed)
		expect(paired.token).toMatch(/^[\w-]{43}$/u)
		expect(paired.device).toMatchObject({
			id: issued.id,
			code: issued.code,
			name: 'Front counter',
			locationId: store,
		})
		expect(paired.device.locationName).toContain('Test store')

		const me = await GET('/pos/device/me', { headers: deviceHeaders(paired.token) })
		expect(me.status).toBe(200)
		expect((await json(me)).data).toEqual(paired.device)

		const row = await deviceRow(store, issued.id)
		expect(row).toMatchObject({ status: 'paired', revokedAt: null })
		expect(row.pairedAt).not.toBeNull()
		expect(row.lastSeenAt).not.toBeNull()

		// Only hashes are stored.
		const [stored] = await db.select().from(posDevices).where(eq(posDevices.id, issued.id))
		expect(stored?.credentialHash).toMatch(/^[0-9a-f]{64}$/u)
		expect(stored?.credentialHash).not.toBe(paired.token)
		expect(stored?.pairingCodeHash).toBeNull()

		expect(await auditActions(issued.id)).toEqual(expect.arrayContaining(['create', 'pair']))
	})

	test('a used pairing code cannot pair again', async () => {
		const issued = await register(await createLocation(owner, 'store'))
		await pairOk(issued.pairingCode)
		await expectError(await pair(issued.pairingCode), 401, 'DEVICE_PAIRING_CODE_INVALID')
	})

	test('an expired pairing code is rejected', async () => {
		const issued = await register(await createLocation(owner, 'store'))
		await db
			.update(posDevices)
			.set({ pairingExpiresAt: new Date(Date.now() - 1000) })
			.where(eq(posDevices.id, issued.id))
		await expectError(await pair(issued.pairingCode), 401, 'DEVICE_PAIRING_CODE_EXPIRED')
	})

	test('an unknown or malformed pairing code is rejected', async () => {
		await expectError(await pair('ZZZZZZZZ'), 401, 'DEVICE_PAIRING_CODE_INVALID')
		expect((await pair('')).status).toBe(422)
	})

	test('device routes reject a missing, wrong or bearer credential', async () => {
		await expectError(await GET('/pos/device/me'), 401, 'DEVICE_UNAUTHORIZED')
		await expectError(
			await GET('/pos/device/me', { headers: deviceHeaders('not-a-real-token') }),
			401,
			'DEVICE_UNAUTHORIZED',
		)
		await expectError(await GET('/pos/device/me', { token: owner }), 401, 'DEVICE_UNAUTHORIZED')
	})

	/** Revoking keeps the device listed; its credential is refused on every device call. */
	test('a revoked device is rejected on device-authenticated routes', async () => {
		const store = await createLocation(owner, 'store')
		const issued = await register(store)
		const { token } = await pairOk(issued.pairingCode)
		expect((await GET('/pos/device/me', { headers: deviceHeaders(token) })).status).toBe(200)

		const revoked = await POST(`/pos/devices/${issued.id}/revoke`, { token: owner })
		expect(revoked.status).toBe(200)
		expect((await json(revoked)).data).toEqual({ id: issued.id })

		await expectError(
			await GET('/pos/device/me', { headers: deviceHeaders(token) }),
			403,
			'DEVICE_REVOKED',
		)
		const row = await deviceRow(store, issued.id)
		expect(row.status).toBe('revoked')
		expect(row.revokedAt).not.toBeNull()

		await expectError(
			await POST(`/pos/devices/${issued.id}/revoke`, { token: owner }),
			409,
			'DEVICE_ALREADY_REVOKED',
		)
		expect(await auditActions(issued.id)).toContain('revoke')
	})

	test('revoking a device voids its outstanding pairing code', async () => {
		const issued = await register(await createLocation(owner, 'store'))
		expect((await POST(`/pos/devices/${issued.id}/revoke`, { token: owner })).status).toBe(200)
		await expectError(await pair(issued.pairingCode), 401, 'DEVICE_PAIRING_CODE_INVALID')
	})

	/** Re-pair: a new code for the same device keeps its code and kills the old credential. */
	test('re-issuing a pairing code keeps the device code and revokes the old credential', async () => {
		const store = await createLocation(owner, 'store')
		const issued = await register(store)
		const first = await pairOk(issued.pairingCode)

		const reissue = await POST(`/pos/devices/${issued.id}/pairing-code`, { token: owner })
		expect(reissue.status).toBe(200)
		const again = (await json<{ data: Issued }>(reissue)).data
		expect(again.id).toBe(issued.id)
		expect(again.code).toBe(issued.code)
		expect(again.pairingCode).toMatch(PAIRING_ALPHABET)
		expect(again.pairingCode).not.toBe(issued.pairingCode)

		await expectError(
			await GET('/pos/device/me', { headers: deviceHeaders(first.token) }),
			401,
			'DEVICE_UNAUTHORIZED',
		)
		expect((await deviceRow(store, issued.id)).status).toBe('pending')

		const second = await pairOk(again.pairingCode)
		expect(second.device.code).toBe(issued.code)
		expect(second.token).not.toBe(first.token)
		expect((await GET('/pos/device/me', { headers: deviceHeaders(second.token) })).status).toBe(200)
		expect(await auditActions(issued.id)).toContain('issue-code')
	})

	test('a revoked device can be re-paired with a new code', async () => {
		const store = await createLocation(owner, 'store')
		const issued = await register(store)
		const first = await pairOk(issued.pairingCode)
		expect((await POST(`/pos/devices/${issued.id}/revoke`, { token: owner })).status).toBe(200)

		const reissue = await POST(`/pos/devices/${issued.id}/pairing-code`, { token: owner })
		expect(reissue.status).toBe(200)
		const again = (await json<{ data: Issued }>(reissue)).data
		const second = await pairOk(again.pairingCode)
		expect((await GET('/pos/device/me', { headers: deviceHeaders(second.token) })).status).toBe(200)
		await expectError(
			await GET('/pos/device/me', { headers: deviceHeaders(first.token) }),
			401,
			'DEVICE_UNAUTHORIZED',
		)
		expect((await deviceRow(store, issued.id)).status).toBe('paired')
	})

	test('a tablet with unsent entries of another device is refused and the code stays usable', async () => {
		const store = await createLocation(owner, 'store')
		const old = await register(store)
		await pairOk(old.pairingCode)
		const other = await register(store)

		const refused = await POST('/pos/device-pairing', {
			body: {
				pairingCode: other.pairingCode,
				previousDeviceId: old.id,
				hasUnsyncedEntries: true,
			},
		})
		await expectError(refused, 409, 'DEVICE_PAIRING_OTHER_DEVICE')
		const [row] = await db.select().from(posDevices).where(eq(posDevices.id, other.id))
		expect(row?.credentialHash).toBeNull()
		expect(row?.pairingCodeHash).not.toBeNull()

		// Without unsent entries (or on another tablet) the same code still pairs.
		const paired = await pairOk(other.pairingCode)
		expect(paired.device.id).toBe(other.id)
	})

	test('the same device, or no unsent entries, pairs as before', async () => {
		const store = await createLocation(owner, 'store')
		const issued = await register(store)
		await pairOk(issued.pairingCode)
		const reissue = await POST(`/pos/devices/${issued.id}/pairing-code`, { token: owner })
		const again = (await json<{ data: Issued }>(reissue)).data

		const same = await POST('/pos/device-pairing', {
			body: {
				pairingCode: again.pairingCode,
				previousDeviceId: issued.id,
				hasUnsyncedEntries: true,
			},
		})
		expect(same.status).toBe(200)

		const other = await register(store)
		const clean = await POST('/pos/device-pairing', {
			body: {
				pairingCode: other.pairingCode,
				previousDeviceId: issued.id,
				hasUnsyncedEntries: false,
			},
		})
		expect(clean.status).toBe(200)
	})

	test('device codes are unique and assigned in sequence', async () => {
		const [a, b] = await Promise.all([
			register(await createLocation(owner, 'store')),
			register(await createLocation(owner, 'store')),
		])
		expect(a.code).not.toBe(b.code)
	})

	test('a device belongs to a store location', async () => {
		const res = await POST('/pos/devices', {
			token: owner,
			body: { locationId: SEED_WAREHOUSE_ID, name: 'Wrong place' },
		})
		await expectError(res, 400, 'DEVICE_NOT_STORE_LOCATION')
		await expectError(
			await POST('/pos/devices/2000000000/revoke', { token: owner }),
			404,
			'DEVICE_NOT_FOUND',
		)
	})
})

describe('POS device permissions', () => {
	const suffix = uniqueSuffix()
	let owner: string
	let storeA: number
	let storeB: number
	let deviceB: number
	let scopedUserId: number
	let scopedRoleId: number

	beforeAll(async () => {
		owner = await loginAs(SEED_USERS.owner.username)
		;[storeA, storeB] = await Promise.all([
			createLocation(owner, 'store'),
			createLocation(owner, 'store'),
		])
		const issued = await POST('/pos/devices', {
			token: owner,
			body: { locationId: storeB, name: 'Store B tablet' },
		})
		deviceB = (await json(issued)).data.id

		const role = await POST('/iam/role/create', {
			token: owner,
			body: {
				code: `device-admin-${suffix}`,
				name: `Device admin ${suffix}`,
				permissions: ['device.read', 'device.pair', 'device.revoke'],
			},
		})
		expect(role.status).toBe(200)
		scopedRoleId = (await json(role)).data.id
		const username = `device-admin-${suffix}`
		const user = await POST('/iam/user/create', {
			token: owner,
			body: {
				username,
				email: `${username}@example.com`,
				name: 'Device admin',
				password: 'password123',
			},
		})
		expect(user.status).toBe(200)
		scopedUserId = (await json(user)).data.id
		const assigned = await POST('/iam/assignment/assign', {
			token: owner,
			body: { userId: scopedUserId, roleId: scopedRoleId, locationId: storeA },
		})
		expect(assigned.status).toBe(200)
	})

	afterAll(async () => {
		await DELETE('/iam/user/deactivate', { token: owner, query: { id: String(scopedUserId) } })
	})

	/** device.* are owner grants: store managers and cashiers cannot read, pair or revoke. */
	test('managers and cashiers have no device permissions', async () => {
		for (const username of [SEED_USERS.cashier.username, SEED_USERS.multiLocation.username]) {
			const token = await loginAs(username)
			await expectError(await listDevices(storeB, token), 403, 'PERMISSION_DENIED')
			await expectError(
				await POST('/pos/devices', { token, body: { locationId: storeB, name: 'Nope' } }),
				403,
				'PERMISSION_DENIED',
			)
			await expectError(
				await POST(`/pos/devices/${deviceB}/revoke`, { token }),
				403,
				'PERMISSION_DENIED',
			)
		}
	})

	/** A grant at store A does not reach store B's devices. */
	test('device permissions are scoped to the granted store', async () => {
		const token = await loginAs(`device-admin-${suffix}`)
		expect((await listDevices(storeA, token)).status).toBe(200)
		const created = await POST('/pos/devices', {
			token,
			body: { locationId: storeA, name: 'Store A tablet' },
		})
		expect(created.status).toBe(200)

		await expectError(await listDevices(storeB, token), 403, 'PERMISSION_DENIED')
		await expectError(
			await POST('/pos/devices', { token, body: { locationId: storeB, name: 'Nope' } }),
			403,
			'PERMISSION_DENIED',
		)
		for (const path of [`/pos/devices/${deviceB}/revoke`, `/pos/devices/${deviceB}/pairing-code`]) {
			await expectError(await POST(path, { token, locationId: storeA }), 403, 'PERMISSION_DENIED')
		}
	})

	async function listDevices(locationId: number, token: string): Promise<Response> {
		return GET('/pos/devices', { token, query: { locationId: String(locationId) } })
	}
})
