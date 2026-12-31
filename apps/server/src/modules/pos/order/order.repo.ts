import { getTableColumns } from 'drizzle-orm'

import { orderLines, orders, payments, posDevices } from '@/db/schema/pos.ts'

import {
	allOf,
	eq,
	eqIf,
	gte,
	lte,
	searchAcross,
	sql,
	takeFirst,
	toLimitOffset,
	buildPaginationMeta,
} from '@/infra/database/index.ts'
import type { DbContext, SQL } from '@/infra/database/index.ts'
import { keyset, keysetOrderBy } from '@/infra/database/keyset.ts'
import type { WithCursorResult, WithPaginationResult } from '@/shared/types/pagination.ts'
import type { EntityRef } from '@/shared/types/utils.ts'

import { OrderFlagEnum, OrderVoucherTerms } from './order.contract.ts'
import type {
	OrderCursorFilterDto,
	OrderDetailDto,
	OrderDto,
	OrderFilterDto,
	OrderLineDto,
	OrderPaymentRecordDto,
} from './order.contract.ts'

/** Flagged and not reviewed yet; matches the partial index `orders_flags_unreviewed_idx`. */
const awaitingReview = sql`cardinality(${orders.flags}) > 0 AND ${orders.flagsReviewedAt} IS NULL`

function flaggedIf(flagged: boolean | undefined): SQL | undefined {
	if (flagged === undefined) return undefined
	return flagged ? awaitingReview : sql`NOT (${awaitingReview})`
}

/** Order list order (keyset and offset lists agree row-for-row). */
const orderSortKey = { timestamp: orders.orderedAt, id: orders.id }

// ─── Types ───

type OrderInsert = typeof orders.$inferInsert
type OrderUpdate = Partial<Omit<OrderInsert, 'id'>>
type OrderRow = typeof orders.$inferSelect

type OrderLineInsert = typeof orderLines.$inferInsert
type OrderLineRow = typeof orderLines.$inferSelect

type PaymentInsert = typeof payments.$inferInsert
type PaymentRow = typeof payments.$inferSelect

/** A pushed order's idempotency state (ADR-0023 §4). */
export interface DeviceOrderRef {
	id: number
	deviceId: number | null
	clientRevision: number | null
	status: OrderRow['status']
	voucherTerms: OrderVoucherTerms | null
	/** The tax rate the order was sold at. */
	taxRate: string | null
}

const deviceOrderRef = {
	id: orders.id,
	deviceId: orders.deviceId,
	clientRevision: orders.clientRevision,
	status: orders.status,
	voucherTerms: orders.voucherTerms,
	taxRate: orders.taxRate,
}

function toDeviceOrderRef(row: Omit<DeviceOrderRef, 'voucherTerms'> & { voucherTerms: unknown }) {
	return {
		...row,
		voucherTerms: row.voucherTerms === null ? null : OrderVoucherTerms.parse(row.voucherTerms),
	}
}

// ─── Mappers ───

function toOrderDto(
	row: Omit<
		OrderRow,
		'clientId' | 'deviceId' | 'clientRevision' | 'deviceTotals' | 'voucherTerms' | 'taxRate'
	>,
): OrderDto {
	return {
		id: row.id,
		orderNo: row.orderNo,
		locationId: row.locationId,
		tableId: row.tableId,
		shiftId: row.shiftId,
		type: row.type,
		status: row.status,
		subtotal: row.subtotal,
		discountAmount: row.discountAmount,
		taxAmount: row.taxAmount,
		total: row.total,
		voucherId: row.voucherId,
		voucherCode: row.voucherCode,
		discountType: row.discountType,
		discountValue: row.discountValue,
		source: row.source,
		externalRef: row.externalRef,
		notes: row.notes,
		orderedAt: row.orderedAt,
		completedAt: row.completedAt,
		flags: OrderFlagEnum.array().parse(row.flags),
		flagsReviewedAt: row.flagsReviewedAt,
		flagsReviewedBy: row.flagsReviewedBy,
		createdAt: row.createdAt,
		updatedAt: row.updatedAt,
		createdBy: row.createdBy,
		updatedBy: row.updatedBy,
	}
}

