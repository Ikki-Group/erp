import { CacheService } from '@/infra/cache/index.ts'
import type { CacheClient } from '@/infra/cache/index.ts'
import type { Tx } from '@/infra/database/index.ts'
import { PG_UNIQUE_VIOLATION, findPgError } from '@/infra/database/pg-errors.ts'
import { record } from '@/infra/otel/otel.ts'
import { auditEntryOf } from '@/shared/audit/audit.port.ts'
import type { AuditPort } from '@/shared/audit/audit.port.ts'
import { stampCreate, stampUpdate } from '@/shared/audit/stamp.ts'
import type { Actor } from '@/shared/auth/actor.ts'
import { Money } from '@/shared/domain/money.ts'
import { Qty } from '@/shared/domain/qty.ts'
import type { NumberingPort } from '@/shared/numbering/numbering.port.ts'
import type { WithCursorResult, WithPaginationResult } from '@/shared/types/pagination.ts'
import type { EntityRef } from '@/shared/types/utils.ts'
import type { UnitOfWork } from '@/shared/uow/uow.port.ts'
import { assertFound } from '@/shared/utils/index.ts'

import type { CompanyApi } from '@/modules/company/index.ts'
import type { LocationApi } from '@/modules/location/index.ts'
import type { MenuApi } from '@/modules/menu/index.ts'
import type { PaymentMethodApi } from '@/modules/payment-method/index.ts'

import type { ShiftService } from '../shift/shift.service.ts'
import type { TableService } from '../table/table.service.ts'
import type { DeviceVoucher, VoucherService } from '../voucher/voucher.service.ts'
import { calculateLineTotal, calculateOrderTotals, voucherDiscount } from './order.calculator.ts'
import type { DiscountInput, OrderTotalsResult } from './order.calculator.ts'
import type {
	OrderApplyVoucherDto,
	OrderCompleteDto,
	OrderCreateDto,
	OrderCursorFilterDto,
	OrderDetailDto,
	OrderDto,
	OrderFilterDto,
	OrderFlagEnum,
	OrderLineDto,
	OrderLineSyncDto,
	OrderPaymentDto,
	OrderRemoveVoucherDto,
	OrderTypeEnum,
	OrderVoidDto,
	OrderVoucherTerms,
} from './order.contract.ts'
import type { StockDeductor } from './order.deduction.ts'
import { deviceOrderFlags, reviewAfterRevision } from './order.flags.ts'
import { OrderError } from './order.internal.ts'
import type { DeviceOrderRef, IOrderRepo } from './order.repo.ts'

/** Partial unique index on orders.external_ref (see db/schema/pos.ts). */
const EXTERNAL_REF_CONSTRAINT = 'orders_external_ref_uniq'
/** One open order per table (see db/schema/pos.ts). */
const TABLE_OPEN_CONSTRAINT = 'orders_table_open_uniq'

// ─── Types ───

type MenuItemDetail = Awaited<ReturnType<MenuApi['itemDetail']>>
type LineInsert = Parameters<IOrderRepo['insertLines']>[0][number]

/** A void on the tablet: when, why and who authorized it (ADR-0023 §7). */
export interface DeviceVoid {
	at: Date
	reason: string
	/** The cashier, or the manager who entered their PIN; needs `order.void` at the Store. */
	by: number
}

/** A line as the tablet sold it: what to price, plus the tablet's own prices (audit only). */
interface DeviceOrderLine {
	menuItemId: number
	/** Positive quantity, up to 6 decimals. */
	qty: string
	modifierOptionIds: number[]
	notes: string | null
	discount: DiscountInput | null
	unitPrice: string
	modifierTotal: string
	discountAmount: string
	lineTotal: string
	void: DeviceVoid | null
}

/** A payment the tablet recorded: the applied amount (tender and change stay on the tablet). */
interface DeviceOrderPayment {
	paymentMethodId: number
	amount: string
	reference: string | null
	paidAt: Date
}

/** An open, completed or voided tablet order (push entry `order.upsert`), already validated. */
export interface DeviceOrder {
	locationId: number
	device: { id: number; code: string }
	clientId: string
	revision: number
	shiftClientId: string
	/** `<deviceCode>-<6 digits>`: the order number. */
	receiptNo: string
	type: OrderTypeEnum
	tableId: number | null
	status: 'open' | 'completed' | 'voided'
	/** The tablet's times: the order's business timestamps. `completedAt` is null while open. */
	orderedAt: Date
	completedAt: Date | null
	notes: string | null
	voucherCode: string | null
	/** Manual order discount. */
	discount: DiscountInput | null
	/** Set when `status` is `voided`. */
	void: DeviceVoid | null
	lines: DeviceOrderLine[]
	payments: DeviceOrderPayment[]
	/** The tablet's provisional totals, stored as `device_totals`. */
	totals: OrderTotalsResult
}

/** A tablet order priced from current menu data (`priceDeviceOrder`). */
export interface PricedDeviceOrder {
	lines: LineInsert[]
	/** The known voucher; null for none or an unknown code. */
	voucher: DeviceVoucher['voucher']
	/** Unknown code, or a voucher inactive, expired or below its minimum when sold. */
	voucherInvalid: boolean
	/** Inactive or expired when sold (kept in the order's voucher terms). */
	voucherLapsed: boolean
	/** The company tax rate the totals were priced at, kept on the order. */
	taxRate: string
	totals: OrderTotalsResult
	/** Per line: active, and its item sold out or inactive at pricing time (`item_unavailable`). */
	unavailable: boolean[]
}

/** Who a push entry acts as: the cashier, and whoever authorized each void. */
export interface DeviceOrderAccess {
	cashier: Actor
	/** The user named by a void, at the device's Store (the cashier, or a manager). */
	voider(userId: number): Promise<Actor>
}

export interface DeviceOrderWrite {
	id: number
	/** Already stored at this or a later revision: nothing was written. */
	duplicate: boolean
	/** The flags stored with this revision (ADR-0023 §6); empty for a duplicate. */
	flags: OrderFlagEnum[]
	/** Vouchers whose usage this write may have changed (the previous and the new one). */
	voucherIds: number[]
	/** Tables whose status may have changed (the one left and the one taken). */
	tableIds: number[]
}

/** Where an order sits after a write, and whether its named table was held by another. */
interface Seat {
	tableId: number | null
	clash: boolean
}

// ─── Dependencies ───

export interface OrderServiceDeps {
	uow: UnitOfWork
	audit: AuditPort
	numbering: NumberingPort
	shiftService: ShiftService
	tableService: TableService
	voucherService: VoucherService
	paymentMethodService: PaymentMethodApi['service']
	companyApi: CompanyApi
	menuItemDetail: MenuApi['itemDetail']
	locationService: LocationApi['service']
	stockDeductor: StockDeductor
}

// ─── Service ───

export class OrderService {
	private readonly cache: CacheService

	constructor(
		private readonly repo: IOrderRepo,
		cacheClient: CacheClient,
		private readonly deps: OrderServiceDeps,
	) {
		this.cache = CacheService.createWithDefaultKeys(cacheClient, 'pos-order')
	}

