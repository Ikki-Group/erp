import { auditLogs } from '@/db/schema/audit.ts'
import { userAssignments, users } from '@/db/schema/iam.ts'
import { cashierShifts, orders, payments } from '@/db/schema/pos.ts'

import { pool } from '@/infra/database/client.ts'
import { and, db, eq, sql } from '@/infra/database/index.ts'

import { loginAs } from '../helpers/auth.ts'
import {
	createLocation,
	createStoreStaff,
	expectError,
	pairDevice,
	uniqueSuffix,
} from '../helpers/fixtures.ts'
import { GET, POST, json } from '../helpers/request.ts'
import { SEED_PAYMENT_METHOD_ID, SEED_USERS } from '../helpers/seed.ts'
import { beforeAll, describe, expect, test } from 'bun:test'

// ─── Types ───

interface Entry {
	seq: number
	kind: string
	clientId: string
	cashierId: number
	revision: number
	payload: Record<string, unknown>
}

interface PushResult {
	results: { seq: number; status: 'applied' | 'duplicate'; serverId: number }[]
	stoppedAt?: { seq: number; code: string; message: string }
}

// ─── Helpers ───

async function pushRes(token: string, entries: Entry[]): Promise<Response> {
	return POST('/pos/sync/push', {
		headers: { authorization: `Device ${token}` },
		body: { entries },
	})
}

async function push(token: string, entries: Entry[]): Promise<PushResult> {
	const res = await pushRes(token, entries)
	const body = await json<{ data: PushResult }>(res)
	if (res.status !== 200) throw new Error(`status ${res.status}: ${JSON.stringify(body)}`)
	return body.data
}

const openedAt = '2026-12-31T01:00:00.000Z'

function openEntry(
	seq: number,
	cashierId: number,
	opts: { clientId?: string; openingCash?: string } = {},
): Entry {
	return {
		seq,
		kind: 'shift.open',
		clientId: opts.clientId ?? Bun.randomUUIDv7(),
		cashierId,
		revision: 1,
		payload: { openingCash: opts.openingCash ?? '50000', openedAt },
	}
}

function closeEntry(
	seq: number,
	cashierId: number,
	clientId: string,
	opts: { closingCash?: string; orderClientIds?: string[] } = {},
): Entry {
	return {
		seq,
		kind: 'shift.close',
		clientId,
		cashierId,
		revision: 2,
		payload: {
			closingCash: opts.closingCash ?? '80000',
			closedAt: '2026-12-31T09:00:00.000Z',
			orderClientIds: opts.orderClientIds ?? [],
		},
	}
}

async function shiftByClientId(clientId: string) {
	const [row] = await db.select().from(cashierShifts).where(eq(cashierShifts.clientId, clientId))
	return row
}

async function openShiftsOf(userId: number, locationId: number) {
	return db
		.select()
		.from(cashierShifts)
		.where(
			and(
				eq(cashierShifts.userId, userId),
				eq(cashierShifts.locationId, locationId),
				eq(cashierShifts.status, 'open'),
			),
		)
}

/** An order of `shiftId` stored with a tablet client id (until order push exists), paid in cash. */
async function storeOrder(
	locationId: number,
	shiftId: number,
	clientId: string,
	cash: string,
): Promise<void> {
	const [order] = await db
		.insert(orders)
		.values({
			orderNo: `PUSH-${uniqueSuffix()}`,
			locationId,
			shiftId,
			type: 'takeaway',
			status: 'completed',
			subtotal: cash,
			total: cash,
			clientId,
		})
		.returning({ id: orders.id })
	if (!order) throw new Error('order insert failed')
	await db
		.insert(payments)
		.values({ orderId: order.id, paymentMethodId: SEED_PAYMENT_METHOD_ID, amount: cash })
}

// ─── Tests ───