function toLineDto(row: OrderLineRow): OrderLineDto {
	return {
		id: row.id,
		orderId: row.orderId,
		menuItemId: row.menuItemId,
		menuItemName: row.menuItemName,
		quantity: row.quantity,
		unitPrice: row.unitPrice,
		modifiers: row.modifiers,
		modifierTotal: row.modifierTotal,
		discountAmount: row.discountAmount,
		lineTotal: row.lineTotal,
		status: row.status,
		notes: row.notes,
	}
}

function toPaymentDto(row: PaymentRow): OrderPaymentRecordDto {
	return {
		id: row.id,
		orderId: row.orderId,
		paymentMethodId: row.paymentMethodId,
		amount: row.amount,
		reference: row.reference,
		createdAt: row.createdAt,
	}
}

// ─── Interface ───

export interface IOrderRepo {
	readonly db: DbContext
	findById(id: number, db?: DbContext): Promise<OrderDto | undefined>
	/** Row-locks the order for the rest of the transaction (status transitions). */
	findByIdForUpdate(id: number, db: DbContext): Promise<OrderDto | undefined>
	findByExternalRef(externalRef: string, db?: DbContext): Promise<OrderDto | undefined>
	findByClientId(clientId: string, db?: DbContext): Promise<DeviceOrderRef | undefined>
	/** Row-locks a pushed order by its tablet client id. */
	findByClientIdForUpdate(clientId: string, db: DbContext): Promise<DeviceOrderRef | undefined>
	existsByOrderNo(orderNo: string, db: DbContext): Promise<boolean>
	/** Whether an open order other than `exceptId` sits at the table (`orders_table_open_uniq`). */
	tableHeldByOpenOrder(tableId: number, exceptId: number | null, db?: DbContext): Promise<boolean>
	/**
	 * The tablet that pushed the order, its device row read FOR SHARE until commit so a revoke
	 * or re-pair waits; undefined for a web order.
	 */
	lockDeviceOf(
		orderId: number,
		db: DbContext,
	): Promise<{ id: number; code: string; revokedAt: Date | null } | undefined>
	findDetailById(id: number, db?: DbContext): Promise<OrderDetailDto | undefined>
	findPage(filter: OrderFilterDto, db?: DbContext): Promise<WithPaginationResult<OrderDto>>
	findCursorPage(filter: OrderCursorFilterDto, db?: DbContext): Promise<WithCursorResult<OrderDto>>
	insert(data: OrderInsert, db?: DbContext): Promise<EntityRef | undefined>
	update(id: number, data: OrderUpdate, db?: DbContext): Promise<EntityRef | undefined>
	// Lines
	findLinesByOrderId(orderId: number, db?: DbContext): Promise<OrderLineDto[]>
	deleteLinesByOrderId(orderId: number, db?: DbContext): Promise<void>
	insertLines(lines: OrderLineInsert[], db?: DbContext): Promise<void>
	updateLine(id: number, data: Partial<OrderLineInsert>, db: DbContext): Promise<void>
	// Payments
	findPaymentsByOrderId(orderId: number, db?: DbContext): Promise<OrderPaymentRecordDto[]>
	insertPayment(data: PaymentInsert, db?: DbContext): Promise<EntityRef | undefined>
	sumPaymentsByOrderId(orderId: number, db?: DbContext): Promise<string>
}

// ─── Implementation ───

export class OrderRepo implements IOrderRepo {
	constructor(readonly db: DbContext) {}

	// ─── Order ───

	async findById(id: number, db: DbContext = this.db): Promise<OrderDto | undefined> {
		const row = await db.select().from(orders).where(eq(orders.id, id)).limit(1).then(takeFirst)
		return row ? toOrderDto(row) : undefined
	}

	async findByIdForUpdate(id: number, db: DbContext): Promise<OrderDto | undefined> {
		const row = await db
			.select()
			.from(orders)
			.where(eq(orders.id, id))
			.for('update')
			.limit(1)
			.then(takeFirst)
		return row ? toOrderDto(row) : undefined
	}