	// ─── Cached Reads ───

	async getById(id: number): Promise<OrderDto | undefined> {
		return this.cache.getOrSetWithSkip({
			key: this.cache.keys.byId(id),
			factory: () => this.repo.findById(id),
		})
	}

	// ─── Handlers ───

	async handleGetById(id: number, actor: Actor): Promise<OrderDto> {
		const order = assertFound(await this.getById(id), () => OrderError.notFound(id))
		actor.assertCan(order.locationId)
		return order
	}

	async handleDetail(id: number, actor: Actor): Promise<OrderDetailDto> {
		const detail = assertFound(await this.repo.findDetailById(id), () => OrderError.notFound(id))
		actor.assertCan(detail.locationId)
		return detail
	}

	async handleList(filter: OrderFilterDto): Promise<WithPaginationResult<OrderDto>> {
		return this.repo.findPage(filter)
	}

	async handleCursorList(filter: OrderCursorFilterDto): Promise<WithCursorResult<OrderDto>> {
		return this.repo.findCursorPage(filter)
	}

	// ─── Create ───

	/**
	 * Creates an open order. Idempotent per `externalRef`: a retry (sequential or
	 * concurrent) returns the existing order's ref without creating a second order.
	 */
	async handleCreate(data: OrderCreateDto, actor: Actor): Promise<EntityRef> {
		const { locationId, tableId, type, notes, externalRef } = data

		// 1. Validate active shift at location
		const shift = await this.deps.shiftService.findActive(actor.id, locationId)
		if (!shift) throw OrderError.noActiveShift(actor.id, locationId)

		if (tableId) {
			const table = await this.deps.tableService.getById(tableId)
			if (!table) throw OrderError.tableNotFound(tableId)
			if (table.locationId !== locationId) throw OrderError.tableWrongLocation(tableId, locationId)
		}

		// 2. Get location code for order number
		const location = await this.deps.locationService.handleGetById(locationId)

		// 3. Generate number, insert order, and audit atomically
		let created: { result: EntityRef; replayed: boolean }
		try {
			created = await this.deps.uow.run(async (tx) => {
				if (externalRef) {
					const existing = await this.repo.findByExternalRef(externalRef, tx)
					if (existing) {
						return { result: this.#replayExternalRef(existing, locationId), replayed: true }
					}
				}

				const orderNo = await this.deps.numbering.generate(
					{
						prefix: 'ORD',
						locationCode: location.code,
						locationId,
					},
					tx,
				)
				const result = await this.repo.insert(
					{
						orderNo,
						locationId,
						tableId: tableId ?? null,
						shiftId: shift.id,
						type,
						status: 'open',
						subtotal: '0',
						discountAmount: '0',
						taxAmount: '0',
						total: '0',
						externalRef: externalRef ?? null,
						notes: notes ?? null,
						...stampCreate(actor.id),
					},
					tx,
				)
				if (!result) throw OrderError.createFailed()

				await this.deps.audit.record(
					auditEntryOf(actor, {
						module: 'pos-order',
						entity: 'order',
						entityId: result.id,
						action: 'create',
						summary: `Created order ${orderNo} (${type}) at location #${locationId}`,
						newValues: { orderNo, type, tableId, shiftId: shift.id, externalRef },
					}),
					tx,
				)
				return { result, replayed: false }
			})
		} catch (error) {
			// A concurrent retry committed the same externalRef first: return its order.
			const pg = findPgError(error)
			if (
				!externalRef ||
				pg?.code !== PG_UNIQUE_VIOLATION ||
				pg.constraint !== EXTERNAL_REF_CONSTRAINT
			) {
				throw error
			}
			const existing = await this.repo.findByExternalRef(externalRef)
			if (!existing) throw error
			return this.#replayExternalRef(existing, locationId)
		}
		if (created.replayed) return created.result

		// 4. Update table status and invalidate cache after commit
		if (tableId) {
			await this.deps.tableService.updateStatus(tableId, 'occupied')
		}
		await this.cache.invalidateStandard()
		return created.result
	}

	// ─── Sync Lines ───

	async handleSyncLines(data: OrderLineSyncDto, actor: Actor): Promise<OrderDetailDto> {
		return record('order.syncLines', async () => {
			const { orderId, lines } = data

			// 1. Validate order exists and is open
			const order = await this.handleGetById(orderId, actor)
			if (order.status !== 'open') throw OrderError.notOpen(orderId)

			// 2. Resolve menu items and calculate prices
			const lineInserts: Parameters<IOrderRepo['insertLines']>[0] = []
			const lineTotals: string[] = []
			const currentQty = sumQtyByItem(
				(await this.repo.findLinesByOrderId(orderId))
					.filter((l) => l.status === 'active')
					.map((l) => ({ menuItemId: l.menuItemId, qty: l.quantity })),
			)
			const nextQty = sumQtyByItem(lines.map((l) => ({ menuItemId: l.menuItemId, qty: l.qty })))

			for (const line of lines) {
				// Fetch item detail (with modifier groups + options)
				const itemDetail = await this.deps.menuItemDetail(line.menuItemId)

				// Validate item belongs to same location
				if (itemDetail.locationId !== order.locationId) {
					throw OrderError.menuItemWrongLocation(line.menuItemId, order.locationId)
				}

				// A sold-out item may keep its existing lines but cannot gain quantity
				const current = currentQty.get(line.menuItemId) ?? Qty.zero()
				if (itemDetail.isSoldOut && nextQty.get(line.menuItemId)!.gt(current)) {
					throw OrderError.menuItemSoldOut(line.menuItemId)
				}

				const priced = this.#priceLine(orderId, itemDetail, {
					qty: String(line.qty),
					modifierOptionIds: line.modifierOptionIds ?? [],
					notes: line.notes ?? null,
				})
				lineTotals.push(priced.lineTotal)
				lineInserts.push(priced)
			}

			// 3. Replace lines, recalculate totals, and audit atomically
			const taxRate = await this.#getTaxRate()
			const discountAmount = order.discountAmount
			const totals = calculateOrderTotals({ lineTotals, discountAmount, taxRate })

			await this.deps.uow.run(async (tx) => {
				const current = await this.#lockForWeb(orderId, tx)
				if (current.status !== 'open') throw OrderError.notOpen(orderId)
				await this.repo.deleteLinesByOrderId(orderId, tx)
				await this.repo.insertLines(lineInserts, tx)

				const updateResult = await this.repo.update(
					orderId,
					{
						subtotal: totals.subtotal,
						discountAmount: totals.discountAmount,
						taxAmount: totals.taxAmount,
						total: totals.total,
						...stampUpdate(actor.id),
					},
					tx,
				)
				if (!updateResult) throw OrderError.updateFailed(orderId)

				await this.deps.audit.record(
					auditEntryOf(actor, {
						module: 'pos-order',
						entity: 'order',
						entityId: orderId,
						action: 'update',
						summary: `Synchronized lines for order #${orderId}`,
						newValues: { lineCount: lines.length, subtotal: totals.subtotal, total: totals.total },
					}),
					tx,
				)
			})

			await this.cache.invalidateStandard(orderId)
			return this.handleDetail(orderId, actor)
		})
	}

	// ─── Apply Voucher ───

	async handleApplyVoucher(data: OrderApplyVoucherDto, actor: Actor) {
		const { orderId, voucherCode } = data

		// 1. Validate order exists and is open
		const order = await this.handleGetById(orderId, actor)
		if (order.status !== 'open') throw OrderError.notOpen(orderId)

		// 2. Check no voucher already applied
		if (order.voucherId) throw OrderError.voucherAlreadyApplied(orderId)

		// 3. Validate voucher
		const validation = await this.deps.voucherService.handleValidate(voucherCode, order.subtotal)
		if (!validation.valid) return { applied: false, reason: validation.reason }

		// 4. Get voucher ID
		const voucher = await this.deps.voucherService.getByCode(voucherCode)
		if (!voucher) return { applied: false, reason: 'NOT_FOUND' }

		// 5. Recalculate totals with discount
		const taxRate = await this.#getTaxRate()
		const lines = await this.repo.findLinesByOrderId(orderId)
		const lineTotals = lines.map((l) => l.lineTotal)
		const totals = calculateOrderTotals({
			lineTotals,
			discountAmount: validation.discountAmount,
			taxRate,
		})

		// 6. Update order and audit atomically
		await this.deps.uow.run(async (tx) => {
			const current = await this.#lockForWeb(orderId, tx)
			if (current.status !== 'open') throw OrderError.notOpen(orderId)
			const written = await this.repo.update(
				orderId,
				{
					voucherId: voucher.id,
					voucherCode: voucher.code,
					discountAmount: totals.discountAmount,
					taxAmount: totals.taxAmount,
					total: totals.total,
					...stampUpdate(actor.id),
				},
				tx,
			)
			if (!written) throw OrderError.updateFailed(orderId)

			await this.deps.audit.record(
				auditEntryOf(actor, {
					module: 'pos-order',
					entity: 'order',
					entityId: orderId,
					action: 'update',
					summary: `Applied voucher "${voucherCode}" to order #${orderId} (discount: ${validation.discountAmount})`,
					newValues: { voucherCode, discountAmount: validation.discountAmount },
				}),
				tx,
			)
			return written
		})

		// 7. Invalidate cache after commit
		await this.cache.invalidateStandard(orderId)
		return { applied: true, discountAmount: validation.discountAmount }
	}

	// ─── Remove Voucher ───

	async handleRemoveVoucher(data: OrderRemoveVoucherDto, actor: Actor): Promise<EntityRef> {
		const { orderId } = data

		// 1. Validate order exists and is open
		const order = await this.handleGetById(orderId, actor)
		if (order.status !== 'open') throw OrderError.notOpen(orderId)

		// 2. Validate voucher is applied
		if (!order.voucherId) throw OrderError.noVoucherApplied(orderId)

		// 3. Recalculate totals without discount
		const taxRate = await this.#getTaxRate()
		const lines = await this.repo.findLinesByOrderId(orderId)
		const lineTotals = lines.map((l) => l.lineTotal)
		const totals = calculateOrderTotals({ lineTotals, discountAmount: '0', taxRate })

		// 4. Update order and audit atomically
		const result = await this.deps.uow.run(async (tx) => {
			const current = await this.#lockForWeb(orderId, tx)
			if (current.status !== 'open') throw OrderError.notOpen(orderId)
			const written = await this.repo.update(
				orderId,
				{
					voucherId: null,
					voucherCode: null,
					discountAmount: totals.discountAmount,
					taxAmount: totals.taxAmount,
					total: totals.total,
					...stampUpdate(actor.id),
				},
				tx,
			)
			if (!written) throw OrderError.updateFailed(orderId)

			await this.deps.audit.record(
				auditEntryOf(actor, {
					module: 'pos-order',
					entity: 'order',
					entityId: orderId,
					action: 'update',
					summary: `Removed voucher "${order.voucherCode}" from order #${orderId}`,
					oldValues: { voucherCode: order.voucherCode },
				}),
				tx,
			)
			return written
		})

		// 5. Invalidate cache after commit
		await this.cache.invalidateStandard(orderId)
		return result
	}

	// ─── Record Payment ───

	async handleRecordPayment(data: OrderPaymentDto, actor: Actor): Promise<EntityRef> {
		const { orderId, paymentMethodId, amount, reference } = data

		// 1. Validate order exists and is open
		const order = await this.handleGetById(orderId, actor)
		if (order.status !== 'open') throw OrderError.notOpen(orderId)

		// 2. Validate payment method available at location
		const methods = await this.deps.paymentMethodService.handleByLocation(order.locationId)
		const method = methods.find((m) => m.id === paymentMethodId)
		if (!method) throw OrderError.paymentMethodNotAvailable(paymentMethodId, order.locationId)

		// 3. Insert payment and audit atomically. The order row is locked first so
		// concurrent payments cannot both pass the "exceeds remaining" check.
		const result = await this.deps.uow.run(async (tx) => {
			const current = await this.#lockForWeb(orderId, tx)
			if (current.status !== 'open') throw OrderError.notOpen(orderId)

			const totalPaid = Money.of(await this.repo.sumPaymentsByOrderId(orderId, tx))
			const remaining = Money.of(current.total).sub(totalPaid)
			const paymentAmount = Money.of(String(amount))
			if (paymentAmount.gt(remaining)) {
				throw OrderError.paymentExceedsTotal(orderId, paymentAmount.sub(remaining).toString())
			}

			return this.#insertPayment(
				orderId,
				{ paymentMethodId, amount: String(amount), reference: reference ?? null },
				actor,
				tx,
			)
		})

		// 5. Invalidate cache after commit
		await this.cache.invalidateStandard(orderId)
		return result
	}

	// ─── Complete ───

	async handleComplete(data: OrderCompleteDto, actor: Actor): Promise<EntityRef> {
		return record('order.complete', async () => {
			const { orderId } = data
			const order = assertFound(await this.repo.findById(orderId), () =>
				OrderError.notFound(orderId),
			)
			actor.assertCan(order.locationId)
			if (order.status !== 'open') throw OrderError.notOpen(orderId)

			const { updated, voucherId } = await this.deps.uow.run(async (tx) => {
				// Row lock serializes concurrent completes so stock is deducted once, and payments
				// (recorded under the same lock) cannot change while the total is checked.
				const current = await this.#lockForWeb(orderId, tx)
				if (current.status !== 'open') throw OrderError.notOpen(orderId)
				const totalPaid = Money.of(await this.repo.sumPaymentsByOrderId(orderId, tx))
				const remaining = Money.of(current.total).sub(totalPaid)
				if (remaining.gt(Money.zero())) {
					throw OrderError.notFullyPaid(orderId, remaining.toString())
				}
				const updated = await this.#completeInTx(current, new Date(), actor, tx)
				return { updated, voucherId: current.voucherId }
			})

			await this.deps.stockDeductor.invalidateCache()
			if (voucherId) await this.deps.voucherService.invalidate(voucherId)
			if (order.tableId) await this.deps.tableService.updateStatus(order.tableId, 'available')
			await this.cache.invalidateStandard(orderId)
			return updated
		})
	}

	// ─── Device orders (push, ADR-0023 §5) ───

	/**
	 * Prices a tablet order from current menu data, before its unit of work: these are cached
	 * reference reads, so the push transaction holds its connection only for its own reads and
	 * writes. Refuses a missing item, an unknown payment method and another Store's item,
	 * payment method or table; sold-out or inactive items and payment methods disabled at the
	 * Store are accepted (the sale happened). Null when there is nothing to price: the order is
	 * already stored at this revision or later (a retry), or stored completed or voided (a later
	 * revision keeps the stored prices and only adds voids). For a revision of a stored open order
	 * every line is priced, but only the lines after the stored ones are used (ADR-0023 §9).
	 */
	async priceDeviceOrder(data: DeviceOrder): Promise<PricedDeviceOrder | null> {
		const { locationId } = data
		const stored = await this.repo.findByClientId(data.clientId)
		if (stored && (data.revision <= (stored.clientRevision ?? 0) || stored.status !== 'open')) {
			return null
		}

		if (data.tableId !== null) {
			const table = await this.deps.tableService.getById(data.tableId)
			if (!table) throw OrderError.tableNotFound(data.tableId)
			if (table.locationId !== locationId) {
				throw OrderError.tableWrongLocation(data.tableId, locationId)
			}
		}
		for (const methodId of new Set(data.payments.map((p) => p.paymentMethodId))) {
			const method = await this.deps.paymentMethodService.getById(methodId)
			if (!method) throw OrderError.paymentMethodNotFound(methodId)
			if (!(await this.deps.paymentMethodService.isAssignedTo(methodId, locationId))) {
				throw OrderError.paymentMethodNotAvailable(methodId, locationId)
			}
		}

		// The tablet's prices are kept for audit only. A voided line is stored voided and
		// leaves the totals.
		const lines: LineInsert[] = []
		const unavailable: boolean[] = []
		for (const line of data.lines) {
			const itemDetail = await this.deps.menuItemDetail(line.menuItemId)
			if (itemDetail.locationId !== locationId) {
				throw OrderError.menuItemWrongLocation(line.menuItemId, locationId)
			}
			const priced = this.#priceLine(0, itemDetail, line)
			lines.push(line.void ? { ...priced, ...voidedLine(line.void) } : priced)
			unavailable.push(!line.void && (itemDetail.isSoldOut || itemDetail.status !== 'active'))
		}
		const lineTotals = lines.filter((l) => l.status === 'active').map((line) => line.lineTotal)
		const subtotal = lineTotals
			.reduce((sum, lineTotal) => sum.add(Money.of(lineTotal)), Money.zero())
			.toAmount()

		// A known voucher discounts and counts even when invalid; an unknown code gives none.
		const voucher = data.voucherCode
			? await this.deps.voucherService.priceForDevice(data.voucherCode, data.orderedAt, subtotal)
			: { voucher: null, discountAmount: '0', invalid: false, lapsed: false }
		const taxRate = await this.#getTaxRate()
		const totals = calculateOrderTotals({
			lineTotals,
			discountAmount: voucher.discountAmount,
			taxRate,
			manualDiscount: data.discount ?? undefined,
		})
		return {
			lines,
			voucher: voucher.voucher,
			voucherInvalid: voucher.invalid,
			voucherLapsed: voucher.lapsed,
			taxRate,
			totals,
			unavailable,
		}
	}

	/**
	 * Stores a tablet order revision inside the caller's unit of work, through the web's rules.
	 * A new order: lines and payments recorded, then the complete use-case (voucher usage and
	 * stock deduction, ADR-0013 §1) unless it is still open or was voided before completion,
	 * then the void use-case when it arrives voided. An open order takes its table unless
	 * another open order holds it (`#seatOpen`, ADR-0023 §9). A later revision of a stored order
	 * goes through `#reviseFromDevice`. A client id already stored at this revision or later is a
	 * duplicate and changes nothing. The receipt number must be of this device's sequence and
	 * unused. A concurrent duplicate fails on a unique index or waits on the order row lock; the
	 * push runs the entry again.
	 */
	async upsertFromDevice(
		data: DeviceOrder,
		priced: PricedDeviceOrder | null,
		access: DeviceOrderAccess,
		tx: Tx,
	): Promise<DeviceOrderWrite> {
		const { locationId, device } = data
		if (!data.receiptNo.startsWith(`${device.code}-`)) {
			throw OrderError.receiptNoInvalid(data.receiptNo, device.code)
		}

		const stored = await this.repo.findByClientIdForUpdate(data.clientId, tx)
		if (stored) {
			if (stored.deviceId !== device.id) throw OrderError.clientIdTaken(data.clientId)
			if (data.revision <= (stored.clientRevision ?? 0)) {
				return { id: stored.id, duplicate: true, flags: [], voucherIds: [], tableIds: [] }
			}
			return this.#reviseFromDevice(stored, data, priced, access, tx)
		}
		// Priced as a retry, but no longer stored.
		if (!priced) throw OrderError.createFailed()
		if (data.discount || data.lines.some((line) => line.discount)) {
			access.cashier.assertCan(locationId, 'discount.apply')
		}
		const lineVoiders = new Map<number, Actor>()
		for (const [index, line] of data.lines.entries()) {
			if (line.void) lineVoiders.set(index, await this.#voider(access, line.void, locationId))
		}
		const orderVoider = data.void ? await this.#voider(access, data.void, locationId) : null
		const actor = access.cashier

		if (await this.repo.existsByOrderNo(data.receiptNo, tx)) {
			throw OrderError.receiptNoTaken(data.receiptNo)
		}
		const shift = await this.deps.shiftService.getOnDevice(data.shiftClientId, device.id, tx)
		const { totals, voucher } = priced
		// Usage is judged on the locked voucher row, so concurrent pushes count it in turn.
		const limitReached = voucher
			? (await this.deps.voucherService.lockUsage(voucher.id, tx)).limitReached
			: false

		const inserted = await this.repo.insert(
			{
				orderNo: data.receiptNo,
				locationId,
				// The table is set once the status is final (below).
				tableId: null,
				shiftId: shift.id,
				type: data.type,
				status: 'open',
				...totals,
				voucherId: voucher?.id ?? null,
				// An unknown code is kept for the reviewer, without a voucher.
				voucherCode: voucher?.code ?? data.voucherCode,
				voucherTerms: voucher
					? { ...voucher.terms, invalid: priced.voucherLapsed || limitReached }
					: null,
				taxRate: priced.taxRate,
				discountType: data.discount?.type ?? null,
				discountValue: data.discount?.value ?? null,
				notes: data.notes,
				orderedAt: data.orderedAt,
				clientId: data.clientId,
				deviceId: device.id,
				clientRevision: data.revision,
				deviceTotals: deviceTotalsOf(data),
				...stampCreate(actor.id),
			},
			tx,
		)
		if (!inserted) throw OrderError.createFailed()
		const orderId = inserted.id

		await this.repo.insertLines(
			priced.lines.map((line) => ({ ...line, orderId })),
			tx,
		)
		for (const [index, voider] of lineVoiders) {
			const line = priced.lines[index]
			const reason = data.lines[index]?.void?.reason ?? ''
			if (line)
				await this.#auditLineVoid(orderId, data.receiptNo, line.menuItemName, reason, voider, tx)
		}
		for (const payment of data.payments) {
			await this.#insertPayment(orderId, payment, actor, tx)
		}

		// An order voided before it was completed never deducted stock.
		if (data.status !== 'open' && data.completedAt) {
			const open = assertFound(await this.repo.findByIdForUpdate(orderId, tx), () =>
				OrderError.notFound(orderId),
			)
			await this.#completeInTx(open, data.completedAt, actor, tx)
		}
		if (orderVoider && data.void) {
			const current = assertFound(await this.repo.findByIdForUpdate(orderId, tx), () =>
				OrderError.notFound(orderId),
			)
			await this.#voidInTx(current, data.void.reason, orderVoider, tx)
		}

		// A completed or voided order never clashes: the one-open-order index leaves it out.
		const seat: Seat =
			data.status === 'open'
				? await this.#seatOpen(orderId, data.tableId, null, tx)
				: { tableId: data.tableId, clash: false }
		const flags = deviceOrderFlags({
			itemUnavailable: priced.unavailable.some(Boolean),
			voucherInvalid: priced.voucherInvalid || limitReached,
			serverTotals: totals,
			deviceTotals: data.totals,
			paid: data.payments.reduce((sum, p) => sum.add(Money.of(p.amount)), Money.zero()),
			completed: data.status === 'completed',
			tableClash: seat.clash,
		})
		const written = await this.repo.update(orderId, { tableId: seat.tableId, flags }, tx)
		if (!written) throw OrderError.updateFailed(orderId)

		await this.deps.audit.record(
			auditEntryOf(actor, {
				module: 'pos-order',
				entity: 'order',
				entityId: orderId,
				action: 'create',
				summary: `Created order ${data.receiptNo} (${data.type}) on device ${device.code}`,
				newValues: {
					orderNo: data.receiptNo,
					type: data.type,
					status: data.status,
					tableId: seat.tableId,
					shiftId: shift.id,
					deviceId: device.id,
					clientId: data.clientId,
					total: totals.total,
					deviceTotal: data.totals.total,
					flags,
				},
			}),
			tx,
		)

		return {
			id: orderId,
			duplicate: false,
			flags,
			voucherIds: voucher ? [voucher.id] : [],
			tableIds: seat.tableId === null ? [] : [seat.tableId],
		}
	}

	/**
	 * A later revision of a stored order (ADR-0023 §5, §7, §9). Its lines start with the stored
	 * ones, matched by position (same item and quantity); each newly voided line is voided
	 * (`#voidLineInTx`). Only an open order appends lines after them (priced from the current
	 * menu, `item_unavailable` judged on them) and takes the revision's manual discount, table
	 * and status: it moves (`#seatOpen`), completes (payments, then `#completeInTx`) or voids.
	 * Stored lines keep their prices; the voucher discount comes from the terms kept when it was
	 * applied (`#reviseVoucher`); the tax rate it was sold at stays. A voided status voids an
	 * open or completed order (`#voidInTx`); a voided order takes only a voided revision, which
	 * may change its reason and reverses nothing again. The revision's flags replace the stored
	 * ones (`reviewAfterRevision`): `item_unavailable` is a fact of the sale and carries over;
	 * the voucher, totals, payments and table are judged again.
	 */
	async #reviseFromDevice(
		stored: DeviceOrderRef,
		data: DeviceOrder,
		priced: PricedDeviceOrder | null,
		access: DeviceOrderAccess,
		tx: Tx,
	): Promise<DeviceOrderWrite> {
		const orderId = stored.id
		const current = assertFound(await this.repo.findByIdForUpdate(orderId, tx), () =>
			OrderError.notFound(orderId),
		)
		const wasOpen = current.status === 'open'
		const wasVoided = current.status === 'voided'
		if (
			(current.status === 'completed' && data.status === 'open') ||
			(wasVoided && (data.status !== 'voided' || data.voucherCode !== current.voucherCode)) ||
			// An open order is priced before its unit of work; not priced means it was not open then.
			(wasOpen && !priced)
		) {
			throw OrderError.revisionRefused(orderId, current.status)
		}

		const storedLines = await this.repo.findLinesByOrderId(orderId, tx)
		const appended = data.lines.slice(storedLines.length)
		if (
			!sameLines(storedLines, data.lines.slice(0, storedLines.length)) ||
			(appended.length > 0 && !wasOpen)
		) {
			throw OrderError.revisionLinesChanged(orderId)
		}
		const newVoids: Array<{ line: OrderLineDto; void: DeviceVoid }> = []
		for (const [index, line] of storedLines.entries()) {
			const next = data.lines[index]?.void ?? null
			if (line.status === 'voided' && !next) throw OrderError.revisionLinesChanged(orderId)
			if (line.status === 'active' && next) newVoids.push({ line, void: next })
		}
		const added: LineInsert[] =
			wasOpen && priced
				? priced.lines.slice(storedLines.length).map((line) => ({ ...line, orderId }))
				: []
		const discount = wasOpen ? data.discount : storedDiscount(current)
		if (appended.some((line) => line.discount) || !sameDiscount(current, discount)) {
			access.cashier.assertCan(current.locationId, 'discount.apply')
		}

		let actor = access.cashier
		for (const { line, void: lineVoid } of newVoids) {
			actor = await this.#voider(access, lineVoid, current.locationId)
			await this.#voidLineInTx(current, line, lineVoid, actor, tx)
		}
		await this.repo.insertLines(added, tx)
		for (const [index, line] of appended.entries()) {
			const name = added[index]?.menuItemName
			if (!line.void || name === undefined) continue
			const voider = await this.#voider(access, line.void, current.locationId)
			await this.#auditLineVoid(orderId, current.orderNo, name, line.void.reason, voider, tx)
		}
		const orderVoider = data.void ? await this.#voider(access, data.void, current.locationId) : null
		if (orderVoider) actor = orderVoider

		const lineTotals = [
			...storedLines.filter(
				(l) => l.status === 'active' && !newVoids.some((v) => v.line.id === l.id),
			),
			...added.filter((l) => l.status === 'active'),
		].map((l) => l.lineTotal)
		const subtotal = lineTotals
			.reduce((sum, lineTotal) => sum.add(Money.of(lineTotal)), Money.zero())
			.toAmount()
		const voucher = await this.#reviseVoucher(current, stored.voucherTerms, data, subtotal, tx)
		const unchanged =
			newVoids.length === 0 &&
			added.length === 0 &&
			voucher.discountAmount === current.discountAmount &&
			sameDiscount(current, discount)
		const totals: OrderTotalsResult = unchanged
			? {
					subtotal: current.subtotal,
					discountAmount: current.discountAmount,
					taxAmount: current.taxAmount,
					total: current.total,
				}
			: calculateOrderTotals({
					lineTotals,
					discountAmount: voucher.discountAmount,
					taxRate: stored.taxRate ?? (await this.#getTaxRate()),
					manualDiscount: discount ?? undefined,
				})

		const completing = wasOpen && data.status === 'completed'
		if (completing) {
			for (const payment of data.payments) {
				await this.#insertPayment(orderId, payment, access.cashier, tx)
			}
		}
		// A completed or voided order keeps its table; only an open one moves (validated when priced).
		const open = data.status === 'open'
		const tableId = wasOpen ? data.tableId : current.tableId
		const seat: Seat = open
			? await this.#seatOpen(orderId, tableId, current.tableId, tx)
			: { tableId, clash: false }
		const flags = deviceOrderFlags({
			itemUnavailable:
				current.flags.includes('item_unavailable') ||
				(priced?.unavailable.slice(storedLines.length).some(Boolean) ?? false),
			voucherInvalid: voucher.invalid,
			serverTotals: totals,
			deviceTotals: data.totals,
			paid: Money.of(await this.repo.sumPaymentsByOrderId(orderId, tx)),
			completed: data.status === 'completed',
			tableClash: seat.clash,
		})
		const reasonChanged = wasVoided && data.void !== null && data.void.reason !== current.notes
		const written = await this.repo.update(
			orderId,
			{
				...totals,
				voucherId: voucher.voucherId,
				voucherCode: voucher.voucherCode,
				voucherTerms: voucher.voucherTerms,
				discountType: discount?.type ?? null,
				discountValue: discount?.value ?? null,
				// While the order is open; a completed or voided one takes its table below.
				...(open ? { tableId: seat.tableId } : {}),
				...(reasonChanged && data.void ? { notes: data.void.reason } : {}),
				clientRevision: data.revision,
				deviceTotals: deviceTotalsOf(data),
				...reviewAfterRevision(
					{
						flags: current.flags,
						flagsReviewedAt: current.flagsReviewedAt,
						flagsReviewedBy: current.flagsReviewedBy,
					},
					flags,
				),
				...stampUpdate(actor.id),
			},
			tx,
		)
		if (!written) throw OrderError.updateFailed(orderId)

		if (reasonChanged && data.void) {
			await this.deps.audit.record(
				auditEntryOf(actor, {
					module: 'pos-order',
					entity: 'order',
					entityId: orderId,
					action: 'update',
					summary: `Changed the void reason of order ${current.orderNo}: ${data.void.reason}`,
					oldValues: { reason: current.notes },
					newValues: { reason: data.void.reason },
				}),
				tx,
			)
		}
		if (completing && data.completedAt) {
			const revised = assertFound(await this.repo.findByIdForUpdate(orderId, tx), () =>
				OrderError.notFound(orderId),
			)
			await this.#completeInTx(revised, data.completedAt, access.cashier, tx)
		}
		if (!wasVoided && orderVoider && data.void) {
			const revised = assertFound(await this.repo.findByIdForUpdate(orderId, tx), () =>
				OrderError.notFound(orderId),
			)
			await this.#voidInTx(revised, data.void.reason, orderVoider, tx)
		}
		if (!open && seat.tableId !== current.tableId) {
			await this.repo.update(orderId, { tableId: seat.tableId }, tx)
		}

		const voucherIds = [...new Set([current.voucherId, voucher.voucherId])].filter(
			(id): id is number => id !== null,
		)
		const tableIds =
			seat.tableId === current.tableId && data.status === current.status
				? []
				: [...new Set([current.tableId, seat.tableId])].filter((id): id is number => id !== null)
		return { id: orderId, duplicate: false, flags, voucherIds, tableIds }
	}

	/**
	 * Seats an open order at `tableId` (ADR-0023 §9). The table it already holds stays its own. A
	 * table another open order holds is not taken (`table_clash`): one committed before is seen
	 * by the check; one committing while this write waits on `orders_table_open_uniq` fails it
	 * inside a savepoint, so the unit of work goes on and the order is stored without a table.
	 */
	async #seatOpen(
		orderId: number,
		tableId: number | null,
		held: number | null,
		tx: Tx,
	): Promise<Seat> {
		if (tableId === null || tableId === held) return { tableId, clash: false }
		if (await this.repo.tableHeldByOpenOrder(tableId, orderId, tx)) {
			return { tableId: null, clash: true }
		}
		// The push also re-runs an entry on any unique violation, which covers this race too; both
		// are kept on purpose: the savepoint keeps the clash inside this unit of work.
		try {
			await tx.transaction((savepoint) => this.repo.update(orderId, { tableId }, savepoint))
			return { tableId, clash: false }
		} catch (error) {
			const pg = findPgError(error)
			if (pg?.code !== PG_UNIQUE_VIOLATION || pg.constraint !== TABLE_OPEN_CONSTRAINT) throw error
			return { tableId: null, clash: true }
		}
	}

	/**
	 * The voucher of a later revision on `subtotal` (ADR-0023 §6). The voucher already applied to
	 * this order is judged from the terms kept when it was applied (an edit to the voucher since
	 * changes nothing) and is not counted again. A removed or replaced voucher gives its use
	 * back; a new code is priced and judged as on a new order, at the tablet's order time.
	 */
	async #reviseVoucher(
		current: OrderDto,
		storedTerms: OrderVoucherTerms | null,
		data: DeviceOrder,
		subtotal: string,
		tx: Tx,
	): Promise<{
		voucherId: number | null
		voucherCode: string | null
		voucherTerms: OrderVoucherTerms | null
		discountAmount: string
		invalid: boolean
	}> {
		const code = data.voucherCode
		if (current.voucherId !== null && storedTerms && code === current.voucherCode) {
			return {
				voucherId: current.voucherId,
				voucherCode: current.voucherCode,
				voucherTerms: storedTerms,
				discountAmount: voucherDiscount(storedTerms, subtotal),
				invalid:
					storedTerms.invalid ||
					(storedTerms.minPurchase !== null &&
						Money.of(subtotal).lt(Money.of(storedTerms.minPurchase))),
			}
		}
		// The completed order counted its voucher; a voided one gave it back already.
		if (current.voucherId !== null && current.status === 'completed') {
			await this.deps.voucherService.decrementUsage(current.voucherId, tx)
		}
		if (code === null) {
			return {
				voucherId: null,
				voucherCode: null,
				voucherTerms: null,
				discountAmount: '0',
				invalid: false,
			}
		}
		const priced = await this.deps.voucherService.priceForDevice(code, data.orderedAt, subtotal, tx)
		if (!priced.voucher) {
			return {
				voucherId: null,
				voucherCode: code,
				voucherTerms: null,
				discountAmount: '0',
				invalid: true,
			}
		}
		const { limitReached } = await this.deps.voucherService.lockUsage(priced.voucher.id, tx)
		if (current.status === 'completed') {
			await this.deps.voucherService.incrementUsage(priced.voucher.id, tx)
		}
		return {
			voucherId: priced.voucher.id,
			voucherCode: priced.voucher.code,
			voucherTerms: { ...priced.voucher.terms, invalid: priced.lapsed || limitReached },
			discountAmount: priced.discountAmount,
			invalid: priced.invalid || limitReached,
		}
	}

	/**
	 * After a device order write commits: each table it left or took shows occupied while an open
	 * order sits there and available otherwise (as the web's create, complete and void set it),
	 * then stock, its vouchers and the order are invalidated.
	 */
	async afterDeviceWrite(write: DeviceOrderWrite): Promise<void> {
		for (const tableId of write.tableIds) {
			const held = await this.repo.tableHeldByOpenOrder(tableId, null)
			await this.deps.tableService.updateStatus(tableId, held ? 'occupied' : 'available')
		}
		await this.deps.stockDeductor.invalidateCache()
		for (const voucherId of write.voucherIds) {
			await this.deps.voucherService.invalidate(voucherId)
		}
		await this.cache.invalidateStandard(write.id)
	}

	// ─── Review flags (ADR-0023 §6) ───

	/** Marks a flagged order's flags reviewed by the actor; once per order (until a new flag). */
	async handleReview(id: number, actor: Actor): Promise<EntityRef> {
		const order = assertFound(await this.getById(id), () => OrderError.notFound(id))
		actor.assertCan(order.locationId)

		const result = await this.deps.uow.run(async (tx) => {
			const current = assertFound(await this.repo.findByIdForUpdate(id, tx), () =>
				OrderError.notFound(id),
			)
			if (current.flags.length === 0) throw OrderError.notFlagged(id)
			if (current.flagsReviewedAt) throw OrderError.flagsAlreadyReviewed(id)

			const reviewedAt = new Date()
			const written = await this.repo.update(
				id,
				{ flagsReviewedAt: reviewedAt, flagsReviewedBy: actor.id, ...stampUpdate(actor.id) },
				tx,
			)
			if (!written) throw OrderError.updateFailed(id)

			await this.deps.audit.record(
				{
					...auditEntryOf(actor, {
						module: 'pos-order',
						entity: 'order',
						entityId: id,
						action: 'review',
						summary: `Reviewed flags of order ${current.orderNo}: ${current.flags.join(', ')}`,
						newValues: { flags: current.flags, flagsReviewedAt: reviewedAt },
					}),
					locationId: current.locationId,
				},
				tx,
			)
			return written
		})

		await this.cache.invalidateStandard(id)
		return result
	}

	// ─── Void ───

	async handleVoid(data: OrderVoidDto, actor: Actor): Promise<EntityRef> {
		const { orderId, reason } = data

		// 1. Validate order exists and is voidable (open or completed)
		const order = await this.handleGetById(orderId, actor)
		if (order.status !== 'open' && order.status !== 'completed') {
			throw OrderError.notVoidable(orderId, order.status)
		}

		// 2. Update status, reverse stock and voucher use for completed orders, and audit atomically
		const result = await this.deps.uow.run(async (tx) => {
			// Row lock serializes concurrent voids so stock is reversed only once.
			const current = await this.#lockForWeb(orderId, tx)
			return this.#voidInTx(current, reason, actor, tx)
		})

		// 3. Update table status and invalidate cache after commit
		if (order.status === 'completed') {
			await this.deps.stockDeductor.invalidateCache()
			if (order.voucherId) await this.deps.voucherService.invalidate(order.voucherId)
		}
		if (order.tableId) {
			await this.deps.tableService.updateStatus(order.tableId, 'available')
		}
		await this.cache.invalidateStandard(orderId)
		return result
	}

	// ─── Private ───

	/**
	 * Row-locks an order for a web change. A tablet's open order changes only on that tablet
	 * (ADR-0023 §9), whose next revision would otherwise pay or deduct twice or be refused, until
	 * the tablet is revoked (lost): then the web takes it over. Completed and voided tablet orders
	 * keep their web actions. The device row is read for share first, in the push's lock order
	 * (device, then order), so a revoke or re-pair cannot change the answer before commit.
	 */
	async #lockForWeb(orderId: number, tx: Tx): Promise<OrderDto> {
		const device = await this.repo.lockDeviceOf(orderId, tx)
		const current = assertFound(await this.repo.findByIdForUpdate(orderId, tx), () =>
			OrderError.notFound(orderId),
		)
		if (current.status === 'open' && device && device.revokedAt === null) {
			throw OrderError.deviceBound(orderId, device.code)
		}
		return current
	}

	/** One order line priced from the item's current data (base price + chosen option prices). */
	#priceLine(
		orderId: number,
		itemDetail: MenuItemDetail,
		line: {
			qty: string
			modifierOptionIds: number[]
			notes: string | null
			discount?: DiscountInput | null
		},
	): LineInsert {
		const optionMap = new Map<number, { name: string; priceAdjustment: string }>()
		for (const group of itemDetail.modifierGroups) {
			for (const opt of group.options) {
				optionMap.set(opt.id, { name: opt.name, priceAdjustment: opt.priceAdjustment })
			}
		}
		// Options no longer offered for the item are not priced.
		const modifierSnapshot: Array<{ optionId: number; name: string; price: string }> = []
		for (const optionId of line.modifierOptionIds) {
			const option = optionMap.get(optionId)
			if (option) {
				modifierSnapshot.push({ optionId, name: option.name, price: option.priceAdjustment })
			}
		}

		const priceResult = calculateLineTotal({
			basePrice: itemDetail.basePrice,
			modifierPrices: modifierSnapshot.map((m) => m.price),
			qty: line.qty,
			discount: line.discount ?? undefined,
		})
		return {
			orderId,
			menuItemId: itemDetail.id,
			menuItemName: itemDetail.name,
			quantity: line.qty,
			unitPrice: priceResult.unitPrice,
			modifiers: modifierSnapshot.length > 0 ? modifierSnapshot : null,
			modifierTotal: priceResult.modifierTotal,
			discountType: line.discount?.type ?? null,
			discountValue: line.discount?.value ?? null,
			discountAmount: priceResult.discountAmount,
			lineTotal: priceResult.lineTotal,
			status: 'active' as const,
			notes: line.notes,
		}
	}

	/** Inserts and audits one payment inside the caller's unit of work. */
	async #insertPayment(
		orderId: number,
		payment: {
			paymentMethodId: number
			amount: string
			reference: string | null
			paidAt?: Date
		},
		actor: Actor,
		tx: Tx,
	): Promise<EntityRef> {
		const { paymentMethodId, amount, reference } = payment
		const written = await this.repo.insertPayment(
			{
				orderId,
				paymentMethodId,
				amount,
				reference,
				...(payment.paidAt ? { createdAt: payment.paidAt } : {}),
			},
			tx,
		)
		if (!written) throw OrderError.paymentFailed(orderId)

		await this.deps.audit.record(
			auditEntryOf(actor, {
				module: 'pos-order',
				entity: 'payment',
				entityId: written.id,
				action: 'create',
				summary: `Recorded payment of ${amount} for order #${orderId} via method #${paymentMethodId}`,
				newValues: { orderId, paymentMethodId, amount, reference },
			}),
			tx,
		)
		return written
	}

	/**
	 * The complete use-case inside the caller's unit of work, on an order row the caller has
	 * locked: status, voucher usage and stock deduction (permissive) commit together
	 * (ADR-0013 §1).
	 */
	async #completeInTx(
		current: OrderDto,
		completedAt: Date,
		actor: Actor,
		tx: Tx,
	): Promise<EntityRef> {
		const orderId = current.id
		// A line voided before completion never deducted stock.
		const lines = activeLines(await this.repo.findLinesByOrderId(orderId, tx))

		const updated = await this.repo.update(
			orderId,
			{ status: 'completed', completedAt, ...stampUpdate(actor.id) },
			tx,
		)
		if (!updated) throw OrderError.updateFailed(orderId)

		if (current.voucherId) await this.deps.voucherService.incrementUsage(current.voucherId, tx)

		await this.deps.stockDeductor.deduct(orderId, current.locationId, lines, actor.id, tx)

		await this.deps.audit.record(
			{
				actorId: actor.id,
				actorName: actor.name,
				locationId: current.locationId,
				module: 'pos-order',
				entity: 'order',
				entityId: orderId,
				action: 'complete',
				summary: `Completed order #${orderId} (${current.orderNo})`,
				oldValues: { status: 'open' },
				newValues: { status: 'completed' },
			},
			tx,
		)
		return updated
	}

	/**
	 * The full void use-case inside the caller's unit of work, on an order row the caller has
	 * locked (ADR-0013 §4): status and reason; for a completed order the stock of its active
	 * lines comes back (`return_in`) and its voucher use is reversed, floored at 0.
	 */
	async #voidInTx(current: OrderDto, reason: string, actor: Actor, tx: Tx): Promise<EntityRef> {
		const orderId = current.id
		if (current.status !== 'open' && current.status !== 'completed') {
			throw OrderError.notVoidable(orderId, current.status)
		}

		const written = await this.repo.update(
			orderId,
			{ status: 'voided', notes: reason, ...stampUpdate(actor.id) },
			tx,
		)
		if (!written) throw OrderError.updateFailed(orderId)

		if (current.status === 'completed') {
			const lines = activeLines(await this.repo.findLinesByOrderId(orderId, tx))
			await this.deps.stockDeductor.reverse(orderId, current.locationId, lines, actor.id, tx)
			if (current.voucherId) await this.deps.voucherService.decrementUsage(current.voucherId, tx)
		}

		await this.deps.audit.record(
			{
				...auditEntryOf(actor, {
					module: 'pos-order',
					entity: 'order',
					entityId: orderId,
					action: 'update',
					summary: `Voided order #${orderId} (${current.orderNo}): ${reason}`,
					oldValues: { status: current.status },
					newValues: { status: 'voided', reason },
				}),
				locationId: current.locationId,
			},
			tx,
		)
		return written
	}

	/**
	 * The partial void use-case for one line inside the caller's unit of work (ADR-0013 §4): the
	 * line is voided with its reason and authorizer; on a completed order its stock comes back.
	 * The caller recalculates the order totals.
	 */
	async #voidLineInTx(
		order: OrderDto,
		line: OrderLineDto,
		lineVoid: DeviceVoid,
		actor: Actor,
		tx: Tx,
	): Promise<void> {
		await this.repo.updateLine(line.id, voidedLine({ ...lineVoid, by: actor.id }), tx)
		if (order.status === 'completed') {
			await this.deps.stockDeductor.reverse(order.id, order.locationId, [line], actor.id, tx)
		}
		await this.#auditLineVoid(
			order.id,
			order.orderNo,
			line.menuItemName,
			lineVoid.reason,
			actor,
			tx,
		)
	}

	async #auditLineVoid(
		orderId: number,
		orderNo: string,
		itemName: string,
		reason: string,
		actor: Actor,
		tx: Tx,
	): Promise<void> {
		await this.deps.audit.record(
			auditEntryOf(actor, {
				module: 'pos-order',
				entity: 'order',
				entityId: orderId,
				action: 'update',
				summary: `Voided line "${itemName}" of order ${orderNo}: ${reason}`,
				newValues: { voidedLine: itemName, reason },
			}),
			tx,
		)
	}

	/** The user who authorized a void, checked for `order.void` at the Store. */
	async #voider(access: DeviceOrderAccess, deviceVoid: DeviceVoid, locationId: number) {
		const actor = await access.voider(deviceVoid.by)
		actor.assertCan(locationId, 'order.void')
		return actor
	}

	#replayExternalRef(existing: OrderDto, locationId: number): EntityRef {
		if (existing.locationId !== locationId) {
			throw OrderError.externalRefLocationMismatch(
				existing.externalRef ?? '',
				existing.id,
				locationId,
			)
		}
		return { id: existing.id }
	}

	async #getTaxRate(): Promise<string> {
		return this.deps.companyApi.taxRate.getPercent()
	}
}

