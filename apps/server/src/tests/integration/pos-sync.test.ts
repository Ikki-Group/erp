import { users } from '@/db/schema/iam.ts'
import { menuItems } from '@/db/schema/menu.ts'
import {
	cashierShifts,
	orders,
	paymentMethodLocations,
	paymentMethods,
	posDevices,
	tables,
} from '@/db/schema/pos.ts'

import { pool } from '@/infra/database/client.ts'
import { db, eq } from '@/infra/database/index.ts'

import { loginAs } from '../helpers/auth.ts'
import {
	createLocation,
	createOrderWithLines,
	createStoreFixture,
	createStoreStaff,
	expectError,
	pairDevice,
	uniqueSuffix,
} from '../helpers/fixtures.ts'
import { DELETE, GET, POST, PUT, json } from '../helpers/request.ts'
import type { Json } from '../helpers/request.ts'
import { SEED_PAYMENT_METHOD_ID, SEED_USERS } from '../helpers/seed.ts'
import { beforeAll, describe, expect, test } from 'bun:test'

// ─── Types ───

interface Row {
	id: number
	[key: string]: unknown
}

interface Changes {
	categories: Row[]
	items: Row[]
	modifierGroups: Row[]
	modifierOptions: Row[]
	itemModifiers: Row[]
	tables: Row[]
	vouchers: Row[]
}

interface Pull {
	cursor: string
	full: boolean
	serverTime: string
	device: { id: number; code: string; name: string; locationId: number; locationName: string }
	lastReceiptSeq: number
	settings: { taxRate: string; offlineWarnHours: number; offlineBlockHours: number }
	staff: { id: number; name: string; pinHash: string; isOwner: boolean; permissions: string[] }[]
	paymentMethods: { id: number; code: string; name: string; type: string }[]
	openShifts: { clientId: string; cashierId: number; openedAt: string; openingCash: string }[]
	changes: Changes
	tombstones: { entity: keyof Changes; id: number }[]
}

/** Store-scoped delta sets; vouchers are company-wide, so other tests change them too. */
const STORE_SETS = [
	'categories',
	'items',
	'modifierGroups',
	'modifierOptions',
	'itemModifiers',
	'tables',
] as const

// ─── Helpers ───

function deviceHeaders(token: string): Record<string, string> {
	return { authorization: `Device ${token}` }
}

function ids(rows: { id: number }[]): number[] {
	return rows.map((row) => row.id).toSorted((a, b) => a - b)
}

async function expectData<T = Json>(res: Response): Promise<T> {
	const body = await json<{ data: T }>(res)
	if (res.status !== 200) throw new Error(`status ${res.status}: ${JSON.stringify(body)}`)
	return body.data
}

async function pullRes(token: string, cursor?: string): Promise<Response> {
	return GET('/pos/sync/pull', {
		headers: deviceHeaders(token),
		...(cursor === undefined ? {} : { query: { cursor } }),
	})
}

async function pull(token: string, cursor?: string): Promise<Pull> {
	return expectData<Pull>(await pullRes(token, cursor))
}

/**
 * Pulls until this Store's delta is empty: rows written before the returned cursor never
 * come back, even while concurrent test files hold older transactions open (overlap).
 */
async function settledCursor(token: string, voucherIds: number[] = []): Promise<string> {
	let { cursor } = await pull(token)
	for (let attempt = 0; attempt < 50; attempt++) {
		const next = await pull(token, cursor)
		const quiet =
			STORE_SETS.every((set) => next.changes[set].length === 0) &&
			!next.changes.vouchers.some((voucher) => voucherIds.includes(voucher.id)) &&
			next.tombstones.every((tombstone) => tombstone.entity === 'vouchers')
		if (quiet) return cursor
		cursor = next.cursor
		await Bun.sleep(20)
	}
	throw new Error('delta never settled')
}

async function createPaymentMethod(locationId: number): Promise<number> {
	const suffix = uniqueSuffix()
	const [method] = await db
		.insert(paymentMethods)
		.values({ code: `PM-${suffix}`, name: `Sync method ${suffix}`, type: 'digital' })
		.returning({ id: paymentMethods.id })
	if (!method) throw new Error('payment method insert failed')
	await db.insert(paymentMethodLocations).values({ paymentMethodId: method.id, locationId })
	return method.id
}