describe('POS sync push: shifts', () => {
	let owner: string
	let ownerId: number

	beforeAll(async () => {
		owner = await loginAs(SEED_USERS.owner.username)
		const [row] = await db
			.select({ id: users.id })
			.from(users)
			.where(eq(users.username, SEED_USERS.owner.username))
		if (!row) throw new Error('owner not seeded')
		ownerId = row.id
	})

	async function storeWithCashier() {
		const locationId = await createLocation(owner, 'store')
		const cashierId = await createStoreStaff(locationId, 'cashier')
		const device = await pairDevice(owner, locationId)
		return { locationId, cashierId, device }
	}

	test('shift.open is idempotent by client id and audited as the cashier', async () => {
		const { locationId, cashierId, device } = await storeWithCashier()
		const entry = openEntry(1, cashierId)

		const first = await push(device.token, [entry])
		const serverId = first.results[0]?.serverId ?? 0
		expect(first).toEqual({
			results: [{ seq: 1, status: 'applied', serverId: expect.any(Number) }],
		})

		const again = await push(device.token, [entry])
		expect(again).toEqual({ results: [{ seq: 1, status: 'duplicate', serverId }] })

		const rows = await db
			.select()
			.from(cashierShifts)
			.where(eq(cashierShifts.clientId, entry.clientId))
		expect(rows).toHaveLength(1)
		expect(rows[0]).toMatchObject({
			id: serverId,
			userId: cashierId,
			locationId,
			deviceId: device.id,
			status: 'open',
			openingCash: '50000',
			openedAt: new Date(openedAt),
		})

		const audit = await db
			.select()
			.from(auditLogs)
			.where(and(eq(auditLogs.entity, 'cashier_shift'), eq(auditLogs.entityId, serverId)))
		expect(audit.map((row) => ({ userId: row.userId, action: row.action }))).toEqual([
			{ userId: cashierId, action: 'create' },
		])
	})

	test('the same shift.open pushed twice at once stores one shift', async () => {
		const { cashierId, device } = await storeWithCashier()
		const entry = openEntry(1, cashierId)

		const [a, b] = await Promise.all([push(device.token, [entry]), push(device.token, [entry])])

		const statuses = [a.results[0]?.status, b.results[0]?.status]
		expect(statuses).toEqual(expect.arrayContaining(['applied', 'duplicate']))
		expect(a.results[0]?.serverId).toBe(b.results[0]?.serverId ?? -1)
		const rows = await db
			.select({ id: cashierShifts.id })
			.from(cashierShifts)
			.where(eq(cashierShifts.clientId, entry.clientId))
		expect(rows).toHaveLength(1)
	})

	test('one cashier holds an open shift on each of two devices', async () => {
		const { locationId, cashierId, device } = await storeWithCashier()
		const second = await pairDevice(owner, locationId)

		const onFirst = await push(device.token, [openEntry(1, cashierId)])
		const onSecond = await push(second.token, [openEntry(1, cashierId)])

		expect(onFirst.results[0]?.status).toBe('applied')
		expect(onSecond.results[0]?.status).toBe('applied')
		const open = await openShiftsOf(cashierId, locationId)
		expect(open.map((row) => row.deviceId).toSorted((a, b) => (a ?? 0) - (b ?? 0))).toEqual(
			[device.id, second.id].toSorted((a, b) => a - b),
		)
	})

	test('a second open shift on one device stops the batch; earlier entries stay', async () => {
		const { locationId, cashierId, device } = await storeWithCashier()
		const otherCashierId = await createStoreStaff(locationId, 'cashier')

		const body = await push(device.token, [
			openEntry(1, cashierId),
			openEntry(2, cashierId),
			openEntry(3, otherCashierId),
		])

		expect(body.results).toEqual([{ seq: 1, status: 'applied', serverId: expect.any(Number) }])
		expect(body.stoppedAt).toEqual({
			seq: 2,
			code: 'SHIFT_ALREADY_OPEN',
			message: expect.any(String),
		})
		expect(await openShiftsOf(cashierId, locationId)).toHaveLength(1)
		expect(await openShiftsOf(otherCashierId, locationId)).toEqual([])
	})

	test("a push that stores every entry records the device's last sync; a stopped one does not", async () => {
		const { locationId, cashierId, device } = await storeWithCashier()
		// Read as the web Devices list shows it.
		const lastSyncAt = async () => {
			const list = await json<{ data: { id: number; lastSyncAt: string | null }[] }>(
				await GET('/pos/devices', { token: owner, query: { locationId: String(locationId) } }),
			)
			const row = list.data.find((listed) => listed.id === device.id)
			return row?.lastSyncAt ? new Date(row.lastSyncAt) : null
		}
		expect(await lastSyncAt()).toBeNull()

		const entry = openEntry(1, cashierId)
		await push(device.token, [entry])
		const applied = await lastSyncAt()
		expect(applied).not.toBeNull()

		await Bun.sleep(5)
		await push(device.token, [entry])
		const duplicate = await lastSyncAt()
		expect(duplicate?.getTime()).toBeGreaterThan(applied?.getTime() ?? 0)

		await Bun.sleep(5)
		const otherCashierId = await createStoreStaff(locationId, 'cashier')
		const stopped = await push(device.token, [
			openEntry(1, otherCashierId),
			openEntry(2, cashierId),
		])
		expect(stopped.stoppedAt?.code).toBe('SHIFT_ALREADY_OPEN')
		expect(await lastSyncAt()).toEqual(duplicate)
	})

	test('web shifts stay one per cashier and ignore device shifts', async () => {
		const locationId = await createLocation(owner, 'store')
		const device = await pairDevice(owner, locationId)
		const pushed = await push(device.token, [openEntry(1, ownerId)])
		const deviceShiftId = pushed.results[0]?.serverId

		const opts = { token: owner, locationId }
		const active = await json(await GET('/pos/shift/active', opts))
		expect(active.data).toBeNull()

		const web = await POST('/pos/shift/open', { ...opts, body: { locationId, openingCash: 0 } })
		expect(web.status).toBe(200)
		const webShiftId = (await json(web)).data.id
		expect(webShiftId).not.toBe(deviceShiftId)

		const secondWeb = await POST('/pos/shift/open', {
			...opts,
			body: { locationId, openingCash: 0 },
		})
		await expectError(secondWeb, 400, 'SHIFT_ALREADY_OPEN')
		expect((await json(await GET('/pos/shift/active', opts))).data.id).toBe(webShiftId)
	})

	test('close is refused while an order of the shift is not stored', async () => {
		const { locationId, cashierId, device } = await storeWithCashier()
		const open = openEntry(1, cashierId, { openingCash: '50000' })
		const opened = await push(device.token, [open])
		const shiftId = opened.results[0]?.serverId ?? 0
		const stored = Bun.randomUUIDv7()
		const notYet = Bun.randomUUIDv7()
		await storeOrder(locationId, shiftId, stored, '25000')

		const refused = await push(device.token, [
			closeEntry(2, cashierId, open.clientId, { orderClientIds: [stored, notYet] }),
		])
		expect(refused).toEqual({
			results: [],
			stoppedAt: { seq: 2, code: 'SHIFT_ORDERS_MISSING', message: expect.any(String) },
		})
		expect((await shiftByClientId(open.clientId))?.status).toBe('open')

		const close = closeEntry(3, cashierId, open.clientId, {
			closingCash: '74000',
			orderClientIds: [stored],
		})
		const closed = await push(device.token, [close])
		expect(closed).toEqual({ results: [{ seq: 3, status: 'applied', serverId: shiftId }] })
		expect(await shiftByClientId(open.clientId)).toMatchObject({
			status: 'closed',
			closedAt: new Date('2026-12-31T09:00:00.000Z'),
			closingCash: '74000',
			// opening 50000 + stored cash payments 25000
			expectedCash: '75000',
		})

		const again = await push(device.token, [close])
		expect(again).toEqual({ results: [{ seq: 3, status: 'duplicate', serverId: shiftId }] })
	})

	test('the web refuses to close a live tablet shift; a revoked tablet shift closes there', async () => {
		const { locationId, cashierId, device } = await storeWithCashier()
		const opened = await push(device.token, [openEntry(1, cashierId, { openingCash: '50000' })])
		const shiftId = opened.results[0]?.serverId ?? 0
		const close = () =>
			POST('/pos/shift/close', {
				token: owner,
				locationId,
				body: { shiftId, closingCash: 50000 },
			})

		await expectError(await close(), 409, 'SHIFT_DEVICE_BOUND')
		const [still] = await db.select().from(cashierShifts).where(eq(cashierShifts.id, shiftId))
		expect(still?.status).toBe('open')

		// Lost tablet: once revoked, a manager closes its shift on the web.
		expect((await POST(`/pos/devices/${device.id}/revoke`, { token: owner })).status).toBe(200)
		expect((await close()).status).toBe(200)
		const [closed] = await db.select().from(cashierShifts).where(eq(cashierShifts.id, shiftId))
		expect(closed).toMatchObject({ status: 'closed', expectedCash: '50000' })
	})

	test('a web close waits for a re-pair in flight and then refuses', async () => {
		const { locationId, cashierId, device } = await storeWithCashier()
		const opened = await push(device.token, [openEntry(1, cashierId)])
		const shiftId = opened.results[0]?.serverId ?? 0
		expect((await POST(`/pos/devices/${device.id}/revoke`, { token: owner })).status).toBe(200)

		const client = await pool.connect()
		try {
			// A re-pair un-revokes the device; not committed yet.
			await client.query('BEGIN')
			await client.query('UPDATE pos_devices SET revoked_at = NULL WHERE id = $1', [device.id])
			const inFlight = POST('/pos/shift/close', {
				token: owner,
				locationId,
				body: { shiftId, closingCash: 0 },
			})
			for (let attempt = 0; ; attempt++) {
				const { rows } = await client.query<{ n: number }>(
					'select count(*)::int as n from pg_stat_activity where pg_backend_pid() = any(pg_blocking_pids(pid))',
				)
				if ((rows[0]?.n ?? 0) > 0) break
				if (attempt > 200) throw new Error('web close never waited on the device row')
				await Bun.sleep(10)
			}
			await client.query('COMMIT')
			await expectError(await inFlight, 409, 'SHIFT_DEVICE_BOUND')
		} finally {
			client.release()
		}
		const [still] = await db.select().from(cashierShifts).where(eq(cashierShifts.id, shiftId))
		expect(still?.status).toBe('open')
	})

	test('a web shift still closes on the web while the cashier has a tablet shift', async () => {
		const locationId = await createLocation(owner, 'store')
		const device = await pairDevice(owner, locationId)
		await push(device.token, [openEntry(1, ownerId)])
		const opts = { token: owner, locationId }
		const web = await json(
			await POST('/pos/shift/open', { ...opts, body: { locationId, openingCash: 0 } }),
		)

		const res = await POST('/pos/shift/close', {
			...opts,
			body: { shiftId: web.data.id, closingCash: 0 },
		})
		expect(res.status).toBe(200)
	})

	test('closing a shift the server does not know stops the batch', async () => {
		const { cashierId, device } = await storeWithCashier()
		const body = await push(device.token, [closeEntry(1, cashierId, Bun.randomUUIDv7())])
		expect(body.stoppedAt?.code).toBe('SHIFT_NOT_FOUND')
	})

	test('a revoked device is refused; entries it pushed before stay committed', async () => {
		const { cashierId, device } = await storeWithCashier()
		const open = openEntry(1, cashierId)
		await push(device.token, [open])

		expect((await POST(`/pos/devices/${device.id}/revoke`, { token: owner })).status).toBe(200)

		const res = await pushRes(device.token, [closeEntry(2, cashierId, open.clientId)])
		await expectError(res, 403, 'DEVICE_REVOKED')
		expect((await shiftByClientId(open.clientId))?.status).toBe('open')
	})

	test('a device revoked while its push is in flight stops at the next entry', async () => {
		const { cashierId, device } = await storeWithCashier()
		const open = openEntry(1, cashierId)

		const client = await pool.connect()
		try {
			await client.query('BEGIN')
			await client.query('UPDATE pos_devices SET revoked_at = now() WHERE id = $1', [device.id])
			// The push authenticates (the revoke is not committed yet), then waits on the row lock.
			const inFlight = pushRes(device.token, [open])
			for (let attempt = 0; ; attempt++) {
				const { rows } = await client.query<{ n: number }>(
					'select count(*)::int as n from pg_stat_activity where pg_backend_pid() = any(pg_blocking_pids(pid))',
				)
				if ((rows[0]?.n ?? 0) > 0) break
				if (attempt > 200) throw new Error('push never waited on the device row')
				await Bun.sleep(10)
			}
			await client.query('COMMIT')

			const res = await inFlight
			expect(res.status).toBe(200)
			const body = (await json<{ data: PushResult }>(res)).data
			expect(body).toEqual({
				results: [],
				stoppedAt: { seq: 1, code: 'DEVICE_REVOKED', message: expect.any(String) },
			})
		} finally {
			client.release()
		}
		expect(await shiftByClientId(open.clientId)).toBeUndefined()
	})

	test('a cashier without the permission at the Store stops the batch', async () => {
		const { locationId, cashierId, device } = await storeWithCashier()
		const warehouseId = await createStoreStaff(locationId, 'warehouse_staff')
		const laterId = await createStoreStaff(locationId, 'cashier')

		const body = await push(device.token, [
			openEntry(1, cashierId),
			openEntry(2, warehouseId),
			openEntry(3, laterId),
		])

		expect(body.results.map((result) => result.seq)).toEqual([1])
		expect(body.stoppedAt).toMatchObject({ seq: 2, code: 'PERMISSION_DENIED' })
		expect(await openShiftsOf(warehouseId, locationId)).toEqual([])
		expect(await openShiftsOf(laterId, locationId)).toEqual([])
	})

	test('a cashier whose assignment was removed cannot close their shift', async () => {
		const { locationId, cashierId, device } = await storeWithCashier()
		const open = openEntry(1, cashierId)
		await push(device.token, [open])

		await db.delete(userAssignments).where(eq(userAssignments.userId, cashierId))

		const body = await push(device.token, [closeEntry(2, cashierId, open.clientId)])
		expect(body).toEqual({
			results: [],
			stoppedAt: { seq: 2, code: 'PERMISSION_DENIED', message: expect.any(String) },
		})
		expect((await openShiftsOf(cashierId, locationId)).map((row) => row.status)).toEqual(['open'])
	})

	test('an unknown or deactivated cashier stops the batch', async () => {
		const { locationId, device } = await storeWithCashier()
		const inactiveId = await createStoreStaff(locationId, 'cashier')
		await db.update(users).set({ isActive: false }).where(eq(users.id, inactiveId))

		const unknown = await push(device.token, [openEntry(1, 2_000_000_000)])
		expect(unknown.stoppedAt).toMatchObject({ seq: 1, code: 'SYNC_CASHIER_UNKNOWN' })
		const inactive = await push(device.token, [openEntry(1, inactiveId)])
		expect(inactive.stoppedAt).toMatchObject({ seq: 1, code: 'SYNC_CASHIER_UNKNOWN' })
	})

	test('a malformed payload stops the batch with a coded error', async () => {
		const { cashierId, device } = await storeWithCashier()
		const body = await push(device.token, [openEntry(1, cashierId, { openingCash: '12.5' })])
		expect(body).toEqual({
			results: [],
			stoppedAt: { seq: 1, code: 'SYNC_PAYLOAD_INVALID', message: expect.any(String) },
		})
	})

	test('the envelope holds at most 50 entries in increasing seq order', async () => {
		const { cashierId, device } = await storeWithCashier()
		const tooMany = Array.from({ length: 51 }, (_, index) => openEntry(index + 1, cashierId))
		expect((await pushRes(device.token, tooMany)).status).toBe(422)
		const unordered = [openEntry(2, cashierId), openEntry(1, cashierId)]
		expect((await pushRes(device.token, unordered)).status).toBe(422)
		expect(
			await db.execute(sql`select 1 from cashier_shifts where user_id = ${cashierId}`),
		).toMatchObject({ rows: [] })
	})
})
