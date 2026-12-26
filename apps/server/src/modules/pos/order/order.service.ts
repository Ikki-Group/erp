import { CacheService } from '@/infra/cache/index.ts'
import type { CacheClient } from '@/infra/cache/index.ts'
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
import type { VoucherService } from '../voucher/voucher.service.ts'
import { calculateLineTotal, calculateOrderTotals } from './order.calculator.ts'
import type {
	OrderApplyVoucherDto,
	OrderCompleteDto,
	OrderCreateDto,
	OrderCursorFilterDto,
	OrderDetailDto,
	OrderDto,
	OrderFilterDto,
	OrderLineSyncDto,
	OrderPaymentDto,
	OrderRemoveVoucherDto,
	OrderVoidDto,
} from './order.contract.ts'
import type { StockDeductor } from './order.deduction.ts'
import { OrderError } from './order.internal.ts'
import type { IOrderRepo } from './order.repo.ts'

/** Partial unique index on orders.external_ref (see db/schema/pos.ts). */
const EXTERNAL_REF_CONSTRAINT = 'orders_external_ref_uniq'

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

				// Resolve modifier option prices
				const modifierPrices: string[] = []
				const modifierSnapshot: Array<{ optionId: number; name: string; price: string }> = []

				if (line.modifierOptionIds && line.modifierOptionIds.length > 0) {
					// Build a flat map of all available options for this item
					const optionMap = new Map<number, { name: string; priceAdjustment: string }>()
					for (const group of itemDetail.modifierGroups) {
						for (const opt of group.options) {
							optionMap.set(opt.id, { name: opt.name, priceAdjustment: opt.priceAdjustment })
						}
					}

					for (const optionId of line.modifierOptionIds) {
						const option = optionMap.get(optionId)
						if (option) {
							modifierPrices.push(option.priceAdjustment)
							modifierSnapshot.push({
								optionId,
								name: option.name,
								price: option.priceAdjustment,
							})
						}
					}
				}

				// Calculate line prices
				const priceResult = calculateLineTotal({
					basePrice: itemDetail.basePrice,
					modifierPrices,
					qty: String(line.qty),
				})

				lineTotals.push(priceResult.lineTotal)

				lineInserts.push({
					orderId,
					menuItemId: line.menuItemId,
					menuItemName: itemDetail.name,
					quantity: String(line.qty),
					unitPrice: priceResult.unitPrice,
					modifiers: modifierSnapshot.length > 0 ? modifierSnapshot : null,
					modifierTotal: priceResult.modifierTotal,
					discountAmount: '0',
					lineTotal: priceResult.lineTotal,
					status: 'active' as const,
					notes: line.notes ?? null,
				})
			}

			// 3. Replace lines, recalculate totals, and audit atomically
			const taxRate = await this.#getTaxRate()
			const discountAmount = order.discountAmount
			const totals = calculateOrderTotals({ lineTotals, discountAmount, taxRate })

			await this.deps.uow.run(async (tx) => {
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
			const current = assertFound(await this.repo.findByIdForUpdate(orderId, tx), () =>
				OrderError.notFound(orderId),
			)
			if (current.status !== 'open') throw OrderError.notOpen(orderId)

			const totalPaid = Money.of(await this.repo.sumPaymentsByOrderId(orderId, tx))
			const remaining = Money.of(current.total).sub(totalPaid)
			const paymentAmount = Money.of(String(amount))
			if (paymentAmount.gt(remaining)) {
				throw OrderError.paymentExceedsTotal(orderId, paymentAmount.sub(remaining).toString())
			}

			const written = await this.repo.insertPayment(
				{
					orderId,
					paymentMethodId,
					amount: String(amount),
					reference: reference ?? null,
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

			const orderTotal = Money.of(order.total)
			const totalPaid = Money.of(await this.repo.sumPaymentsByOrderId(orderId))
			const remaining = orderTotal.sub(totalPaid)
			if (remaining.gt(Money.zero())) throw OrderError.notFullyPaid(orderId, remaining.toString())

			const { updated, voucherId } = await this.deps.uow.run(async (tx) => {
				// Row lock serializes concurrent completes so stock is deducted once.
				const current = assertFound(await this.repo.findByIdForUpdate(orderId, tx), () =>
					OrderError.notFound(orderId),
				)
				if (current.status !== 'open') throw OrderError.notOpen(orderId)
				const lines = await this.repo.findLinesByOrderId(orderId, tx)

				const updated = await this.repo.update(
					orderId,
					{
						status: 'completed',
						completedAt: new Date(),
						...stampUpdate(actor.id),
					},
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

				return { updated, voucherId: current.voucherId }
			})

			await this.deps.stockDeductor.invalidateCache()
			if (voucherId) await this.deps.voucherService.invalidate(voucherId)
			if (order.tableId) await this.deps.tableService.updateStatus(order.tableId, 'available')
			await this.cache.invalidateStandard(orderId)
			return updated
		})
	}

	// ─── Void ───

	async handleVoid(data: OrderVoidDto, actor: Actor): Promise<EntityRef> {
		const { orderId, reason } = data

		// 1. Validate order exists and is voidable (open or completed)
		const order = await this.handleGetById(orderId, actor)
		if (order.status !== 'open' && order.status !== 'completed') {
			throw OrderError.notVoidable(orderId, order.status)
		}

		// 2. Update status, reverse stock for completed orders, and audit atomically
		const result = await this.deps.uow.run(async (tx) => {
			// Row lock serializes concurrent voids so stock is reversed only once.
			const current = assertFound(await this.repo.findByIdForUpdate(orderId, tx), () =>
				OrderError.notFound(orderId),
			)
			if (current.status !== 'open' && current.status !== 'completed') {
				throw OrderError.notVoidable(orderId, current.status)
			}

			const written = await this.repo.update(
				orderId,
				{
					status: 'voided',
					notes: reason,
					...stampUpdate(actor.id),
				},
				tx,
			)
			if (!written) throw OrderError.updateFailed(orderId)

			if (current.status === 'completed') {
				const lines = await this.repo.findLinesByOrderId(orderId, tx)
				await this.deps.stockDeductor.reverse(orderId, current.locationId, lines, actor.id, tx)
			}

			await this.deps.audit.record(
				auditEntryOf(actor, {
					module: 'pos-order',
					entity: 'order',
					entityId: orderId,
					action: 'update',
					summary: `Voided order #${orderId} (${order.orderNo}): ${reason}`,
					oldValues: { status: current.status },
					newValues: { status: 'voided', reason },
				}),
				tx,
			)
			return written
		})

		// 3. Update table status and invalidate cache after commit
		if (order.status === 'completed') await this.deps.stockDeductor.invalidateCache()
		if (order.tableId) {
			await this.deps.tableService.updateStatus(order.tableId, 'available')
		}
		await this.cache.invalidateStandard(orderId)
		return result
	}

	// ─── Private ───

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

function sumQtyByItem(
	lines: Array<{ menuItemId: number; qty: string | number }>,
): Map<number, Qty> {
	const totals = new Map<number, Qty>()
	for (const { menuItemId, qty } of lines) {
		totals.set(menuItemId, (totals.get(menuItemId) ?? Qty.zero()).add(Qty.of(qty)))
	}
	return totals
}
