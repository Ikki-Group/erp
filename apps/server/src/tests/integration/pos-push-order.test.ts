import { auditLogs } from '@/db/schema/audit.ts'
import { roles, users } from '@/db/schema/iam.ts'
import { stockBalances, stockMovements } from '@/db/schema/inventory.ts'
import { materialLocations, materials } from '@/db/schema/material.ts'
import { menuItemModifiers, menuItems, modifierGroups, modifierOptions } from '@/db/schema/menu.ts'
import {
	cashierShifts,
	orderLines,
	orders,
	paymentMethodLocations,
	paymentMethods,
	payments,
	tables,
	vouchers,
} from '@/db/schema/pos.ts'
import { recipeLines, recipes } from '@/db/schema/recipe.ts'

import { pool } from '@/infra/database/client.ts'
import { and, db, eq } from '@/infra/database/index.ts'

import { loginAs } from '../helpers/auth.ts'
import {
	createLocation,
	createStoreStaff,
	expectError,
	expectOk,
	pairDevice,
	uniqueSuffix,
} from '../helpers/fixtures.ts'
import { DELETE, GET, POST, PUT, json } from '../helpers/request.ts'
import { SEED_USERS } from '../helpers/seed.ts'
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
	results: { seq: number; status: 'applied' | 'duplicate'; serverId: number; flags?: string[] }[]
	stoppedAt?: { seq: number; code: string; message: string }
}

interface Store {
	locationId: number
	cashierId: number
	device: { id: number; code: string; token: string }
	itemId: number
	optionId: number
	cashId: number
	qrisId: number
	shiftClientId: string
	shiftId: number
}

// ─── Helpers ───

const UOM_ID = 1
const openedAt = '2026-12-31T01:00:00.000Z'
const orderedAt = '2026-12-31T02:00:00.000Z'
const completedAt = '2026-12-31T02:05:00.000Z'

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

async function paymentMethod(
	type: 'cash' | 'digital',
	locationId: number,
	isEnabled = true,
): Promise<number> {
	const suffix = uniqueSuffix()
	const [method] = await db
		.insert(paymentMethods)
		.values({ code: `P-${suffix}`, name: `Pay ${type} ${suffix}`, type })
		.returning({ id: paymentMethods.id })
	if (!method) throw new Error('payment method insert failed')
	await db
		.insert(paymentMethodLocations)
		.values({ paymentMethodId: method.id, locationId, isEnabled })
	return method.id
}

async function menuItem(locationId: number, basePrice: string): Promise<number> {
	const suffix = uniqueSuffix()
	const [item] = await db
		.insert(menuItems)
		.values({ locationId, sku: `PO-${suffix}`, name: `Kopi ${suffix}`, basePrice })
		.returning({ id: menuItems.id })
	if (!item) throw new Error('menu item insert failed')
	return item.id
}

/** A modifier group with one option of `price`, linked to `itemId`; returns the option id. */
async function modifierOption(locationId: number, itemId: number, price: string): Promise<number> {
	const [group] = await db
		.insert(modifierGroups)
		.values({
			locationId,
			name: `Size ${uniqueSuffix()}`,
			selectionType: 'single',
			isRequired: false,
			minSelect: 0,
			maxSelect: 1,
		})
		.returning({ id: modifierGroups.id })
	if (!group) throw new Error('modifier group insert failed')
	const [option] = await db
		.insert(modifierOptions)
		.values({
			groupId: group.id,
			name: 'Large',
			priceAdjustment: price,
			isDefault: false,
			sortOrder: 0,
			isActive: true,
		})
		.returning({ id: modifierOptions.id })
	if (!option) throw new Error('modifier option insert failed')
	await db.insert(menuItemModifiers).values({ menuItemId: itemId, modifierGroupId: group.id })
	return option.id
}

/** A material with a balance of `qty` at the Store, consumed `perUnit` by the item's recipe. */
async function recipeMaterial(
	locationId: number,
	itemId: number,
	perUnit: string,
	qty: string,
): Promise<number> {
	const suffix = uniqueSuffix()
	const [material] = await db
		.insert(materials)
		.values({ code: `PM-${suffix}`, name: `Beans ${suffix}`, type: 'raw', baseUomId: UOM_ID })
		.returning({ id: materials.id })
	if (!material) throw new Error('material insert failed')
	await db.insert(materialLocations).values({ materialId: material.id, locationId })
	await db
		.insert(stockBalances)
		.values({ materialId: material.id, locationId, quantity: qty, costPrice: '100' })
	const [recipe] = await db
		.insert(recipes)
		.values({ menuItemId: itemId, name: `Recipe ${suffix}`, yieldQty: '1' })
		.returning({ id: recipes.id })
	if (!recipe) throw new Error('recipe insert failed')
	await db
		.insert(recipeLines)
		.values({ recipeId: recipe.id, materialId: material.id, quantity: perUnit, uomId: UOM_ID })
	return material.id
}

async function voucher(
	value: string,
	overrides: Partial<typeof vouchers.$inferInsert> = {},
): Promise<{ id: number; code: string }> {
	const code = `PV${uniqueSuffix()}`.toUpperCase()
	const [row] = await db
		.insert(vouchers)
		.values({
			code,
			name: `Push voucher ${code}`,
			type: 'fixed',
			value,
			validFrom: new Date('2026-01-01T00:00:00Z'),
			validUntil: new Date('2027-12-31T00:00:00Z'),
			usageLimit: 10,
			...overrides,
		})
		.returning({ id: vouchers.id })
	if (!row) throw new Error('voucher insert failed')
	return { id: row.id, code }
}

async function balance(materialId: number, locationId: number): Promise<string | undefined> {
	const [row] = await db
		.select({ quantity: stockBalances.quantity })
		.from(stockBalances)
		.where(and(eq(stockBalances.materialId, materialId), eq(stockBalances.locationId, locationId)))
	return row?.quantity
}

async function salesMovements(orderId: number) {
	return db
		.select({ materialId: stockMovements.materialId, quantity: stockMovements.quantity })
		.from(stockMovements)
		.where(and(eq(stockMovements.referenceType, 'order'), eq(stockMovements.referenceId, orderId)))
}

async function usageCount(voucherId: number): Promise<number | undefined> {
	const [row] = await db
		.select({ usageCount: vouchers.usageCount })
		.from(vouchers)
		.where(eq(vouchers.id, voucherId))
	return row?.usageCount
}

async function orderByClientId(clientId: string) {
	const [row] = await db.select().from(orders).where(eq(orders.clientId, clientId))
	return row
}

/** Waits until `client` blocks another backend (the push), so its uncommitted state is held. */
async function waitUntilBlocking(client: { query: typeof pool.query }): Promise<void> {
	for (let attempt = 0; ; attempt++) {
		// Inside the holder's transaction pg_stat_activity is read once and cached: drop it.
		await client.query('select pg_stat_clear_snapshot()')
		const { rows } = await client.query<{ n: number }>(
			'select count(*)::int as n from pg_stat_activity where pg_backend_pid() = any(pg_blocking_pids(pid))',
		)
		if ((rows[0]?.n ?? 0) > 0) return
		if (attempt > 1000) {
			throw new Error(
				`the request never waited on the held row (pool ${pool.totalCount}/${pool.idleCount}/${pool.waitingCount})`,
			)
		}
		await Bun.sleep(10)
	}
}

type LineInput = {
	menuItemId: number
	qty: string
	modifierOptionIds?: number[]
	unitPrice: string
	modifierTotal: string
	lineTotal: string
	discount?: { type: 'percent' | 'fixed'; value: string }
	discountAmount?: string
	void?: VoidInput
}

type VoidInput = { voidedAt: string; reason: string; voidedBy: number }

const voidedAt = '2026-12-31T02:10:00.000Z'

function voidBy(voidedBy: number, reason = 'Customer changed their mind'): VoidInput {
	return { voidedAt, reason, voidedBy }
}

/** The next revision of `entry` at `seq` with `payload` changes. */
function revise(entry: Entry, seq: number, payload: Record<string, unknown>): Entry {
	const lines = payload['lines'] as LineInput[] | undefined
	return {
		...entry,
		seq,
		revision: entry.revision + 1,
		payload: {
			...entry.payload,
			...payload,
			...(lines ? { lines: lines.map((line) => ({ modifierOptionIds: [], ...line })) } : {}),
		},
	}
}

function orderEntry(
	seq: number,
	store: Store,
	opts: {
		clientId?: string
		revision?: number
		receiptNo?: string
		lines?: LineInput[]
		payments?: { paymentMethodId: number; amount: string }[]
		totals?: { subtotal: string; discountAmount: string; taxAmount: string; total: string }
		voucherCode?: string
		tableId?: number
		shiftClientId?: string
		payload?: Record<string, unknown>
	} = {},
): Entry {
	const lines = opts.lines ?? [
		{
			menuItemId: store.itemId,
			qty: '2.000000',
			modifierOptionIds: [store.optionId],
			unitPrice: '25000',
			modifierTotal: '10000',
			lineTotal: '50000',
		},
	]
	return {
		seq,
		kind: 'order.upsert',
		clientId: opts.clientId ?? Bun.randomUUIDv7(),
		cashierId: store.cashierId,
		revision: opts.revision ?? 1,
		payload: {
			shiftClientId: opts.shiftClientId ?? store.shiftClientId,
			receiptNo: opts.receiptNo ?? `${store.device.code}-000001`,
			type: opts.tableId ? 'dine_in' : 'takeaway',
			...(opts.tableId ? { tableId: opts.tableId } : {}),
			status: 'completed',
			orderedAt,
			completedAt,
			...(opts.voucherCode ? { voucherCode: opts.voucherCode } : {}),
			lines: lines.map((line) => ({ modifierOptionIds: [], ...line })),
			payments: (
				opts.payments ?? [
					{ paymentMethodId: store.cashId, amount: '30000' },
					{ paymentMethodId: store.qrisId, amount: '25500' },
				]
			).map((payment) => ({ ...payment, paidAt: completedAt })),
			totals: opts.totals ?? {
				subtotal: '50000',
				discountAmount: '0',
				taxAmount: '5500',
				total: '55500',
			},
			...opts.payload,
		},
	}
}

// ─── Tests ───