// ─── Tests ───

describe('POS sync pull', () => {
	let owner: string

	beforeAll(async () => {
		owner = await loginAs(SEED_USERS.owner.username)
	})

	async function createCategory(locationId: number): Promise<number> {
		const data = await expectData<{ id: number }>(
			await POST('/menu/category/create', {
				token: owner,
				body: { locationId, name: `Cat ${uniqueSuffix()}` },
			}),
		)
		return data.id
	}

	async function createItem(locationId: number, categoryId?: number): Promise<number> {
		const suffix = uniqueSuffix()
		const data = await expectData<{ id: number }>(
			await POST('/menu/item/create', {
				token: owner,
				body: {
					locationId,
					sku: `SYNC-${suffix}`,
					name: `Sync item ${suffix}`,
					basePrice: '18000',
					...(categoryId === undefined ? {} : { categoryId }),
				},
			}),
		)
		return data.id
	}

	async function createModifierGroup(locationId: number): Promise<number> {
		const data = await expectData<{ id: number }>(
			await POST('/menu/modifier/create', {
				token: owner,
				body: {
					locationId,
					name: `Size ${uniqueSuffix()}`,
					options: [
						{ name: 'Regular', priceAdjustment: '0', isDefault: true },
						{ name: 'Large', priceAdjustment: '5000' },
						{ name: 'Small', priceAdjustment: '-2000' },
					],
				},
			}),
		)
		return data.id
	}

	async function createTable(locationId: number): Promise<number> {
		const data = await expectData<{ id: number }>(
			await POST('/pos/table/create', {
				token: owner,
				body: { locationId, number: `S-${uniqueSuffix()}` },
			}),
		)
		return data.id
	}

	async function createVoucher(): Promise<number> {
		const code = `SYNC${uniqueSuffix()}`.toUpperCase()
		const data = await expectData<{ id: number }>(
			await POST('/pos/voucher/create', {
				token: owner,
				body: {
					code,
					name: `Sync voucher ${code}`,
					type: 'percentage',
					value: 10,
					validFrom: new Date(Date.now() - 86_400_000).toISOString(),
					validUntil: new Date(Date.now() + 86_400_000).toISOString(),
				},
			}),
		)
		return data.id
	}

	/** A Store with one of everything the pull carries. */
	async function createStore() {
		const locationId = await createLocation(owner, 'store')
		const categoryId = await createCategory(locationId)
		const itemId = await createItem(locationId, categoryId)
		const otherItemId = await createItem(locationId)
		const groupId = await createModifierGroup(locationId)
		await expectData(
			await POST('/menu/item/modifiers/sync', {
				token: owner,
				body: { menuItemId: itemId, groups: [{ groupId, sortOrder: 0 }] },
			}),
		)
		const tableId = await createTable(locationId)
		const paymentMethodId = await createPaymentMethod(locationId)
		const cashierId = await createStoreStaff(locationId, 'cashier')
		return {
			locationId,
			categoryId,
			itemId,
			otherItemId,
			groupId,
			tableId,
			paymentMethodId,
			cashierId,
		}
	}

	// Serial: company settings are shared; a concurrent test changing them breaks this one.
	test.serial('the first pull is a full snapshot of the device Store only', async () => {
		const store = await createStore()
		const other = await createStore()
		const voucherId = await createVoucher()
		const warehouseStaffId = await createStoreStaff(store.locationId, 'warehouse_staff')
		const noPinId = await createStoreStaff(store.locationId, 'cashier', null)
		const device = await pairDevice(owner, store.locationId)

		const body = await pull(device.token)

		expect(body.full).toBe(true)
		expect(body.cursor).toMatch(/^\d+$/u)
		expect(Number.isNaN(Date.parse(body.serverTime))).toBe(false)
		expect(body.device).toMatchObject({
			id: device.id,
			code: device.code,
			locationId: store.locationId,
		})
		expect(body.device.locationName).toContain('Test store')
		expect(body.lastReceiptSeq).toBe(0)
		expect(body.settings).toEqual({
			taxRate: expect.stringMatching(/^\d+(\.\d+)?$/u),
			offlineWarnHours: 4,
			offlineBlockHours: 24,
		})
		expect(body.tombstones).toEqual([])

		const { changes } = body
		expect(ids(changes.categories)).toEqual([store.categoryId])
		expect(ids(changes.items)).toEqual([store.itemId, store.otherItemId].toSorted((a, b) => a - b))
		expect(changes.items.find((item) => item.id === store.itemId)).toMatchObject({
			categoryId: store.categoryId,
			basePrice: '18000',
			status: 'active',
			isSoldOut: false,
		})
		expect(ids(changes.modifierGroups)).toEqual([store.groupId])
		const adjustments = changes.modifierOptions.map((option) => option.priceAdjustment)
		expect(adjustments).toHaveLength(3)
		expect(adjustments).toEqual(expect.arrayContaining(['-2000', '0', '5000']))
		expect(changes.modifierOptions.every((option) => option.groupId === store.groupId)).toBe(true)
		expect(changes.itemModifiers).toEqual([
			expect.objectContaining({ menuItemId: store.itemId, modifierGroupId: store.groupId }),
		])
		expect(ids(changes.tables)).toEqual([store.tableId])
		expect(changes.vouchers.find((voucher) => voucher.id === voucherId)).toMatchObject({
			type: 'percentage',
			value: '10.00',
			usageCount: 0,
		})

		// Only this Store's enabled payment methods.
		expect(body.paymentMethods.map((method) => method.id)).toEqual([store.paymentMethodId])

		// Eligible staff only (ADR-0023 §2): active, holding order.create at this Store, with a PIN.
		const staff = new Map(body.staff.map((member) => [member.id, member]))
		const cashier = staff.get(store.cashierId)
		expect(cashier?.isOwner).toBe(false)
		expect(cashier?.pinHash).toMatch(/^\$2b\$/u)
		expect(cashier?.permissions).toContain('order.create')
		const [seedOwner] = await db
			.select({ id: users.id })
			.from(users)
			.where(eq(users.username, 'owner'))
		expect(staff.get(seedOwner?.id ?? 0)?.isOwner).toBe(true)
		expect(staff.has(warehouseStaffId)).toBe(false)
		expect(staff.has(noPinId)).toBe(false)

		// Nothing of the other Store (the exact id lists above already exclude its rows).
		expect(changes.modifierOptions.some((option) => option.groupId === other.groupId)).toBe(false)
		expect(staff.has(other.cashierId)).toBe(false)
		expect(body.paymentMethods.some((method) => method.id === other.paymentMethodId)).toBe(false)

		// A pull records the device's last sync.
		const [row] = await db.select().from(posDevices).where(eq(posDevices.id, device.id))
		expect(row?.lastSyncAt).not.toBeNull()
		expect(row?.lastSeenAt).not.toBeNull()
	})

	test('a later pull returns only changes and tombstones since the cursor', async () => {
		const store = await createStore()
		const other = await createStore()
		const device = await pairDevice(owner, store.locationId)
		const cursor = await settledCursor(device.token)

		const renamed = `Renamed ${uniqueSuffix()}`
		await expectData(
			await PUT('/menu/item/update', {
				token: owner,
				body: {
					id: store.itemId,
					sku: `SYNC-${uniqueSuffix()}`,
					name: renamed,
					basePrice: '19000',
					categoryId: store.categoryId,
				},
			}),
		)
		await expectData(
			await POST('/menu/item/availability', {
				token: owner,
				body: { id: store.otherItemId, isSoldOut: true },
			}),
		)
		// Removing a table deactivates it (an update); removing a category deletes it.
		await expectData(
			await DELETE('/pos/table/remove', { token: owner, query: { id: String(store.tableId) } }),
		)
		await expectData(
			await DELETE('/menu/category/remove', {
				token: owner,
				query: { id: String(store.categoryId) },
			}),
		)
		// The other Store changes too; none of it may reach this device.
		await expectData(
			await DELETE('/pos/table/remove', { token: owner, query: { id: String(other.tableId) } }),
		)
		await db.update(menuItems).set({ name: 'Other renamed' }).where(eq(menuItems.id, other.itemId))

		const delta = await pull(device.token, cursor)
		expect(delta.full).toBe(false)
		expect(BigInt(delta.cursor) >= BigInt(cursor)).toBe(true)
		expect(ids(delta.changes.items)).toEqual(
			[store.itemId, store.otherItemId].toSorted((a, b) => a - b),
		)
		expect(delta.changes.items.find((item) => item.id === store.itemId)).toMatchObject({
			name: renamed,
			basePrice: '19000',
			categoryId: null,
		})
		expect(delta.changes.items.find((item) => item.id === store.otherItemId)).toMatchObject({
			isSoldOut: true,
		})
		expect(delta.changes.categories).toEqual([])
		expect(delta.changes.modifierGroups).toEqual([])
		expect(delta.changes.modifierOptions).toEqual([])
		expect(delta.changes.itemModifiers).toEqual([])
		expect(delta.changes.tables).toEqual([
			expect.objectContaining({ id: store.tableId, isActive: false }),
		])
		const storeTombstones = delta.tombstones.filter((tombstone) => tombstone.entity !== 'vouchers')
		expect(storeTombstones).toEqual([{ entity: 'categories', id: store.categoryId }])
	})

	test('deleting a modifier group tombstones the group and its item links', async () => {
		const store = await createStore()
		const device = await pairDevice(owner, store.locationId)
		const cursor = await settledCursor(device.token)

		await expectData(
			await DELETE('/menu/modifier/remove', { token: owner, query: { id: String(store.groupId) } }),
		)

		const delta = await pull(device.token, cursor)
		const storeTombstones = delta.tombstones
			.filter((tombstone) => tombstone.entity !== 'vouchers')
			.map((tombstone) => tombstone.entity)
			.toSorted((a, b) => a.localeCompare(b))
		// Options cascade with their group, so only the group itself and the item link are sent.
		expect(storeTombstones).toEqual(['itemModifiers', 'modifierGroups'])
		expect(delta.tombstones).toContainEqual({ entity: 'modifierGroups', id: store.groupId })
	})

	/** Review focus: a write that commits after a pull started appears in the next pull. */
	test('a write committing during a pull appears in the next pull', async () => {
		const store = await createStore()
		const device = await pairDevice(owner, store.locationId)
		const cursor = await settledCursor(device.token)

		const client = await pool.connect()
		try {
			await client.query('BEGIN')
			await client.query('UPDATE menu_items SET name = $1 WHERE id = $2', [
				'Late write',
				store.itemId,
			])
			await client.query('DELETE FROM tables WHERE id = $1', [store.tableId])

			// Pull while the writer is still open: its change is invisible here.
			const during = await pull(device.token, cursor)
			expect(during.changes.items.some((item) => item.id === store.itemId)).toBe(false)
			expect(during.tombstones).not.toContainEqual({ entity: 'tables', id: store.tableId })

			await client.query('COMMIT')

			const after = await pull(device.token, during.cursor)
			expect(after.changes.items.find((item) => item.id === store.itemId)).toMatchObject({
				name: 'Late write',
			})
			expect(after.tombstones).toContainEqual({ entity: 'tables', id: store.tableId })
		} finally {
			client.release()
		}
		const [gone] = await db.select().from(tables).where(eq(tables.id, store.tableId))
		expect(gone).toBeUndefined()
	})

	test("lastReceiptSeq is the highest receipt number of the device's own orders", async () => {
		const fixture = await createStoreFixture(owner, { basePrice: '10000' })
		const device = await pairDevice(owner, fixture.locationId)
		const first = await createOrderWithLines(owner, {
			locationId: fixture.locationId,
			lines: [{ menuItemId: fixture.menuItemId, qty: 1 }],
		})
		const second = await createOrderWithLines(owner, {
			locationId: fixture.locationId,
			lines: [{ menuItemId: fixture.menuItemId, qty: 1 }],
		})
		await db
			.update(orders)
			.set({ orderNo: `${device.code}-000042`, deviceId: device.id })
			.where(eq(orders.id, first.orderId))
		// A number in the device's pattern on an order of no device does not count.
		await db
			.update(orders)
			.set({ orderNo: `${device.code}-000099` })
			.where(eq(orders.id, second.orderId))

		expect((await pull(device.token)).lastReceiptSeq).toBe(42)
	})

	test("openShifts lists this device's open shifts only, and drops them once closed", async () => {
		const locationId = await createLocation(owner, 'store')
		const cashierId = await createStoreStaff(locationId, 'cashier')
		const otherCashierId = await createStoreStaff(locationId, 'cashier')
		const device = await pairDevice(owner, locationId)
		const otherDevice = await pairDevice(owner, locationId)
		const openedAt = new Date('2026-12-31T01:00:00.000Z')
		const mine = crypto.randomUUID()
		const [open] = await db
			.insert(cashierShifts)
			.values([
				{
					locationId,
					userId: cashierId,
					deviceId: device.id,
					clientId: mine,
					openedAt,
					openingCash: '150000',
				},
				// Closed on this device, open on another device, and a web shift: none are sent.
				{
					locationId,
					userId: otherCashierId,
					deviceId: device.id,
					clientId: crypto.randomUUID(),
					status: 'closed',
					closedAt: new Date(),
				},
				{ locationId, userId: cashierId, deviceId: otherDevice.id, clientId: crypto.randomUUID() },
				{ locationId, userId: cashierId },
			])
			.returning({ id: cashierShifts.id })

		expect((await pull(device.token)).openShifts).toEqual([
			{ clientId: mine, cashierId, openedAt: openedAt.toISOString(), openingCash: '150000' },
		])

		await db
			.update(cashierShifts)
			.set({ status: 'closed', closedAt: new Date() })
			.where(eq(cashierShifts.id, open!.id))
		expect((await pull(device.token)).openShifts).toEqual([])
	})

	test('a disabled payment method is not sent', async () => {
		const locationId = await createLocation(owner, 'store')
		await db
			.insert(paymentMethodLocations)
			.values({ paymentMethodId: SEED_PAYMENT_METHOD_ID, locationId, isEnabled: false })
		const device = await pairDevice(owner, locationId)
		expect((await pull(device.token)).paymentMethods).toEqual([])
	})

	// Serial: company settings are shared; a concurrent test changing them breaks this one.
	test.serial("every pull sends the company's offline limits", async () => {
		const device = await pairDevice(owner, await createLocation(owner, 'store'))
		const read = await expectData<Record<string, unknown>>(
			await GET('/company/settings', { token: owner }),
		)
		const { createdAt: _c, createdBy: _cb, updatedAt: _u, updatedBy: _ub, ...fields } = read
		const { cursor } = await pull(device.token)
		try {
			await expectData(
				await PUT('/company/settings', {
					token: owner,
					body: { ...fields, offlineWarnHours: 6, offlineBlockHours: 30 },
				}),
			)
			// A delta pull carries them whole too: settings are not a delta set.
			const body = await pull(device.token, cursor)
			expect(body.full).toBe(false)
			expect(body.settings).toMatchObject({ offlineWarnHours: 6, offlineBlockHours: 30 })
		} finally {
			// Shared settings: other tests read the defaults.
			await PUT('/company/settings', { token: owner, body: fields })
		}
	})

	test('a malformed cursor is a validation error', async () => {
		const device = await pairDevice(owner, await createLocation(owner, 'store'))
		expect((await pullRes(device.token, 'abc')).status).toBe(422)
	})

	test('unknown, replaced and revoked devices cannot pull', async () => {
		await expectError(await pullRes('not-a-real-token'), 401, 'DEVICE_UNAUTHORIZED')
		await expectError(await GET('/pos/sync/pull', { token: owner }), 401, 'DEVICE_UNAUTHORIZED')

		const store = await createLocation(owner, 'store')
		const device = await pairDevice(owner, store)
		expect((await pullRes(device.token)).status).toBe(200)

		expect((await POST(`/pos/devices/${device.id}/pairing-code`, { token: owner })).status).toBe(
			200,
		)
		await expectError(await pullRes(device.token), 401, 'DEVICE_UNAUTHORIZED')

		const revokedDevice = await pairDevice(owner, store)
		expect((await POST(`/pos/devices/${revokedDevice.id}/revoke`, { token: owner })).status).toBe(
			200,
		)
		await expectError(await pullRes(revokedDevice.token), 403, 'DEVICE_REVOKED')
	})
})