// ─── Helpers ───

function activeLines(lines: OrderLineDto[]): OrderLineDto[] {
	return lines.filter((line) => line.status === 'active')
}

function voidedLine(lineVoid: DeviceVoid) {
	return {
		status: 'voided' as const,
		voidedAt: lineVoid.at,
		voidedBy: lineVoid.by,
		voidReason: lineVoid.reason,
	}
}

/** The tablet's totals and line prices, kept for audit (ADR-0022 §3). */
function deviceTotalsOf(data: DeviceOrder) {
	return {
		...data.totals,
		lines: data.lines.map(({ unitPrice, modifierTotal, discountAmount, lineTotal }) => ({
			unitPrice,
			modifierTotal,
			discountAmount,
			lineTotal,
		})),
	}
}

function storedDiscount(order: OrderDto): DiscountInput | null {
	return order.discountType && order.discountValue
		? { type: order.discountType, value: order.discountValue }
		: null
}

/** The manual discount `next` is the order's stored one (same type and value). */
function sameDiscount(order: OrderDto, next: DiscountInput | null): boolean {
	const stored = storedDiscount(order)
	if (!stored || !next) return stored === next
	return stored.type === next.type && Money.of(stored.value).sub(Money.of(next.value)).isZero()
}

/** A revision's lines are the stored ones, in order: same item and quantity. */
function sameLines(stored: OrderLineDto[], next: DeviceOrder['lines']): boolean {
	return (
		stored.length === next.length &&
		stored.every((line, index) => {
			const other = next[index]
			return (
				other !== undefined &&
				other.menuItemId === line.menuItemId &&
				Qty.of(other.qty).sub(Qty.of(line.quantity)).isZero()
			)
		})
	)
}

function sumQtyByItem(
	lines: Array<{ menuItemId: number; qty: string | number }>,
): Map<number, Qty> {
	const totals = new Map<number, Qty>()
	for (const { menuItemId, qty } of lines) {
		totals.set(menuItemId, (totals.get(menuItemId) ?? Qty.zero()).add(Qty.of(qty)))
	}
	return totals
}