	async findByExternalRef(
		externalRef: string,
		db: DbContext = this.db,
	): Promise<OrderDto | undefined> {
		const row = await db
			.select()
			.from(orders)
			.where(eq(orders.externalRef, externalRef))
			.limit(1)
			.then(takeFirst)
		return row ? toOrderDto(row) : undefined
	}

	async findByClientId(
		clientId: string,
		db: DbContext = this.db,
	): Promise<DeviceOrderRef | undefined> {
		return db
			.select(deviceOrderRef)
			.from(orders)
			.where(eq(orders.clientId, clientId))
			.limit(1)
			.then((rows) => rows.map(toDeviceOrderRef).at(0))
	}

	async findByClientIdForUpdate(
		clientId: string,
		db: DbContext,
	): Promise<DeviceOrderRef | undefined> {
		return db
			.select(deviceOrderRef)
			.from(orders)
			.where(eq(orders.clientId, clientId))
			.for('update')
			.limit(1)
			.then((rows) => rows.map(toDeviceOrderRef).at(0))
	}

	async existsByOrderNo(orderNo: string, db: DbContext): Promise<boolean> {
		const row = await db
			.select({ id: orders.id })
			.from(orders)
			.where(eq(orders.orderNo, orderNo))
			.limit(1)
			.then(takeFirst)
		return row !== undefined
	}

	async tableHeldByOpenOrder(
		tableId: number,
		exceptId: number | null,
		db: DbContext = this.db,
	): Promise<boolean> {
		const row = await db
			.select({ id: orders.id })
			.from(orders)
			.where(
				allOf(
					eq(orders.tableId, tableId),
					eq(orders.status, 'open'),
					exceptId === null ? undefined : sql`${orders.id} <> ${exceptId}`,
				),
			)
			.limit(1)
			.then(takeFirst)
		return row !== undefined
	}

	async lockDeviceOf(
		orderId: number,
		db: DbContext,
	): Promise<{ id: number; code: string; revokedAt: Date | null } | undefined> {
		return db
			.select({ id: posDevices.id, code: posDevices.code, revokedAt: posDevices.revokedAt })
			.from(orders)
			.innerJoin(posDevices, eq(posDevices.id, orders.deviceId))
			.where(eq(orders.id, orderId))
			.for('share', { of: posDevices })
			.then(takeFirst)
	}

	async findDetailById(id: number, db: DbContext = this.db): Promise<OrderDetailDto | undefined> {
		const order = await this.findById(id, db)
		if (!order) return undefined

		const lines = await this.findLinesByOrderId(id, db)
		const paymentRecords = await this.findPaymentsByOrderId(id, db)
		const device = await db
			.select({ id: posDevices.id, code: posDevices.code, revokedAt: posDevices.revokedAt })
			.from(orders)
			.innerJoin(posDevices, eq(posDevices.id, orders.deviceId))
			.where(eq(orders.id, id))
			.then(takeFirst)

		return {
			...order,
			lines,
			payments: paymentRecords,
			device: device
				? { id: device.id, code: device.code, revoked: device.revokedAt !== null }
				: null,
		}
	}

	async findPage(
		filter: OrderFilterDto,
		db: DbContext = this.db,
	): Promise<WithPaginationResult<OrderDto>> {
		const where = this.#buildWhere(filter)
		const { limit, offset } = toLimitOffset(filter)

		const rows = await db
			.select({
				id: orders.id,
				orderNo: orders.orderNo,
				locationId: orders.locationId,
				tableId: orders.tableId,
				shiftId: orders.shiftId,
				type: orders.type,
				status: orders.status,
				subtotal: orders.subtotal,
				discountAmount: orders.discountAmount,
				taxAmount: orders.taxAmount,
				total: orders.total,
				voucherId: orders.voucherId,
				voucherCode: orders.voucherCode,
				discountType: orders.discountType,
				discountValue: orders.discountValue,
				source: orders.source,
				externalRef: orders.externalRef,
				notes: orders.notes,
				orderedAt: orders.orderedAt,
				completedAt: orders.completedAt,
				flags: orders.flags,
				flagsReviewedAt: orders.flagsReviewedAt,
				flagsReviewedBy: orders.flagsReviewedBy,
				createdAt: orders.createdAt,
				updatedAt: orders.updatedAt,
				createdBy: orders.createdBy,
				updatedBy: orders.updatedBy,
				rowCount: sql<number>`count(*) over()`.as('row_count'),
			})
			.from(orders)
			.where(where)
			.orderBy(...keysetOrderBy(orderSortKey))
			.limit(limit)
			.offset(offset)

		const total = rows[0]?.rowCount ?? 0
		return {
			data: rows.map((row) => toOrderDto(row)),
			meta: buildPaginationMeta(filter.page, filter.limit, total),
		}
	}