describe('POS sync push: orders', () => {
	let owner: string

	beforeAll(async () => {
		owner = await loginAs(SEED_USERS.owner.username)
	})

	/** A Store with a cashier, a paired tablet holding an open shift, an item 20000 with a +5000 option. */
	async function store(): Promise<Store> {
		const locationId = await createLocation(owner, 'store')
		const cashierId = await createStoreStaff(locationId, 'cashier')
		const device = await pairDevice(owner, locationId)
		const itemId = await menuItem(locationId, '20000')
		const optionId = await modifierOption(locationId, itemId, '5000')
		const cashId = await paymentMethod('cash', locationId)
		const qrisId = await paymentMethod('digital', locationId)
		const shiftClientId = Bun.randomUUIDv7()
		const opened = await push(device.token, [
			{
				seq: 1,
				kind: 'shift.open',
				clientId: shiftClientId,
				cashierId,
				revision: 1,
				payload: { openingCash: '100000', openedAt },
			},
		])
		const shiftId = opened.results[0]?.serverId ?? 0
		return {
			locationId,
			cashierId,
			device,
			itemId,
			optionId,
			cashId,
			qrisId,
			shiftClientId,
			shiftId,
		}
	}

	test('a completed order is stored once with server totals, device totals and times', async () => {
		const s = await store()
		const entry = orderEntry(2, s)

		const first = await push(s.device.token, [entry])
		expect(first).toEqual({
			results: [{ seq: 2, status: 'applied', serverId: expect.any(Number) }],
		})
		const serverId = first.results[0]?.serverId ?? 0

		const order = await orderByClientId(entry.clientId)
		expect(order).toMatchObject({
			id: serverId,
			orderNo: `${s.device.code}-000001`,
			locationId: s.locationId,
			shiftId: s.shiftId,
			deviceId: s.device.id,
			clientRevision: 1,
			type: 'takeaway',
			status: 'completed',
			subtotal: '50000',
			discountAmount: '0',
			taxAmount: '5500',
			total: '55500',
			orderedAt: new Date(orderedAt),
			completedAt: new Date(completedAt),
			createdBy: s.cashierId,
			deviceTotals: {
				subtotal: '50000',
				discountAmount: '0',
				taxAmount: '5500',
				total: '55500',
				lines: [{ unitPrice: '25000', modifierTotal: '10000', lineTotal: '50000' }],
			},
		})

		const lines = await db.select().from(orderLines).where(eq(orderLines.orderId, serverId))
		expect(lines).toHaveLength(1)
		expect(lines[0]).toMatchObject({
			menuItemId: s.itemId,
			quantity: '2.000000',
			unitPrice: '25000',
			modifierTotal: '10000',
			lineTotal: '50000',
			modifiers: [{ optionId: s.optionId, name: 'Large', price: '5000' }],
			status: 'active',
		})

		const paid = await db
			.select({ method: payments.paymentMethodId, amount: payments.amount, at: payments.createdAt })
			.from(payments)
			.where(eq(payments.orderId, serverId))
		expect(paid.toSorted((a, b) => a.method - b.method)).toEqual(
			[
				{ method: s.cashId, amount: '30000', at: new Date(completedAt) },
				{ method: s.qrisId, amount: '25500', at: new Date(completedAt) },
			].toSorted((a, b) => a.method - b.method),
		)

		const audit = await db
			.select({ userId: auditLogs.userId, entity: auditLogs.entity, action: auditLogs.action })
			.from(auditLogs)
			.where(and(eq(auditLogs.module, 'pos-order'), eq(auditLogs.locationId, s.locationId)))
		expect(audit.every((row) => row.userId === s.cashierId)).toBe(true)
		expect(audit.map((row) => `${row.entity}.${row.action}`).toSorted()).toEqual(
			['order.complete', 'order.create', 'payment.create', 'payment.create'].toSorted(),
		)

		// The web orders list shows it with the receipt number.
		const list = await GET('/pos/order/list', {
			token: owner,
			locationId: s.locationId,
			query: { locationId: String(s.locationId), page: '1', limit: '10' },
		})
		const listed = (await json(list)).data as Array<{ id: number; orderNo: string }>
		expect(listed.map((row) => row.orderNo)).toEqual([`${s.device.code}-000001`])
	})

	test('pushing the order again answers duplicate: no second deduction or voucher use', async () => {
		const s = await store()
		const materialId = await recipeMaterial(s.locationId, s.itemId, '0.5', '10')
		const promo = await voucher('5000')
		const entry = orderEntry(2, s, {
			voucherCode: promo.code,
			payments: [{ paymentMethodId: s.cashId, amount: '49950' }],
			totals: { subtotal: '50000', discountAmount: '5000', taxAmount: '4950', total: '49950' },
		})

		const first = await push(s.device.token, [entry])
		const serverId = first.results[0]?.serverId ?? 0
		expect(first.results).toEqual([{ seq: 2, status: 'applied', serverId: expect.any(Number) }])
		expect(await orderByClientId(entry.clientId)).toMatchObject({
			voucherId: promo.id,
			voucherCode: promo.code,
			discountAmount: '5000',
			taxAmount: '4950',
			total: '49950',
		})
		expect(await usageCount(promo.id)).toBe(1)
		expect(await balance(materialId, s.locationId)).toBe('9.000000')

		// The response was lost: the tablet pushes the same entry again, and once more at once.
		const again = await push(s.device.token, [{ ...entry, seq: 3 }])
		expect(again).toEqual({ results: [{ seq: 3, status: 'duplicate', serverId }] })
		const [a, b] = await Promise.all([
			push(s.device.token, [{ ...entry, seq: 4 }]),
			push(s.device.token, [{ ...entry, seq: 4 }]),
		])
		expect([a.results[0], b.results[0]]).toEqual([
			{ seq: 4, status: 'duplicate', serverId },
			{ seq: 4, status: 'duplicate', serverId },
		])

		expect(await db.select().from(orders).where(eq(orders.clientId, entry.clientId))).toHaveLength(
			1,
		)
		expect(await salesMovements(serverId)).toEqual([{ materialId, quantity: '1.000000' }])
		expect(await usageCount(promo.id)).toBe(1)
		expect(await balance(materialId, s.locationId)).toBe('9.000000')
		expect(await db.select().from(payments).where(eq(payments.orderId, serverId))).toHaveLength(1)
	})

	test('the same new order pushed twice at once is stored and deducted once', async () => {
		const s = await store()
		const materialId = await recipeMaterial(s.locationId, s.itemId, '1', '10')
		const entry = orderEntry(2, s)

		const [a, b] = await Promise.all([push(s.device.token, [entry]), push(s.device.token, [entry])])

		expect([a.results[0]?.status, b.results[0]?.status]).toEqual(
			expect.arrayContaining(['applied', 'duplicate']),
		)
		expect(a.results[0]?.serverId).toBe(b.results[0]?.serverId ?? -1)
		expect(await balance(materialId, s.locationId)).toBe('8.000000')
	})

	test('stock deduction and voucher use commit in the order unit of work', async () => {
		const s = await store()
		const materialId = await recipeMaterial(s.locationId, s.itemId, '1', '10')
		const promo = await voucher('5000')
		const entry = orderEntry(2, s, {
			voucherCode: promo.code,
			payments: [{ paymentMethodId: s.cashId, amount: '49950' }],
		})

		const client = await pool.connect()
		try {
			// Hold the stock balance: the deduction (the last effect of completing) waits on it.
			await client.query('BEGIN')
			await client.query(
				'SELECT 1 FROM stock_balances WHERE material_id = $1 AND location_id = $2 FOR UPDATE',
				[materialId, s.locationId],
			)
			const inFlight = push(s.device.token, [entry])
			await waitUntilBlocking(client)

			// Order, lines, payments and the voucher increment are written but not committed.
			expect(await orderByClientId(entry.clientId)).toBeUndefined()
			expect(await usageCount(promo.id)).toBe(0)
			await client.query('ROLLBACK')

			const done = await inFlight
			expect(done.results[0]?.status).toBe('applied')
		} catch (error) {
			await client.query('ROLLBACK')
			throw error
		} finally {
			client.release()
		}
		expect(await usageCount(promo.id)).toBe(1)
		expect(await balance(materialId, s.locationId)).toBe('8.000000')
	})

	test('the server prices from current menu data and keeps what the tablet charged', async () => {
		const s = await store()
		// The tablet still had the old price 22000 (+5000 option) and took 59940.
		const entry = orderEntry(2, s, {
			lines: [
				{
					menuItemId: s.itemId,
					qty: '2.000000',
					modifierOptionIds: [s.optionId],
					unitPrice: '27000',
					modifierTotal: '10000',
					lineTotal: '54000',
				},
			],
			payments: [{ paymentMethodId: s.cashId, amount: '59940' }],
			totals: { subtotal: '54000', discountAmount: '0', taxAmount: '5940', total: '59940' },
		})

		const body = await push(s.device.token, [entry])
		expect(body.results[0]?.status).toBe('applied')
		const order = await orderByClientId(entry.clientId)
		expect(order).toMatchObject({
			subtotal: '50000',
			taxAmount: '5500',
			total: '55500',
			deviceTotals: expect.objectContaining({ subtotal: '54000', total: '59940' }),
		})
		// The payment the customer made is stored as made, above the server's total.
		const paid = await db
			.select()
			.from(payments)
			.where(eq(payments.orderId, order?.id ?? 0))
		expect(paid.map((row) => row.amount)).toEqual(['59940'])
	})

	test('a sold-out or inactive item and a disabled payment method are accepted', async () => {
		const s = await store()
		const disabledId = await paymentMethod('digital', s.locationId, false)
		await db
			.update(menuItems)
			.set({ isSoldOut: true, status: 'inactive' })
			.where(eq(menuItems.id, s.itemId))

		const body = await push(s.device.token, [
			orderEntry(2, s, { payments: [{ paymentMethodId: disabledId, amount: '55500' }] }),
		])
		expect(body.results[0]?.status).toBe('applied')
	})

	test('a payment method unassigned from the Store after the sale is accepted and stored', async () => {
		const s = await store()
		await expectOk(
			await DELETE('/payment-method/location/unassign', {
				token: owner,
				body: { paymentMethodId: s.qrisId, locationId: s.locationId },
			}),
			'unassign',
		)

		const entry = orderEntry(2, s)
		const body = await push(s.device.token, [entry])
		expect(body).toEqual({
			results: [{ seq: 2, status: 'applied', serverId: expect.any(Number) }],
		})
		const stored = await db
			.select({ paymentMethodId: payments.paymentMethodId, amount: payments.amount })
			.from(payments)
			.where(eq(payments.orderId, body.results[0]?.serverId ?? 0))
		expect(stored).toEqual(
			expect.arrayContaining([
				{ paymentMethodId: s.cashId, amount: '30000' },
				{ paymentMethodId: s.qrisId, amount: '25500' },
			]),
		)

		// An unknown method id is still a real error.
		const unknown = orderEntry(3, s, {
			receiptNo: `${s.device.code}-000002`,
			payments: [{ paymentMethodId: 2_000_000_000, amount: '55500' }],
		})
		const refused = await push(s.device.token, [unknown])
		expect(refused.stoppedAt?.code).toBe('PAYMENT_METHOD_NOT_FOUND')
		expect(await orderByClientId(unknown.clientId)).toBeUndefined()
	})

	test('a cashier deactivated between two entries of a batch stops it at the second; the first stays', async () => {
		const s = await store()
		const materialId = await recipeMaterial(s.locationId, s.itemId, '1', '10')
		const first = orderEntry(2, s)
		const second = orderEntry(3, s, { receiptNo: `${s.device.code}-000002` })

		const client = await pool.connect()
		let body: PushResult
		try {
			// Hold the stock balance: the first entry, its cashier already checked, waits on it.
			await client.query('BEGIN')
			await client.query(
				'SELECT 1 FROM stock_balances WHERE material_id = $1 AND location_id = $2 FOR UPDATE',
				[materialId, s.locationId],
			)
			const inFlight = push(s.device.token, [first, second])
			await waitUntilBlocking(client)
			await db.update(users).set({ isActive: false }).where(eq(users.id, s.cashierId))
			await client.query('COMMIT')
			body = await inFlight
		} catch (error) {
			await client.query('ROLLBACK')
			throw error
		} finally {
			client.release()
		}

		expect(body).toEqual({
			results: [{ seq: 2, status: 'applied', serverId: expect.any(Number) }],
			stoppedAt: { seq: 3, code: 'SYNC_CASHIER_UNKNOWN', message: expect.any(String) },
		})
		expect((await orderByClientId(first.clientId))?.status).toBe('completed')
		expect(await balance(materialId, s.locationId)).toBe('8.000000')
		expect(await orderByClientId(second.clientId)).toBeUndefined()
	})

	test('the receipt number belongs to the device and is unique', async () => {
		const s = await store()
		const other = await pairDevice(owner, s.locationId)

		const first = await push(s.device.token, [orderEntry(2, s)])
		expect(first.results[0]?.status).toBe('applied')

		// Another order of this tablet with the same number: refused, not stored.
		const reused = orderEntry(3, s)
		const taken = await push(s.device.token, [reused])
		expect(taken).toEqual({
			results: [],
			stoppedAt: { seq: 3, code: 'ORDER_RECEIPT_NO_TAKEN', message: expect.any(String) },
		})
		expect(await orderByClientId(reused.clientId)).toBeUndefined()

		// Another tablet cannot push a number of this tablet's sequence.
		const otherShift = Bun.randomUUIDv7()
		await push(other.token, [
			{
				seq: 1,
				kind: 'shift.open',
				clientId: otherShift,
				cashierId: s.cashierId,
				revision: 1,
				payload: { openingCash: '0', openedAt },
			},
		])
		const foreign = orderEntry(2, s, {
			shiftClientId: otherShift,
			receiptNo: `${s.device.code}-000002`,
		})
		const refused = await push(other.token, [foreign])
		expect(refused.stoppedAt).toEqual({
			seq: 2,
			code: 'ORDER_RECEIPT_NO_INVALID',
			message: expect.any(String),
		})
		expect(await orderByClientId(foreign.clientId)).toBeUndefined()
	})

	test("another Store's item, table or shift is refused", async () => {
		const s = await store()
		const otherLocation = await createLocation(owner, 'store')
		const foreignItem = await menuItem(otherLocation, '20000')
		const [foreignTable] = await db
			.insert(tables)
			.values({ locationId: otherLocation, number: `B-${uniqueSuffix()}`, capacity: 2 })
			.returning({ id: tables.id })
		const otherDevice = await pairDevice(owner, s.locationId)
		const otherShift = Bun.randomUUIDv7()
		await push(otherDevice.token, [
			{
				seq: 1,
				kind: 'shift.open',
				clientId: otherShift,
				cashierId: s.cashierId,
				revision: 1,
				payload: { openingCash: '0', openedAt },
			},
		])

		const cases: Array<[string, Entry]> = [
			[
				'MENU_ITEM_WRONG_LOCATION',
				orderEntry(2, s, {
					lines: [
						{
							menuItemId: foreignItem,
							qty: '1',
							unitPrice: '20000',
							modifierTotal: '0',
							lineTotal: '20000',
						},
					],
				}),
			],
			['TABLE_WRONG_LOCATION', orderEntry(2, s, { tableId: foreignTable?.id ?? 0 })],
			// A shift of another tablet of the same Store is not this tablet's.
			['SHIFT_NOT_FOUND', orderEntry(2, s, { shiftClientId: otherShift })],
			[
				'MENU_ITEM_NOT_FOUND',
				orderEntry(2, s, {
					lines: [
						{
							menuItemId: 2_000_000_000,
							qty: '1',
							unitPrice: '1',
							modifierTotal: '0',
							lineTotal: '1',
						},
					],
				}),
			],
			[
				'PAYMENT_METHOD_NOT_FOUND',
				orderEntry(2, s, { payments: [{ paymentMethodId: 2_000_000_000, amount: '1' }] }),
			],
		]
		for (const [code, entry] of cases) {
			const body = await push(s.device.token, [entry])
			expect({ code, stoppedAt: body.stoppedAt?.code }).toEqual({ code, stoppedAt: code })
			expect(await orderByClientId(entry.clientId)).toBeUndefined()
		}
	})

	test('quantities and amounts must be decimal strings at their scale', async () => {
		const s = await store()
		const line = {
			menuItemId: s.itemId,
			qty: '1',
			unitPrice: '20000',
			modifierTotal: '0',
			lineTotal: '20000',
		}
		const bad: Array<[string, Record<string, unknown>]> = [
			['qty as a number', { lines: [{ ...line, qty: 1, modifierOptionIds: [] }] }],
			['qty with 7 decimals', { lines: [{ ...line, qty: '1.0000001', modifierOptionIds: [] }] }],
			['zero qty', { lines: [{ ...line, qty: '0.000000', modifierOptionIds: [] }] }],
			[
				'payment as a number',
				{ payments: [{ paymentMethodId: s.cashId, amount: 22200, paidAt: completedAt }] },
			],
			[
				'fractional payment',
				{ payments: [{ paymentMethodId: s.cashId, amount: '22200.5', paidAt: completedAt }] },
			],
			[
				'total as a number',
				{ totals: { subtotal: '20000', discountAmount: '0', taxAmount: '2200', total: 22200 } },
			],
			['no lines', { lines: [] }],
			['open status', { status: 'open' }],
			['malformed receipt number', { receiptNo: `${s.device.code}-12` }],
		]
		for (const [label, payload] of bad) {
			const entry = orderEntry(2, s, { payload })
			const body = await push(s.device.token, [entry])
			expect({ label, code: body.stoppedAt?.code }).toEqual({ label, code: 'SYNC_PAYLOAD_INVALID' })
		}

		const ok = await push(s.device.token, [
			orderEntry(2, s, {
				lines: [{ ...line, qty: '0.5' }],
				payments: [{ paymentMethodId: s.cashId, amount: '11100' }],
				totals: { subtotal: '10000', discountAmount: '0', taxAmount: '1100', total: '11100' },
			}),
		])
		expect(ok.results[0]?.status).toBe('applied')
	})

	test('the shift closes with its pushed orders; expected cash adds their cash payments', async () => {
		const s = await store()
		const entry = orderEntry(2, s)
		const body = await push(s.device.token, [
			entry,
			{
				seq: 3,
				kind: 'shift.close',
				clientId: s.shiftClientId,
				cashierId: s.cashierId,
				revision: 2,
				payload: {
					closingCash: '130000',
					closedAt: '2026-12-31T09:00:00.000Z',
					orderClientIds: [entry.clientId],
				},
			},
		])
		expect(body.results.map((row) => row.status)).toEqual(['applied', 'applied'])
		const [shift] = await db.select().from(cashierShifts).where(eq(cashierShifts.id, s.shiftId))
		expect({ status: shift?.status, expectedCash: shift?.expectedCash }).toEqual({
			status: 'closed',
			expectedCash: '130000',
		})
	})

	test('the pull reports the last receipt sequence of this device', async () => {
		const s = await store()
		await push(s.device.token, [orderEntry(2, s, { receiptNo: `${s.device.code}-000042` })])

		const res = await GET('/pos/sync/pull', {
			headers: { authorization: `Device ${s.device.token}` },
		})
		expect((await json(res)).data.lastReceiptSeq).toBe(42)
	})

	// ─── Conflict flags (ADR-0023 §6) ───

	describe('conflict flags', () => {
		/** Logs in a new user holding the seeded role `roleCode` at `locationId`. */
		async function staffLogin(
			locationId: number,
			roleCode: string,
		): Promise<{ id: number; token: string }> {
			const id = await createStoreStaff(locationId, roleCode)
			const passwordHash = await Bun.password.hash('password123', { algorithm: 'bcrypt', cost: 4 })
			const [user] = await db
				.update(users)
				.set({ passwordHash })
				.where(eq(users.id, id))
				.returning({ username: users.username })
			return { id, token: await loginAs(user?.username ?? '') }
		}

		async function flagged(token: string, locationId: number): Promise<string[]> {
			const res = await GET('/pos/order/list', {
				token,
				locationId,
				query: { locationId: String(locationId), page: '1', limit: '50', flagged: 'true' },
			})
			expect(res.status).toBe(200)
			return ((await json(res)).data as Array<{ orderNo: string }>).map((row) => row.orderNo)
		}

		async function flaggedCount(token: string, locationId: number): Promise<number> {
			const res = await GET('/company/notifications', {
				token,
				query: { locationId: String(locationId) },
			})
			expect(res.status).toBe(200)
			const items = (await json(res)).data.items as Array<{ kind: string; count: number }>
			return items.find((item) => item.kind === 'flagged_order')?.count ?? 0
		}

		function review(token: string, locationId: number, orderId: number): Promise<Response> {
			return POST(`/pos/orders/${orderId}/review`, { token, locationId })
		}

		/** 50000 applied against the server's 55500. */
		const shortPayment = (s: Store) => [{ paymentMethodId: s.cashId, amount: '50000' }]
		const staleTotals = {
			subtotal: '54000',
			discountAmount: '0',
			taxAmount: '5940',
			total: '59940',
		}

		test('a clean order carries no flag', async () => {
			const s = await store()
			const entry = orderEntry(2, s)
			const body = await push(s.device.token, [entry])
			expect(body.results).toEqual([{ seq: 2, status: 'applied', serverId: expect.any(Number) }])
			expect(await orderByClientId(entry.clientId)).toMatchObject({
				flags: [],
				flagsReviewedAt: null,
				flagsReviewedBy: null,
			})
		})

		test('a sold-out or an inactive item flags item_unavailable', async () => {
			const s = await store()
			await db.update(menuItems).set({ isSoldOut: true }).where(eq(menuItems.id, s.itemId))
			const soldOut = orderEntry(2, s)
			const inactiveItemId = await menuItem(s.locationId, '25000')
			await db.update(menuItems).set({ status: 'inactive' }).where(eq(menuItems.id, inactiveItemId))
			const inactive = orderEntry(3, s, {
				receiptNo: `${s.device.code}-000002`,
				lines: [
					{
						menuItemId: inactiveItemId,
						qty: '2.000000',
						unitPrice: '25000',
						modifierTotal: '0',
						lineTotal: '50000',
					},
				],
			})

			const body = await push(s.device.token, [soldOut, inactive])
			expect(body.results).toEqual([
				{ seq: 2, status: 'applied', serverId: expect.any(Number), flags: ['item_unavailable'] },
				{ seq: 3, status: 'applied', serverId: expect.any(Number), flags: ['item_unavailable'] },
			])
			expect((await orderByClientId(soldOut.clientId))?.flags).toEqual(['item_unavailable'])
			expect((await orderByClientId(inactive.clientId))?.flags).toEqual(['item_unavailable'])
		})

		test('tablet totals other than the server totals flag totals_mismatch', async () => {
			const s = await store()
			const entry = orderEntry(2, s, {
				payments: [{ paymentMethodId: s.cashId, amount: '59940' }],
				totals: staleTotals,
			})
			const body = await push(s.device.token, [entry])
			expect(body.results[0]?.flags).toEqual(['totals_mismatch'])
			expect((await orderByClientId(entry.clientId))?.flags).toEqual(['totals_mismatch'])
		})

		test('applied payments below the server total flag payment_short', async () => {
			const s = await store()
			const entry = orderEntry(2, s, { payments: shortPayment(s) })
			const body = await push(s.device.token, [entry])
			expect(body.results[0]?.flags).toEqual(['payment_short'])
			expect((await orderByClientId(entry.clientId))?.flags).toEqual(['payment_short'])
		})

		test('several clashes are stored together in the flag list order; a retry is unflagged in the response', async () => {
			const s = await store()
			await db.update(menuItems).set({ isSoldOut: true }).where(eq(menuItems.id, s.itemId))
			const entry = orderEntry(2, s, { payments: shortPayment(s), totals: staleTotals })
			const body = await push(s.device.token, [entry])
			const flags = ['item_unavailable', 'totals_mismatch', 'payment_short']
			expect(body.results[0]?.flags).toEqual(flags)
			expect((await orderByClientId(entry.clientId))?.flags).toEqual(flags)

			const again = await push(s.device.token, [{ ...entry, seq: 3 }])
			expect(again.results).toEqual([
				{ seq: 3, status: 'duplicate', serverId: body.results[0]?.serverId ?? 0 },
			])
		})

		test('a manager reviews a flagged order: the notification count and the flagged list drop it', async () => {
			const s = await store()
			const short = orderEntry(2, s, { payments: shortPayment(s) })
			const mismatch = orderEntry(3, s, {
				receiptNo: `${s.device.code}-000002`,
				payments: [{ paymentMethodId: s.cashId, amount: '59940' }],
				totals: staleTotals,
			})
			const clean = orderEntry(4, s, { receiptNo: `${s.device.code}-000003` })
			const body = await push(s.device.token, [short, mismatch, clean])
			const [shortId, mismatchId, cleanId] = body.results.map((row) => row.serverId)
			const { id: managerId, token: manager } = await staffLogin(s.locationId, 'manager')
			const { token: cashier } = await staffLogin(s.locationId, 'cashier')

			expect(await flaggedCount(owner, s.locationId)).toBe(2)
			expect(await flaggedCount(manager, s.locationId)).toBe(2)
			// The cashier may read orders but not review them: no notification for it.
			expect(await flaggedCount(cashier, s.locationId)).toBe(0)
			expect((await flagged(manager, s.locationId)).toSorted()).toEqual(
				[`${s.device.code}-000001`, `${s.device.code}-000002`].toSorted(),
			)

			await expectError(await review(cashier, s.locationId, shortId ?? 0), 403, 'PERMISSION_DENIED')

			const reviewed = await review(manager, s.locationId, shortId ?? 0)
			expect(reviewed.status).toBe(200)
			expect((await json(reviewed)).data).toEqual({ id: shortId })

			const [stored] = await db
				.select()
				.from(orders)
				.where(eq(orders.id, shortId ?? 0))
			expect(stored).toMatchObject({
				flags: ['payment_short'],
				flagsReviewedAt: expect.any(Date),
				flagsReviewedBy: managerId,
			})
			const [entryRow] = await db
				.select()
				.from(auditLogs)
				.where(
					and(
						eq(auditLogs.module, 'pos-order'),
						eq(auditLogs.entityId, shortId ?? 0),
						eq(auditLogs.action, 'review'),
					),
				)
			expect(entryRow).toMatchObject({
				userId: managerId,
				module: 'pos-order',
				entity: 'order',
				locationId: s.locationId,
				newValues: expect.objectContaining({ flags: ['payment_short'] }),
			})

			expect(await flaggedCount(owner, s.locationId)).toBe(1)
			expect(await flaggedCount(manager, s.locationId)).toBe(1)
			expect(await flagged(manager, s.locationId)).toEqual([`${s.device.code}-000002`])

			// The detail still shows the flags, now reviewed.
			const detail = await GET('/pos/order/detail', {
				token: manager,
				locationId: s.locationId,
				query: { id: String(shortId) },
			})
			expect((await json(detail)).data).toMatchObject({
				flags: ['payment_short'],
				flagsReviewedAt: expect.any(String),
				flagsReviewedBy: managerId,
			})

			// Reviewed once only; an order without flags has nothing to review.
			await expectError(
				await review(manager, s.locationId, shortId ?? 0),
				409,
				'ORDER_FLAGS_ALREADY_REVIEWED',
			)
			await expectError(await review(manager, s.locationId, cleanId ?? 0), 400, 'ORDER_NOT_FLAGGED')

			const last = await review(owner, s.locationId, mismatchId ?? 0)
			expect(last.status).toBe(200)
			expect(await flaggedCount(owner, s.locationId)).toBe(0)
			expect(await flagged(owner, s.locationId)).toEqual([])
		})

		test("a manager of another Store cannot review this Store's order nor see its count", async () => {
			const s = await store()
			const body = await push(s.device.token, [orderEntry(2, s, { payments: shortPayment(s) })])
			const orderId = body.results[0]?.serverId ?? 0
			const elsewhere = await createLocation(owner, 'store')
			const { token: manager } = await staffLogin(elsewhere, 'manager')

			expect(await flaggedCount(manager, s.locationId)).toBe(0)
			await expectError(await review(manager, elsewhere, orderId), 403, 'PERMISSION_DENIED')
			expect(await flaggedCount(owner, s.locationId)).toBe(1)
		})

		test('a later revision after review reopens it on a new flag and keeps it on the same flags', async () => {
			const s = await store()
			const soupId = await menuItem(s.locationId, '10000')
			await db.update(menuItems).set({ isSoldOut: true }).where(eq(menuItems.id, s.itemId))
			const soup = {
				menuItemId: soupId,
				qty: '1.000000',
				unitPrice: '10000',
				modifierTotal: '0',
				lineTotal: '10000',
			}
			const coffee = {
				menuItemId: s.itemId,
				qty: '2.000000',
				modifierOptionIds: [s.optionId],
				unitPrice: '25000',
				modifierTotal: '10000',
				lineTotal: '50000',
			}
			const rev1 = orderEntry(2, s, {
				lines: [coffee, soup],
				payments: [{ paymentMethodId: s.cashId, amount: '66600' }],
				totals: { subtotal: '60000', discountAmount: '0', taxAmount: '6600', total: '66600' },
			})
			const first = await push(s.device.token, [rev1])
			const orderId = first.results[0]?.serverId ?? 0
			expect(first.results[0]?.flags).toEqual(['item_unavailable'])
			const { id: managerId, token: manager } = await staffLogin(s.locationId, 'manager')
			expect((await review(manager, s.locationId, orderId)).status).toBe(200)

			// Voiding the soup with matching totals: still only item_unavailable, review stands.
			const rev2 = revise(rev1, 3, {
				lines: [coffee, { ...soup, void: voidBy(managerId) }],
				totals: { subtotal: '50000', discountAmount: '0', taxAmount: '5500', total: '55500' },
			})
			const second = await push(s.device.token, [rev2])
			expect(second.results).toEqual([
				{ seq: 3, status: 'applied', serverId: orderId, flags: ['item_unavailable'] },
			])
			expect(await orderByClientId(rev1.clientId)).toMatchObject({
				flags: ['item_unavailable'],
				flagsReviewedAt: expect.any(Date),
				flagsReviewedBy: managerId,
			})
			expect(await flaggedCount(manager, s.locationId)).toBe(0)

			// Voiding the order with totals the server does not have: totals_mismatch is new.
			const rev3 = revise(rev2, 4, {
				status: 'voided',
				void: voidBy(managerId, 'Wrong table'),
				totals: { subtotal: '50000', discountAmount: '0', taxAmount: '5500', total: '1' },
			})
			const third = await push(s.device.token, [rev3])
			expect(third.results).toEqual([
				{
					seq: 4,
					status: 'applied',
					serverId: orderId,
					flags: ['item_unavailable', 'totals_mismatch'],
				},
			])
			expect(await orderByClientId(rev1.clientId)).toMatchObject({
				status: 'voided',
				flags: ['item_unavailable', 'totals_mismatch'],
				flagsReviewedAt: null,
				flagsReviewedBy: null,
			})
			expect(await flaggedCount(manager, s.locationId)).toBe(1)
		})
	})

	describe('vouchers, discounts and voids', () => {
		const discounted = {
			subtotal: '50000',
			discountAmount: '5000',
			taxAmount: '4950',
			total: '49950',
		}

		async function voidLog(orderId: number) {
			return db
				.select({ userId: auditLogs.userId, summary: auditLogs.summary })
				.from(auditLogs)
				.where(
					and(
						eq(auditLogs.module, 'pos-order'),
						eq(auditLogs.entityId, orderId),
						eq(auditLogs.entity, 'order'),
					),
				)
		}

		async function movementsOf(orderId: number) {
			return db
				.select({
					materialId: stockMovements.materialId,
					type: stockMovements.type,
					quantity: stockMovements.quantity,
				})
				.from(stockMovements)
				.where(
					and(eq(stockMovements.referenceType, 'order'), eq(stockMovements.referenceId, orderId)),
				)
		}

		test('a voucher over its limit, expired, inactive or below its minimum is applied, counted and flagged', async () => {
			const s = await store()
			const promos = [
				await voucher('5000', { usageLimit: 1, usageCount: 1 }),
				await voucher('5000', { validUntil: new Date('2026-12-30T00:00:00Z') }),
				await voucher('5000', { isActive: false }),
				await voucher('5000', { minPurchase: '60000' }),
			]
			const entries = promos.map((promo, index) =>
				orderEntry(index + 2, s, {
					receiptNo: `${s.device.code}-00000${index + 1}`,
					voucherCode: promo.code,
					payments: [{ paymentMethodId: s.cashId, amount: '49950' }],
					totals: discounted,
				}),
			)

			const body = await push(s.device.token, entries)
			expect(body.results).toEqual(
				entries.map((entry) => ({
					seq: entry.seq,
					status: 'applied',
					serverId: expect.any(Number),
					flags: ['voucher_invalid'],
				})),
			)
			for (const [index, promo] of promos.entries()) {
				expect(await orderByClientId(entries[index]?.clientId ?? '')).toMatchObject({
					voucherId: promo.id,
					voucherCode: promo.code,
					discountAmount: '5000',
					total: '49950',
					flags: ['voucher_invalid'],
				})
			}
			expect(await Promise.all(promos.map((promo) => usageCount(promo.id)))).toEqual([2, 1, 1, 1])
		})

		test('the voucher is checked at the time the tablet sold the order', async () => {
			const s = await store()
			// Valid at orderedAt (02:00), expired by the time it is pushed.
			const promo = await voucher('5000', {
				validFrom: new Date('2026-12-31T01:30:00Z'),
				validUntil: new Date('2026-12-31T02:30:00Z'),
			})
			const entry = orderEntry(2, s, {
				voucherCode: promo.code,
				payments: [{ paymentMethodId: s.cashId, amount: '49950' }],
				totals: discounted,
			})
			const body = await push(s.device.token, [entry])
			expect(body.results).toEqual([{ seq: 2, status: 'applied', serverId: expect.any(Number) }])
			expect(await usageCount(promo.id)).toBe(1)
		})

		test('an unknown voucher code gives no discount and flags voucher_invalid', async () => {
			const s = await store()
			const code = `NOPE${uniqueSuffix()}`.toUpperCase()
			const entry = orderEntry(2, s, { voucherCode: code })
			const body = await push(s.device.token, [entry])
			expect(body.results).toEqual([
				{ seq: 2, status: 'applied', serverId: expect.any(Number), flags: ['voucher_invalid'] },
			])
			expect(await orderByClientId(entry.clientId)).toMatchObject({
				voucherId: null,
				voucherCode: code,
				discountAmount: '0',
				total: '55500',
				flags: ['voucher_invalid'],
			})
		})

		test('line and order discounts are priced by the server with the voucher', async () => {
			const s = await store()
			const promo = await voucher('5000')
			// Line 50000 - 10% = 45000; voucher 5000; 10% of the 40000 left = 4000; tax 11% of 36000.
			const entry = orderEntry(2, s, {
				voucherCode: promo.code,
				lines: [
					{
						menuItemId: s.itemId,
						qty: '2.000000',
						modifierOptionIds: [s.optionId],
						unitPrice: '25000',
						modifierTotal: '10000',
						discount: { type: 'percent', value: '10' },
						discountAmount: '5000',
						lineTotal: '45000',
					},
				],
				payments: [{ paymentMethodId: s.cashId, amount: '39960' }],
				totals: { subtotal: '45000', discountAmount: '9000', taxAmount: '3960', total: '39960' },
				payload: { discount: { type: 'percent', value: '10' } },
			})
			const body = await push(s.device.token, [entry])
			expect(body.results).toEqual([{ seq: 2, status: 'applied', serverId: expect.any(Number) }])
			const order = await orderByClientId(entry.clientId)
			expect(order).toMatchObject({
				subtotal: '45000',
				discountAmount: '9000',
				taxAmount: '3960',
				total: '39960',
				discountType: 'percent',
				discountValue: '10.00',
				voucherId: promo.id,
			})
			const [line] = await db
				.select()
				.from(orderLines)
				.where(eq(orderLines.orderId, order?.id ?? 0))
			expect(line).toMatchObject({
				discountType: 'percent',
				discountValue: '10.00',
				discountAmount: '5000',
				lineTotal: '45000',
				status: 'active',
			})
		})

		test('a cashier without discount.apply cannot push a discount', async () => {
			const s = await store()
			const roleCode = `till-${uniqueSuffix()}`
			await db.insert(roles).values({
				code: roleCode,
				name: `Till ${roleCode}`,
				isSystem: false,
				permissions: ['order.create', 'payment.create', 'shift.open', 'shift.close'],
			})
			const tillId = await createStoreStaff(s.locationId, roleCode)
			const shiftClientId = Bun.randomUUIDv7()
			await push(s.device.token, [
				{
					seq: 1,
					kind: 'shift.open',
					clientId: shiftClientId,
					cashierId: tillId,
					revision: 1,
					payload: { openingCash: '0', openedAt },
				},
			])
			const entry = {
				...orderEntry(2, s, {
					shiftClientId,
					payload: { discount: { type: 'fixed', value: '1000' } },
				}),
				cashierId: tillId,
			}
			const body = await push(s.device.token, [entry])
			expect(body).toEqual({
				results: [],
				stoppedAt: { seq: 2, code: 'PERMISSION_DENIED', message: expect.any(String) },
			})
			expect(await orderByClientId(entry.clientId)).toBeUndefined()

			// Without the discount the same cashier sells.
			const plain = { ...orderEntry(3, s, { shiftClientId }), cashierId: tillId }
			expect((await push(s.device.token, [plain])).results[0]?.status).toBe('applied')
		})

		test('a full void of a completed order reverses its stock and voucher use once', async () => {
			const s = await store()
			const materialId = await recipeMaterial(s.locationId, s.itemId, '1', '10')
			const promo = await voucher('5000')
			const managerId = await createStoreStaff(s.locationId, 'manager')
			const rev1 = orderEntry(2, s, {
				voucherCode: promo.code,
				payments: [{ paymentMethodId: s.cashId, amount: '49950' }],
				totals: discounted,
			})
			const first = await push(s.device.token, [rev1])
			const orderId = first.results[0]?.serverId ?? 0
			expect(await balance(materialId, s.locationId)).toBe('8.000000')
			expect(await usageCount(promo.id)).toBe(1)

			const rev2 = revise(rev1, 3, { status: 'voided', void: voidBy(managerId, 'Wrong order') })
			const voided = await push(s.device.token, [rev2])
			expect(voided).toEqual({ results: [{ seq: 3, status: 'applied', serverId: orderId }] })
			expect(await orderByClientId(rev1.clientId)).toMatchObject({
				status: 'voided',
				clientRevision: 2,
				notes: 'Wrong order',
				updatedBy: managerId,
				total: '49950',
			})
			expect(await balance(materialId, s.locationId)).toBe('10.000000')
			expect(await usageCount(promo.id)).toBe(0)
			expect((await movementsOf(orderId)).toSorted((a, b) => a.type.localeCompare(b.type))).toEqual(
				[
					{ materialId, type: 'return_in', quantity: '2.000000' },
					{ materialId, type: 'sales', quantity: '2.000000' },
				],
			)
			expect(await voidLog(orderId)).toContainEqual({
				userId: managerId,
				summary: expect.stringContaining('Wrong order'),
			})

			// The response was lost: the void revision again, and twice at once.
			const again = await push(s.device.token, [{ ...rev2, seq: 4 }])
			expect(again).toEqual({ results: [{ seq: 4, status: 'duplicate', serverId: orderId }] })
			const both = await Promise.all([
				push(s.device.token, [{ ...rev2, seq: 5 }]),
				push(s.device.token, [{ ...rev2, seq: 5 }]),
			])
			expect(both.map((body) => body.results[0]?.status)).toEqual(['duplicate', 'duplicate'])
			expect(await balance(materialId, s.locationId)).toBe('10.000000')
			expect(await usageCount(promo.id)).toBe(0)
			expect(await movementsOf(orderId)).toHaveLength(2)

			// A voided order is never completed again.
			const after = await push(s.device.token, [
				revise(rev2, 6, { status: 'completed', void: null }),
			])
			expect(after.stoppedAt).toEqual({
				seq: 6,
				code: 'ORDER_REVISION_REFUSED',
				message: expect.any(String),
			})
		})

		test('voiding twice at once from two revisions reverses once', async () => {
			const s = await store()
			const materialId = await recipeMaterial(s.locationId, s.itemId, '1', '10')
			const managerId = await createStoreStaff(s.locationId, 'manager')
			const rev1 = orderEntry(2, s)
			await push(s.device.token, [rev1])
			const rev2 = revise(rev1, 3, { status: 'voided', void: voidBy(managerId) })
			const [a, b] = await Promise.all([push(s.device.token, [rev2]), push(s.device.token, [rev2])])
			const statuses = [a.results[0]?.status ?? '', b.results[0]?.status ?? '']
			expect(statuses.toSorted((x, y) => x.localeCompare(y))).toEqual(['applied', 'duplicate'])
			expect(await balance(materialId, s.locationId)).toBe('10.000000')
		})

		test('the void is authorized by voidedBy: a cashier needs a manager with order.void here', async () => {
			const s = await store()
			const managerId = await createStoreStaff(s.locationId, 'manager')
			const elsewhere = await createStoreStaff(await createLocation(owner, 'store'), 'manager')
			const rev1 = orderEntry(2, s)
			await push(s.device.token, [rev1])

			const refusals = [
				[s.cashierId, 'PERMISSION_DENIED'],
				[elsewhere, 'PERMISSION_DENIED'],
				[2_000_000_000, 'SYNC_VOIDER_UNKNOWN'],
			] as const
			for (const [voider, code] of refusals) {
				const body = await push(s.device.token, [
					revise(rev1, 3, { status: 'voided', void: voidBy(voider) }),
				])
				expect(body.stoppedAt).toEqual({ seq: 3, code, message: expect.any(String) })
				expect(await orderByClientId(rev1.clientId)).toMatchObject({
					status: 'completed',
					clientRevision: 1,
				})
			}
			const lineVoid = await push(s.device.token, [
				revise(rev1, 3, {
					lines: (rev1.payload['lines'] as LineInput[]).map((line) => ({
						...line,
						void: voidBy(s.cashierId),
					})),
				}),
			])
			expect(lineVoid.stoppedAt?.code).toBe('PERMISSION_DENIED')

			const allowed = await push(s.device.token, [
				revise(rev1, 3, { status: 'voided', void: voidBy(managerId) }),
			])
			expect(allowed.results[0]?.status).toBe('applied')
		})

		test('a partial line void leaves the totals and reverses only that line stock', async () => {
			const s = await store()
			const coffeeBeans = await recipeMaterial(s.locationId, s.itemId, '1', '10')
			const soupId = await menuItem(s.locationId, '10000')
			const broth = await recipeMaterial(s.locationId, soupId, '2', '10')
			const managerId = await createStoreStaff(s.locationId, 'manager')
			const coffee = {
				menuItemId: s.itemId,
				qty: '2.000000',
				modifierOptionIds: [s.optionId],
				unitPrice: '25000',
				modifierTotal: '10000',
				lineTotal: '50000',
			}
			const soup = {
				menuItemId: soupId,
				qty: '1.000000',
				unitPrice: '10000',
				modifierTotal: '0',
				lineTotal: '10000',
			}
			const rev1 = orderEntry(2, s, {
				lines: [coffee, soup],
				payments: [{ paymentMethodId: s.cashId, amount: '66600' }],
				totals: { subtotal: '60000', discountAmount: '0', taxAmount: '6600', total: '66600' },
			})
			const first = await push(s.device.token, [rev1])
			const orderId = first.results[0]?.serverId ?? 0
			expect(await balance(broth, s.locationId)).toBe('8.000000')

			const rev2 = revise(rev1, 3, {
				lines: [coffee, { ...soup, void: voidBy(managerId, 'Spilled') }],
				totals: { subtotal: '50000', discountAmount: '0', taxAmount: '5500', total: '55500' },
			})
			expect(await push(s.device.token, [rev2])).toEqual({
				results: [{ seq: 3, status: 'applied', serverId: orderId }],
			})
			expect(await orderByClientId(rev1.clientId)).toMatchObject({
				status: 'completed',
				clientRevision: 2,
				subtotal: '50000',
				taxAmount: '5500',
				total: '55500',
				flags: [],
			})
			const lines = await db
				.select()
				.from(orderLines)
				.where(eq(orderLines.orderId, orderId))
				.orderBy(orderLines.id)
			expect(lines.map((line) => line.status)).toEqual(['active', 'voided'])
			expect(lines[1]).toMatchObject({
				voidReason: 'Spilled',
				voidedBy: managerId,
				voidedAt: new Date(voidedAt),
			})
			expect(await balance(coffeeBeans, s.locationId)).toBe('8.000000')
			expect(await balance(broth, s.locationId)).toBe('10.000000')

			// Again: nothing more is reversed. Then the whole order: only the coffee comes back.
			expect((await push(s.device.token, [{ ...rev2, seq: 4 }])).results[0]?.status).toBe(
				'duplicate',
			)
			const rev3 = revise(rev2, 5, { status: 'voided', void: voidBy(managerId) })
			expect((await push(s.device.token, [rev3])).results[0]?.status).toBe('applied')
			expect(await balance(coffeeBeans, s.locationId)).toBe('10.000000')
			expect(await balance(broth, s.locationId)).toBe('10.000000')
		})

		test('a later revision keeps the stored lines: no changed, added or restored line', async () => {
			const s = await store()
			const managerId = await createStoreStaff(s.locationId, 'manager')
			const rev1 = orderEntry(2, s)
			await push(s.device.token, [rev1])
			const [line] = rev1.payload['lines'] as LineInput[]
			if (!line) throw new Error('no line')

			const changed = [
				[{ ...line, qty: '3.000000' }],
				[line, line],
				[{ ...line, menuItemId: await menuItem(s.locationId, '20000') }],
			]
			for (const lines of changed) {
				const body = await push(s.device.token, [revise(rev1, 3, { lines })])
				expect(body.stoppedAt?.code).toBe('ORDER_REVISION_LINES_CHANGED')
			}

			await push(s.device.token, [
				revise(rev1, 3, { lines: [{ ...line, void: voidBy(managerId) }] }),
			])
			const restored = await push(s.device.token, [
				revise({ ...rev1, revision: 2 }, 4, { lines: [line] }),
			])
			expect(restored.stoppedAt?.code).toBe('ORDER_REVISION_LINES_CHANGED')
		})

		test('a later void revision of a voided order stores its reason and reverses nothing again', async () => {
			const s = await store()
			const materialId = await recipeMaterial(s.locationId, s.itemId, '1', '10')
			const promo = await voucher('5000')
			const managerId = await createStoreStaff(s.locationId, 'manager')
			const rev1 = orderEntry(2, s, {
				voucherCode: promo.code,
				payments: [{ paymentMethodId: s.cashId, amount: '49950' }],
				totals: discounted,
			})
			const orderId = (await push(s.device.token, [rev1])).results[0]?.serverId ?? 0
			expect(await usageCount(promo.id)).toBe(1)

			const rev2 = revise(rev1, 3, { status: 'voided', void: voidBy(managerId, 'Wrong order') })
			await push(s.device.token, [rev2])
			expect(await usageCount(promo.id)).toBe(0)
			expect(await balance(materialId, s.locationId)).toBe('10.000000')

			// The tablet corrects the reason: a new revision, still voided.
			const rev3 = revise(rev2, 4, { void: voidBy(managerId, 'Customer left') })
			expect(await push(s.device.token, [rev3])).toEqual({
				results: [{ seq: 4, status: 'applied', serverId: orderId }],
			})
			expect(await orderByClientId(rev1.clientId)).toMatchObject({
				status: 'voided',
				clientRevision: 3,
				notes: 'Customer left',
			})
			expect(await usageCount(promo.id)).toBe(0)
			expect(await balance(materialId, s.locationId)).toBe('10.000000')
			expect((await movementsOf(orderId)).map((m) => m.type).toSorted()).toEqual([
				'return_in',
				'sales',
			])
		})

		test('a voucher already at its limit at push is applied, counted and flagged', async () => {
			const s = await store()
			const promo = await voucher('5000', { usageLimit: 5, usageCount: 5 })
			const entry = orderEntry(2, s, {
				voucherCode: promo.code,
				payments: [{ paymentMethodId: s.cashId, amount: '49950' }],
				totals: discounted,
			})
			const body = await push(s.device.token, [entry])
			expect(body.results).toEqual([
				{ seq: 2, status: 'applied', serverId: expect.any(Number), flags: ['voucher_invalid'] },
			])
			expect(await orderByClientId(entry.clientId)).toMatchObject({
				voucherId: promo.id,
				discountAmount: '5000',
				total: '49950',
			})
			expect(await usageCount(promo.id)).toBe(6)
		})

		test('a later revision judges its own voucher: removed, replaced or below its minimum now', async () => {
			const s = await store()
			const managerId = await createStoreStaff(s.locationId, 'manager')
			const soupId = await menuItem(s.locationId, '10000')
			const coffee = {
				menuItemId: s.itemId,
				qty: '2.000000',
				modifierOptionIds: [s.optionId],
				unitPrice: '25000',
				modifierTotal: '10000',
				lineTotal: '50000',
			}
			const soup = {
				menuItemId: soupId,
				qty: '1.000000',
				unitPrice: '10000',
				modifierTotal: '0',
				lineTotal: '10000',
			}

			// An unknown code, then removed: no flag, nothing counted.
			const unknown = orderEntry(2, s, { voucherCode: `NOPE${uniqueSuffix()}`.toUpperCase() })
			expect((await push(s.device.token, [unknown])).results[0]?.flags).toEqual(['voucher_invalid'])
			const removed = revise(unknown, 3, { voucherCode: null })
			expect((await push(s.device.token, [removed])).results[0]).toEqual({
				seq: 3,
				status: 'applied',
				serverId: expect.any(Number),
			})
			expect(await orderByClientId(unknown.clientId)).toMatchObject({
				voucherId: null,
				voucherCode: null,
				flags: [],
			})

			// An over-limit voucher replaced by a valid one: its use moves, the flag goes.
			const full = await voucher('5000', { usageLimit: 1, usageCount: 1 })
			const valid = await voucher('2000')
			const overLimit = orderEntry(4, s, {
				receiptNo: `${s.device.code}-000002`,
				voucherCode: full.code,
				payments: [{ paymentMethodId: s.cashId, amount: '55500' }],
				totals: discounted,
			})
			expect((await push(s.device.token, [overLimit])).results[0]?.flags).toEqual([
				'voucher_invalid',
			])
			expect(await usageCount(full.id)).toBe(2)
			// 50000 - 2000 = 48000, tax 5280.
			const replaced = revise(overLimit, 5, {
				voucherCode: valid.code,
				totals: { subtotal: '50000', discountAmount: '2000', taxAmount: '5280', total: '53280' },
			})
			expect((await push(s.device.token, [replaced])).results[0]).toEqual({
				seq: 5,
				status: 'applied',
				serverId: expect.any(Number),
			})
			expect(await orderByClientId(overLimit.clientId)).toMatchObject({
				voucherId: valid.id,
				voucherCode: valid.code,
				discountAmount: '2000',
				total: '53280',
				flags: [],
			})
			expect([await usageCount(full.id), await usageCount(valid.id)]).toEqual([1, 1])

			// A valid voucher with a 55000 minimum; voiding the soup leaves 50000: flagged now,
			// and the voucher is not counted again.
			const minimum = await voucher('5000', { minPurchase: '55000' })
			const sale = orderEntry(6, s, {
				receiptNo: `${s.device.code}-000003`,
				voucherCode: minimum.code,
				lines: [coffee, soup],
				payments: [{ paymentMethodId: s.cashId, amount: '61050' }],
				totals: { subtotal: '60000', discountAmount: '5000', taxAmount: '6050', total: '61050' },
			})
			expect((await push(s.device.token, [sale])).results[0]?.flags).toBeUndefined()
			const below = revise(sale, 7, {
				lines: [coffee, { ...soup, void: voidBy(managerId) }],
				totals: discounted,
			})
			expect((await push(s.device.token, [below])).results[0]?.flags).toEqual(['voucher_invalid'])
			expect(await usageCount(minimum.id)).toBe(1)
		})

		test('a later revision keeps the sale prices and the voucher terms it was sold with', async () => {
			const s = await store()
			const managerId = await createStoreStaff(s.locationId, 'manager')
			const soupId = await menuItem(s.locationId, '10000')
			const promo = await voucher('10', { type: 'percentage', maxDiscount: '5000' })
			const coffee = {
				menuItemId: s.itemId,
				qty: '2.000000',
				modifierOptionIds: [s.optionId],
				unitPrice: '25000',
				modifierTotal: '10000',
				lineTotal: '50000',
			}
			const soup = {
				menuItemId: soupId,
				qty: '1.000000',
				unitPrice: '10000',
				modifierTotal: '0',
				lineTotal: '10000',
			}
			// 60000, 10% capped at 5000, tax 11% of 55000.
			const rev1 = orderEntry(2, s, {
				voucherCode: promo.code,
				lines: [coffee, soup],
				payments: [{ paymentMethodId: s.cashId, amount: '61050' }],
				totals: { subtotal: '60000', discountAmount: '5000', taxAmount: '6050', total: '61050' },
			})
			expect((await push(s.device.token, [rev1])).results[0]?.flags).toBeUndefined()

			// The voucher and the coffee price change after the sale.
			await db
				.update(vouchers)
				.set({ value: '20', maxDiscount: '20000' })
				.where(eq(vouchers.id, promo.id))
			await db.update(menuItems).set({ basePrice: '30000' }).where(eq(menuItems.id, s.itemId))

			// Soup voided: 50000 at the sale's 10% capped at 5000 (not 20% = 10000).
			const rev2 = revise(rev1, 3, {
				lines: [coffee, { ...soup, void: voidBy(managerId) }],
				totals: discounted,
			})
			expect((await push(s.device.token, [rev2])).results[0]).toEqual({
				seq: 3,
				status: 'applied',
				serverId: expect.any(Number),
			})
			expect(await orderByClientId(rev1.clientId)).toMatchObject({
				subtotal: '50000',
				discountAmount: '5000',
				taxAmount: '4950',
				total: '49950',
				flags: [],
			})
			expect(await usageCount(promo.id)).toBe(1)
		})

		test('a later revision keeps the tax rate the order was sold at', async () => {
			const s = await store()
			const managerId = await createStoreStaff(s.locationId, 'manager')
			const soupId = await menuItem(s.locationId, '10000')
			const coffee = {
				menuItemId: s.itemId,
				qty: '2.000000',
				modifierOptionIds: [s.optionId],
				unitPrice: '25000',
				modifierTotal: '10000',
				lineTotal: '50000',
			}
			const soup = {
				menuItemId: soupId,
				qty: '1.000000',
				unitPrice: '10000',
				modifierTotal: '0',
				lineTotal: '10000',
			}
			// 60000 at 11%.
			const rev1 = orderEntry(2, s, {
				lines: [coffee, soup],
				payments: [{ paymentMethodId: s.cashId, amount: '66600' }],
				totals: { subtotal: '60000', discountAmount: '0', taxAmount: '6600', total: '66600' },
			})
			expect((await push(s.device.token, [rev1])).results[0]?.flags).toBeUndefined()
			expect(await orderByClientId(rev1.clientId)).toMatchObject({ taxRate: '11.00' })

			// The company rate is shared by concurrent tests, so the sale is moved to 10% instead
			// of changing the rate: sold at 10%, the company rate now 11%.
			await db
				.update(orders)
				.set({ taxRate: '10.00', taxAmount: '6000', total: '66000' })
				.where(eq(orders.clientId, rev1.clientId))
			// Soup voided: 50000 at the sale's 10% (not the current 11% = 5500).
			const rev2 = revise(rev1, 3, {
				lines: [coffee, { ...soup, void: voidBy(managerId) }],
				totals: { subtotal: '50000', discountAmount: '0', taxAmount: '5000', total: '55000' },
			})
			expect((await push(s.device.token, [rev2])).results[0]).toEqual({
				seq: 3,
				status: 'applied',
				serverId: expect.any(Number),
			})
			expect(await orderByClientId(rev1.clientId)).toMatchObject({
				subtotal: '50000',
				taxAmount: '5000',
				total: '55000',
				taxRate: '10.00',
			})
		})

		test('a revision that replaces a voucher refreshes both vouchers in the cache', async () => {
			const s = await store()
			const old = await voucher('5000')
			const next = await voucher('2000')
			const cachedUsage = async (id: number) =>
				(
					await expectOk<{ usageCount: number }>(
						await GET(`/pos/voucher/detail?id=${id}`, { token: owner }),
						'voucher detail',
					)
				).usageCount
			const rev1 = orderEntry(2, s, {
				voucherCode: old.code,
				payments: [{ paymentMethodId: s.cashId, amount: '49950' }],
				totals: discounted,
			})
			await push(s.device.token, [rev1])
			expect([await cachedUsage(old.id), await cachedUsage(next.id)]).toEqual([1, 0])

			const rev2 = revise(rev1, 3, {
				voucherCode: next.code,
				totals: { subtotal: '50000', discountAmount: '2000', taxAmount: '5280', total: '53280' },
			})
			await push(s.device.token, [rev2])
			expect([await cachedUsage(old.id), await cachedUsage(next.id)]).toEqual([0, 1])
		})

		test('an order first pushed already voided is stored voided with no stock or voucher left used', async () => {
			const s = await store()
			const materialId = await recipeMaterial(s.locationId, s.itemId, '1', '10')
			const promo = await voucher('5000')
			const managerId = await createStoreStaff(s.locationId, 'manager')
			const entry = orderEntry(2, s, {
				voucherCode: promo.code,
				payments: [{ paymentMethodId: s.cashId, amount: '49950' }],
				totals: discounted,
				payload: { status: 'voided', void: voidBy(managerId) },
			})
			const body = await push(s.device.token, [entry])
			expect(body.results).toEqual([{ seq: 2, status: 'applied', serverId: expect.any(Number) }])
			expect(await orderByClientId(entry.clientId)).toMatchObject({ status: 'voided' })
			expect(await balance(materialId, s.locationId)).toBe('10.000000')
			expect(await usageCount(promo.id)).toBe(0)
		})

		test('a void needs its reason and voidedBy', async () => {
			const s = await store()
			const body = await push(s.device.token, [orderEntry(2, s, { payload: { status: 'voided' } })])
			expect(body.stoppedAt?.code).toBe('SYNC_PAYLOAD_INVALID')
		})
	})

	// ─── Dine-in and tables (ADR-0023 §9) ───

	describe('dine-in and tables', () => {
		const coffee = (s: Store): LineInput => ({
			menuItemId: s.itemId,
			qty: '2.000000',
			modifierOptionIds: [s.optionId],
			unitPrice: '25000',
			modifierTotal: '10000',
			lineTotal: '50000',
		})
		const coffeeTotals = {
			subtotal: '50000',
			discountAmount: '0',
			taxAmount: '5500',
			total: '55500',
		}

		async function diningTable(locationId: number): Promise<number> {
			const [row] = await db
				.insert(tables)
				.values({ locationId, number: `D-${uniqueSuffix()}`, capacity: 4 })
				.returning({ id: tables.id })
			if (!row) throw new Error('table insert failed')
			return row.id
		}

		/** Edits an item through the API, so the cached item detail the push prices from is fresh. */
		async function editItem(
			s: Store,
			itemId: number,
			changes: { basePrice?: string; isSoldOut?: boolean },
		): Promise<void> {
			const [item] = await db.select().from(menuItems).where(eq(menuItems.id, itemId))
			if (!item) throw new Error('no item')
			if (changes.basePrice) {
				const res = await PUT('/menu/item/update', {
					token: owner,
					locationId: s.locationId,
					body: {
						id: itemId,
						sku: item.sku,
						name: item.name,
						basePrice: changes.basePrice,
						status: item.status,
					},
				})
				expect(res.status).toBe(200)
			}
			if (changes.isSoldOut !== undefined) {
				const res = await POST('/menu/item/availability', {
					token: owner,
					locationId: s.locationId,
					body: { id: itemId, isSoldOut: changes.isSoldOut },
				})
				expect(res.status).toBe(200)
			}
		}

		async function tableStatus(id: number): Promise<string | undefined> {
			const [row] = await db.select({ status: tables.status }).from(tables).where(eq(tables.id, id))
			return row?.status
		}

		/** An open dine-in order on `tableId` (no payments, no completion time). */
		function openEntry(
			seq: number,
			s: Store,
			tableId: number,
			opts: Parameters<typeof orderEntry>[2] = {},
		): Entry {
			return orderEntry(seq, s, {
				tableId,
				...opts,
				payments: [],
				payload: { status: 'open', completedAt: null, ...opts.payload },
			})
		}

		const paid = (s: Store, amount: string) => ({
			status: 'completed',
			completedAt,
			payments: [{ paymentMethodId: s.cashId, amount, paidAt: completedAt }],
		})

		test('an open dine-in order is stored open on its table, which shows occupied', async () => {
			const s = await store()
			const materialId = await recipeMaterial(s.locationId, s.itemId, '1', '10')
			const tableId = await diningTable(s.locationId)
			const rev1 = openEntry(2, s, tableId)

			const body = await push(s.device.token, [rev1])
			expect(body).toEqual({
				results: [{ seq: 2, status: 'applied', serverId: expect.any(Number) }],
			})
			expect(await orderByClientId(rev1.clientId)).toMatchObject({
				type: 'dine_in',
				status: 'open',
				tableId,
				completedAt: null,
				total: '55500',
				flags: [],
			})
			expect(await tableStatus(tableId)).toBe('occupied')
			expect(await balance(materialId, s.locationId)).toBe('10.000000')
			expect(await salesMovements(body.results[0]?.serverId ?? 0)).toEqual([])

			// The pull shows the table occupied to every tablet of the Store.
			const pulled = await GET('/pos/sync/pull', {
				headers: { authorization: `Device ${s.device.token}` },
			})
			const pulledTables = (await json(pulled)).data.changes.tables as Array<{
				id: number
				status: string
			}>
			expect(pulledTables.find((t) => t.id === tableId)?.status).toBe('occupied')

			expect((await push(s.device.token, [{ ...rev1, seq: 3 }])).results[0]?.status).toBe(
				'duplicate',
			)
		})

		test('an open order takes no payment and a completed one needs its completion time', async () => {
			const s = await store()
			const tableId = await diningTable(s.locationId)
			const withPayment = orderEntry(2, s, {
				tableId,
				payload: { status: 'open', completedAt: null },
			})
			const noTime = orderEntry(2, s, { payload: { completedAt: null } })
			for (const entry of [withPayment, noTime]) {
				expect((await push(s.device.token, [entry])).stoppedAt?.code).toBe('SYNC_PAYLOAD_INVALID')
			}
		})

		test('a later revision adds lines priced from the current menu; stored lines keep their price', async () => {
			const s = await store()
			const tableId = await diningTable(s.locationId)
			const soupId = await menuItem(s.locationId, '10000')
			const rev1 = openEntry(2, s, tableId)
			const orderId = (await push(s.device.token, [rev1])).results[0]?.serverId ?? 0

			// The menu changes after the first lines were sent: coffee costs more and is sold out
			// now, soup costs 12000. The stored coffee keeps its price and raises no flag.
			await editItem(s, s.itemId, { basePrice: '30000', isSoldOut: true })
			await editItem(s, soupId, { basePrice: '12000' })
			const soup = {
				menuItemId: soupId,
				qty: '1.000000',
				unitPrice: '12000',
				modifierTotal: '0',
				lineTotal: '12000',
			}
			const rev2 = revise(rev1, 3, {
				lines: [coffee(s), soup],
				totals: { subtotal: '62000', discountAmount: '0', taxAmount: '6820', total: '68820' },
			})
			expect(await push(s.device.token, [rev2])).toEqual({
				results: [{ seq: 3, status: 'applied', serverId: orderId }],
			})
			expect(await orderByClientId(rev1.clientId)).toMatchObject({
				status: 'open',
				tableId,
				clientRevision: 2,
				subtotal: '62000',
				taxAmount: '6820',
				total: '68820',
				flags: [],
			})
			const lines = await db
				.select()
				.from(orderLines)
				.where(eq(orderLines.orderId, orderId))
				.orderBy(orderLines.id)
			expect(lines.map((l) => [l.menuItemId, l.unitPrice, l.lineTotal])).toEqual([
				[s.itemId, '25000', '50000'],
				[soupId, '12000', '12000'],
			])

			// A retry stores nothing twice.
			expect((await push(s.device.token, [{ ...rev2, seq: 4 }])).results[0]?.status).toBe(
				'duplicate',
			)
			expect(
				await db.select().from(orderLines).where(eq(orderLines.orderId, orderId)),
			).toHaveLength(2)

			// A new line of a sold-out item is a sale that happened: accepted and flagged.
			const rev3 = revise(rev2, 5, {
				lines: [
					coffee(s),
					soup,
					{
						...coffee(s),
						qty: '1.000000',
						unitPrice: '35000',
						modifierTotal: '5000',
						lineTotal: '35000',
					},
				],
				totals: { subtotal: '97000', discountAmount: '0', taxAmount: '10670', total: '107670' },
			})
			expect((await push(s.device.token, [rev3])).results[0]?.flags).toEqual(['item_unavailable'])
		})

		test('an open order keeps its stored lines in order: no changed or removed line', async () => {
			const s = await store()
			const tableId = await diningTable(s.locationId)
			const rev1 = openEntry(2, s, tableId)
			await push(s.device.token, [rev1])
			const soupId = await menuItem(s.locationId, '10000')
			const soup = {
				menuItemId: soupId,
				qty: '1.000000',
				unitPrice: '10000',
				modifierTotal: '0',
				lineTotal: '10000',
			}
			for (const lines of [[{ ...coffee(s), qty: '3.000000' }], [soup], [soup, coffee(s)]]) {
				const body = await push(s.device.token, [revise(rev1, 3, { lines })])
				expect(body.stoppedAt?.code).toBe('ORDER_REVISION_LINES_CHANGED')
			}
		})

		test('a move puts the order on the new table and frees the old one', async () => {
			const s = await store()
			const first = await diningTable(s.locationId)
			const second = await diningTable(s.locationId)
			const rev1 = openEntry(2, s, first)
			await push(s.device.token, [rev1])

			const rev2 = revise(rev1, 3, { tableId: second })
			expect((await push(s.device.token, [rev2])).results[0]?.status).toBe('applied')
			expect(await orderByClientId(rev1.clientId)).toMatchObject({ tableId: second, flags: [] })
			expect([await tableStatus(first), await tableStatus(second)]).toEqual([
				'available',
				'occupied',
			])
		})

		test("an open order cannot move to another Store's table", async () => {
			const s = await store()
			const tableId = await diningTable(s.locationId)
			const foreign = await diningTable(await createLocation(owner, 'store'))
			const rev1 = openEntry(2, s, tableId)
			await push(s.device.token, [rev1])

			const body = await push(s.device.token, [revise(rev1, 3, { tableId: foreign })])
			expect(body.stoppedAt?.code).toBe('TABLE_WRONG_LOCATION')
			expect(await orderByClientId(rev1.clientId)).toMatchObject({ tableId, clientRevision: 1 })
			expect(await tableStatus(foreign)).toBe('available')

			// A completed order keeps its table: a later revision naming another one changes nothing.
			const done = orderEntry(3, s, { tableId, receiptNo: `${s.device.code}-000002` })
			await push(s.device.token, [done])
			const later = revise(done, 4, { tableId: foreign })
			expect((await push(s.device.token, [later])).results[0]?.status).toBe('applied')
			expect(await orderByClientId(done.clientId)).toMatchObject({ tableId, clientRevision: 2 })
		})

		test('a table holding another open order: stored without a table and flagged table_clash', async () => {
			const s = await store()
			const tableId = await diningTable(s.locationId)
			const seated = openEntry(2, s, tableId)
			const late = openEntry(3, s, tableId, { receiptNo: `${s.device.code}-000002` })

			const body = await push(s.device.token, [seated, late])
			expect(body.results).toEqual([
				{ seq: 2, status: 'applied', serverId: expect.any(Number) },
				{ seq: 3, status: 'applied', serverId: expect.any(Number), flags: ['table_clash'] },
			])
			expect(await orderByClientId(seated.clientId)).toMatchObject({ tableId, flags: [] })
			expect(await orderByClientId(late.clientId)).toMatchObject({
				status: 'open',
				tableId: null,
				flags: ['table_clash'],
			})

			// The first order pays and leaves; the late one, still naming the table, now gets it.
			await push(s.device.token, [revise(seated, 4, paid(s, '55500'))])
			expect(await tableStatus(tableId)).toBe('available')
			const again = await push(s.device.token, [revise(late, 5, {})])
			expect(again.results).toEqual([
				{ seq: 5, status: 'applied', serverId: body.results[1]?.serverId ?? 0 },
			])
			expect(await orderByClientId(late.clientId)).toMatchObject({ tableId, flags: [] })
			expect(await tableStatus(tableId)).toBe('occupied')
		})

		test('a table taken by a transaction committing during the push clashes too', async () => {
			const s = await store()
			const tableId = await diningTable(s.locationId)
			const other = openEntry(2, s, tableId)
			// Seated elsewhere first, then moved onto the table by a transaction the push races.
			await push(s.device.token, [{ ...other, payload: { ...other.payload, tableId: null } }])
			const otherId = (await orderByClientId(other.clientId))?.id ?? 0
			const late = openEntry(3, s, tableId, { receiptNo: `${s.device.code}-000002` })

			const client = await pool.connect()
			let pushed: Promise<PushResult>
			try {
				await client.query('BEGIN')
				await client.query('UPDATE orders SET table_id = $1 WHERE id = $2', [tableId, otherId])
				pushed = push(s.device.token, [late])
				await waitUntilBlocking(client)
				await client.query('COMMIT')
			} catch (error) {
				await client.query('ROLLBACK')
				throw error
			} finally {
				client.release()
			}
			const body = await pushed
			expect(body.results).toEqual([
				{ seq: 3, status: 'applied', serverId: expect.any(Number), flags: ['table_clash'] },
			])
			expect(await orderByClientId(late.clientId)).toMatchObject({ tableId: null, status: 'open' })
		})

		test('a completed order never clashes, and leaves the table to the open order on it', async () => {
			const s = await store()
			const tableId = await diningTable(s.locationId)
			await push(s.device.token, [openEntry(2, s, tableId)])
			const done = orderEntry(3, s, { tableId, receiptNo: `${s.device.code}-000002` })

			const body = await push(s.device.token, [done])
			expect(body.results).toEqual([{ seq: 3, status: 'applied', serverId: expect.any(Number) }])
			expect(await orderByClientId(done.clientId)).toMatchObject({
				status: 'completed',
				tableId,
				flags: [],
			})
			expect(await tableStatus(tableId)).toBe('occupied')
		})

		test('completing an open order deducts stock and counts its voucher once, and frees the table', async () => {
			const s = await store()
			const materialId = await recipeMaterial(s.locationId, s.itemId, '1', '10')
			const promo = await voucher('5000')
			const tableId = await diningTable(s.locationId)
			const discounted = {
				subtotal: '50000',
				discountAmount: '5000',
				taxAmount: '4950',
				total: '49950',
			}
			const rev1 = openEntry(2, s, tableId, { voucherCode: promo.code, totals: discounted })
			const orderId = (await push(s.device.token, [rev1])).results[0]?.serverId ?? 0
			expect(await usageCount(promo.id)).toBe(0)

			const rev2 = revise(rev1, 3, paid(s, '49950'))
			expect(await push(s.device.token, [rev2])).toEqual({
				results: [{ seq: 3, status: 'applied', serverId: orderId }],
			})
			expect(await orderByClientId(rev1.clientId)).toMatchObject({
				status: 'completed',
				completedAt: new Date(completedAt),
				tableId,
				total: '49950',
				flags: [],
			})
			expect(await balance(materialId, s.locationId)).toBe('8.000000')
			expect(await usageCount(promo.id)).toBe(1)
			expect(await tableStatus(tableId)).toBe('available')

			const [a, b] = await Promise.all([
				push(s.device.token, [{ ...rev2, seq: 4 }]),
				push(s.device.token, [{ ...rev2, seq: 4 }]),
			])
			expect([a.results[0]?.status, b.results[0]?.status]).toEqual(['duplicate', 'duplicate'])
			expect(await salesMovements(orderId)).toEqual([{ materialId, quantity: '2.000000' }])
			expect(await usageCount(promo.id)).toBe(1)
			expect(await db.select().from(payments).where(eq(payments.orderId, orderId))).toHaveLength(1)
		})

		test('voiding an open order frees the table and reverses nothing', async () => {
			const s = await store()
			const materialId = await recipeMaterial(s.locationId, s.itemId, '1', '10')
			const managerId = await createStoreStaff(s.locationId, 'manager')
			const tableId = await diningTable(s.locationId)
			const rev1 = openEntry(2, s, tableId)
			const orderId = (await push(s.device.token, [rev1])).results[0]?.serverId ?? 0

			const rev2 = revise(rev1, 3, { status: 'voided', void: voidBy(managerId, 'Walked out') })
			expect((await push(s.device.token, [rev2])).results[0]?.status).toBe('applied')
			expect(await orderByClientId(rev1.clientId)).toMatchObject({
				status: 'voided',
				notes: 'Walked out',
				tableId,
			})
			expect(await tableStatus(tableId)).toBe('available')
			expect(await balance(materialId, s.locationId)).toBe('10.000000')
			expect(await salesMovements(orderId)).toEqual([])
			expect((await push(s.device.token, [{ ...rev2, seq: 4 }])).results[0]?.status).toBe(
				'duplicate',
			)
		})

		test('a later revision after review reopens it when table_clash appears', async () => {
			const s = await store()
			const taken = await diningTable(s.locationId)
			const free = await diningTable(s.locationId)
			await push(s.device.token, [openEntry(2, s, taken)])
			const stale = { subtotal: '50000', discountAmount: '0', taxAmount: '5500', total: '1' }
			const rev1 = openEntry(3, s, free, {
				receiptNo: `${s.device.code}-000002`,
				totals: stale,
			})
			const orderId = (await push(s.device.token, [rev1])).results[0]?.serverId ?? 0
			const reviewed = await POST(`/pos/orders/${orderId}/review`, {
				token: owner,
				locationId: s.locationId,
			})
			expect(reviewed.status).toBe(200)

			const rev2 = revise(rev1, 4, { tableId: taken })
			expect((await push(s.device.token, [rev2])).results[0]?.flags).toEqual([
				'totals_mismatch',
				'table_clash',
			])
			expect(await orderByClientId(rev1.clientId)).toMatchObject({
				tableId: null,
				flags: ['totals_mismatch', 'table_clash'],
				flagsReviewedAt: null,
				flagsReviewedBy: null,
			})
			// The table it left is free again.
			expect(await tableStatus(free)).toBe('available')
			expect((await push(s.device.token, [{ ...rev2, seq: 5 }])).results[0]?.status).toBe(
				'duplicate',
			)
		})

		test('a pushed order keeps table_clash after the totals fix while the table stays taken', async () => {
			const s = await store()
			const tableId = await diningTable(s.locationId)
			await push(s.device.token, [openEntry(2, s, tableId)])
			const rev1 = openEntry(3, s, tableId, { receiptNo: `${s.device.code}-000002` })
			await push(s.device.token, [rev1])
			const rev2 = revise(rev1, 4, { totals: coffeeTotals })
			expect((await push(s.device.token, [rev2])).results[0]?.flags).toEqual(['table_clash'])
		})

		describe('one tablet owns its open order', () => {
			const web = (s: Store, path: string, body: Record<string, unknown>) =>
				POST(`/pos/order/${path}`, { token: owner, locationId: s.locationId, body })

			/** Everything a refused web write must leave alone. */
			async function snapshot(orderId: number) {
				const [order] = await db.select().from(orders).where(eq(orders.id, orderId))
				const lines = await db.select().from(orderLines).where(eq(orderLines.orderId, orderId))
				const paid = await db.select().from(payments).where(eq(payments.orderId, orderId))
				return { order, lines, paid }
			}

			test('every web change is refused with 409 ORDER_DEVICE_BOUND and changes nothing; the tablet goes on', async () => {
				const s = await store()
				const materialId = await recipeMaterial(s.locationId, s.itemId, '1', '10')
				const promo = await voucher('5000')
				const plainTable = await diningTable(s.locationId)
				const voucherTable = await diningTable(s.locationId)
				const plain = openEntry(2, s, plainTable)
				const withVoucher = openEntry(3, s, voucherTable, {
					receiptNo: `${s.device.code}-000002`,
					voucherCode: promo.code,
					totals: { subtotal: '50000', discountAmount: '5000', taxAmount: '4950', total: '49950' },
				})
				const pushed = await push(s.device.token, [plain, withVoucher])
				const plainId = pushed.results[0]?.serverId ?? 0
				const voucherId = pushed.results[1]?.serverId ?? 0
				const before = [await snapshot(plainId), await snapshot(voucherId)]

				const attempts = [
					() =>
						web(s, 'lines/sync', { orderId: plainId, lines: [{ menuItemId: s.itemId, qty: 1 }] }),
					() => web(s, 'voucher/apply', { orderId: plainId, voucherCode: promo.code }),
					() => web(s, 'voucher/remove', { orderId: voucherId }),
					() => web(s, 'payment', { orderId: plainId, paymentMethodId: s.cashId, amount: 1000 }),
					() => web(s, 'complete', { orderId: plainId }),
					() => web(s, 'void', { orderId: plainId, reason: 'Taken over on the web' }),
				]
				for (const attempt of attempts) {
					await expectError(await attempt(), 409, 'ORDER_DEVICE_BOUND')
				}
				expect([await snapshot(plainId), await snapshot(voucherId)]).toEqual(before)
				expect([await tableStatus(plainTable), await tableStatus(voucherTable)]).toEqual([
					'occupied',
					'occupied',
				])

				// The tablet's next revision still applies: paid once, deducted once.
				const rev2 = revise(plain, 4, paid(s, '55500'))
				expect(await push(s.device.token, [rev2])).toEqual({
					results: [{ seq: 4, status: 'applied', serverId: plainId }],
				})
				expect(await orderByClientId(plain.clientId)).toMatchObject({ status: 'completed' })
				expect(await db.select().from(payments).where(eq(payments.orderId, plainId))).toHaveLength(
					1,
				)
				expect(await balance(materialId, s.locationId)).toBe('8.000000')
				expect(await tableStatus(plainTable)).toBe('available')
			})

			test('a completed tablet order voids on the web as before; a revoked tablet’s open order is taken over', async () => {
				const s = await store()
				const tableId = await diningTable(s.locationId)
				const sold = orderEntry(2, s)
				const open = openEntry(3, s, tableId, { receiptNo: `${s.device.code}-000002` })
				const pushed = await push(s.device.token, [sold, open])
				const soldId = pushed.results[0]?.serverId ?? 0
				const openId = pushed.results[1]?.serverId ?? 0

				expect((await web(s, 'void', { orderId: soldId, reason: 'Wrong order' })).status).toBe(200)
				expect(await orderByClientId(sold.clientId)).toMatchObject({ status: 'voided' })

				const pay = () =>
					web(s, 'payment', { orderId: openId, paymentMethodId: s.cashId, amount: 55500 })
				const deviceOf = async (id: number) =>
					(
						await json(
							await GET('/pos/order/detail', {
								token: owner,
								locationId: s.locationId,
								query: { id: String(id) },
							}),
						)
					).data.device
				await expectError(await pay(), 409, 'ORDER_DEVICE_BOUND')
				expect(await deviceOf(openId)).toEqual({
					id: s.device.id,
					code: s.device.code,
					revoked: false,
				})

				// Lost tablet: once revoked, the web pays and completes its open order.
				expect((await POST(`/pos/devices/${s.device.id}/revoke`, { token: owner })).status).toBe(
					200,
				)
				expect((await deviceOf(openId))?.revoked).toBe(true)
				expect((await pay()).status).toBe(200)
				expect((await web(s, 'complete', { orderId: openId })).status).toBe(200)
				expect(await orderByClientId(open.clientId)).toMatchObject({
					status: 'completed',
					tableId,
				})
				expect(await tableStatus(tableId)).toBe('available')
			})

			test('a re-pair committing while the web writes still refuses it: the device row is read for share', async () => {
				const s = await store()
				const tableId = await diningTable(s.locationId)
				const open = openEntry(2, s, tableId)
				const openId = (await push(s.device.token, [open])).results[0]?.serverId ?? 0
				expect((await POST(`/pos/devices/${s.device.id}/revoke`, { token: owner })).status).toBe(
					200,
				)

				const client = await pool.connect()
				try {
					// A re-pair un-revokes the device; not committed yet.
					await client.query('BEGIN')
					await client.query('UPDATE pos_devices SET revoked_at = NULL WHERE id = $1', [
						s.device.id,
					])
					const inFlight = web(s, 'payment', {
						orderId: openId,
						paymentMethodId: s.cashId,
						amount: 55500,
					})
					await waitUntilBlocking(client)
					await client.query('COMMIT')
					await expectError(await inFlight, 409, 'ORDER_DEVICE_BOUND')
				} finally {
					client.release()
				}
				expect(await db.select().from(payments).where(eq(payments.orderId, openId))).toEqual([])
			})
		})
	})
})