	async findCursorPage(
		filter: OrderCursorFilterDto,
		db: DbContext = this.db,
	): Promise<WithCursorResult<OrderDto>> {
		const page = keyset(filter, orderSortKey)
		const rows = await db
			.select({ ...getTableColumns(orders), cursorKey: page.sortKey })
			.from(orders)
			.where(allOf(this.#buildWhere(filter), page.where))
			.orderBy(...page.orderBy)
			.limit(page.limit)
		return page.page(rows, toOrderDto)
	}

	async insert(data: OrderInsert, db: DbContext = this.db): Promise<EntityRef | undefined> {
		const [result] = await db.insert(orders).values(data).returning({ id: orders.id })
		return result
	}

	async update(
		id: number,
		data: OrderUpdate,
		db: DbContext = this.db,
	): Promise<EntityRef | undefined> {
		const [result] = await db
			.update(orders)
			.set(data)
			.where(eq(orders.id, id))
			.returning({ id: orders.id })
		return result
	}

	// ─── Lines ───

	async findLinesByOrderId(orderId: number, db: DbContext = this.db): Promise<OrderLineDto[]> {
		const rows = await db
			.select()
			.from(orderLines)
			.where(eq(orderLines.orderId, orderId))
			.orderBy(sql`${orderLines.id} asc`)
		return rows.map(toLineDto)
	}

	async deleteLinesByOrderId(orderId: number, db: DbContext = this.db): Promise<void> {
		await db.delete(orderLines).where(eq(orderLines.orderId, orderId))
	}

	async insertLines(lines: OrderLineInsert[], db: DbContext = this.db): Promise<void> {
		if (lines.length === 0) return
		await db.insert(orderLines).values(lines)
	}

	async updateLine(id: number, data: Partial<OrderLineInsert>, db: DbContext): Promise<void> {
		await db.update(orderLines).set(data).where(eq(orderLines.id, id))
	}

	// ─── Payments ───

	async findPaymentsByOrderId(
		orderId: number,
		db: DbContext = this.db,
	): Promise<OrderPaymentRecordDto[]> {
		const rows = await db
			.select()
			.from(payments)
			.where(eq(payments.orderId, orderId))
			.orderBy(sql`${payments.createdAt} asc`)
		return rows.map(toPaymentDto)
	}

	async insertPayment(
		data: PaymentInsert,
		db: DbContext = this.db,
	): Promise<EntityRef | undefined> {
		const [result] = await db.insert(payments).values(data).returning({ id: payments.id })
		return result
	}

	async sumPaymentsByOrderId(orderId: number, db: DbContext = this.db): Promise<string> {
		const [result] = await db
			.select({
				total: sql<string>`coalesce(sum(${payments.amount}), '0')`,
			})
			.from(payments)
			.where(eq(payments.orderId, orderId))

		return result?.total ?? '0'
	}

	// ─── Private ───

	#buildWhere(filter: OrderFilterDto | OrderCursorFilterDto) {
		return allOf(
			eq(orders.locationId, filter.locationId),
			eqIf(orders.status, filter.status),
			eqIf(orders.shiftId, filter.shiftId),
			filter.dateFrom ? gte(orders.orderedAt, filter.dateFrom) : undefined,
			filter.dateTo ? lte(orders.orderedAt, filter.dateTo) : undefined,
			searchAcross(filter.q, [orders.orderNo]),
			flaggedIf(filter.flagged),
		)
	}
}
