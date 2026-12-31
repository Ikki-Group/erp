import { vouchers } from '@/db/schema/pos.ts'

import { CacheService } from '@/infra/cache/index.ts'
import type { CacheClient } from '@/infra/cache/index.ts'
import { checkConflict } from '@/infra/database/conflict.ts'
import type { DbContext } from '@/infra/database/index.ts'
import { auditEntryOf } from '@/shared/audit/audit.port.ts'
import type { AuditPort } from '@/shared/audit/audit.port.ts'
import { stampCreate, stampUpdate } from '@/shared/audit/stamp.ts'
import type { Actor } from '@/shared/auth/actor.ts'
import { Money } from '@/shared/domain/money.ts'
import type { WithPaginationResult } from '@/shared/types/pagination.ts'
import type { EntityRef } from '@/shared/types/utils.ts'
import type { UnitOfWork } from '@/shared/uow/uow.port.ts'
import { assertFound } from '@/shared/utils/index.ts'

import { voucherDiscount } from '../order/order.calculator.ts'
import type {
	VoucherCreateDto,
	VoucherDto,
	VoucherFilterDto,
	VoucherUpdateDto,
	VoucherValidateResponseDto,
} from './voucher.contract.ts'
import { VoucherError, VoucherValidationReason, uniqueFields } from './voucher.internal.ts'
import type { IVoucherRepo } from './voucher.repo.ts'

// ─── Cache Keys ───

function byCodeKey(code: string): string {
	return `pos-voucher:byCode:${code}`
}

// ─── Rules ───

type ValidationReason = (typeof VoucherValidationReason)[keyof typeof VoucherValidationReason]

/**
 * Why `voucher` does not apply to `subtotal` at `at`, in check order; null when it applies.
 * Usage is counted only when `countUsage` (a pushed order checks it in its transaction).
 */
function voucherProblem(
	voucher: VoucherDto,
	at: Date,
	subtotal: string | number,
	countUsage: boolean,
): ValidationReason | null {
	if (!voucher.isActive) return VoucherValidationReason.INACTIVE
	// Date range is inclusive.
	if (at < voucher.validFrom || at > voucher.validUntil) return VoucherValidationReason.EXPIRED
	if (countUsage && voucher.usageLimit !== null && voucher.usageCount >= voucher.usageLimit) {
		return VoucherValidationReason.USAGE_LIMIT_REACHED
	}
	if (voucher.minPurchase !== null && Money.of(subtotal).lt(Money.of(voucher.minPurchase))) {
		return VoucherValidationReason.BELOW_MIN_PURCHASE
	}
	return null
}

/** A voucher's discount terms, as a tablet order keeps them when the voucher is applied. */
interface DeviceVoucherTerms {
	type: VoucherDto['type']
	value: string
	maxDiscount: string | null
	minPurchase: string | null
}

/** A voucher code on an order pushed from a tablet, priced and judged (ADR-0023 §6). */
export interface DeviceVoucher {
	/** Null for an unknown code. */
	voucher: { id: number; code: string; terms: DeviceVoucherTerms } | null
	discountAmount: string
	/** Unknown, inactive, expired or below its minimum when sold (usage is checked in the transaction). */
	invalid: boolean
	/** Inactive or expired when sold: a fact of the sale, unlike the minimum on a changing subtotal. */
	lapsed: boolean
}

// ─── Service ───

export class VoucherService {
	private readonly cache: CacheService

	constructor(
		private readonly repo: IVoucherRepo,
		cacheClient: CacheClient,
		private readonly uow: UnitOfWork,
		private readonly audit: AuditPort,
	) {
		this.cache = CacheService.createWithDefaultKeys(cacheClient, 'pos-voucher')
	}

	// ─── Cached Reads ───

	async getById(id: number): Promise<VoucherDto | undefined> {
		return this.cache.getOrSetWithSkip({
			key: this.cache.keys.byId(id),
			factory: () => this.repo.findById(id),
		})
	}

	async getByCode(code: string): Promise<VoucherDto | undefined> {
		return this.cache.getOrSetWithSkip({
			key: byCodeKey(code),
			factory: () => this.repo.findByCode(code),
		})
	}

	// ─── Handlers ───

	async handleGetById(id: number): Promise<VoucherDto> {
		return assertFound(await this.getById(id), () => VoucherError.notFound(id))
	}

	async handleList(filter: VoucherFilterDto): Promise<WithPaginationResult<VoucherDto>> {
		return this.repo.findPage(filter)
	}

	async handleCreate(data: VoucherCreateDto, actor: Actor): Promise<EntityRef> {
		// 1. Check conflicts, insert, and audit atomically
		const result = await this.uow.run(async (tx) => {
			await checkConflict({
				db: tx,
				table: vouchers,
				pkColumn: vouchers.id,
				fields: uniqueFields,
				input: data,
			})

			const written = await this.repo.insert(
				{
					code: data.code,
					name: data.name,
					type: data.type,
					value: String(data.value),
					minPurchase:
						data.minPurchase === null || data.minPurchase === undefined
							? null
							: String(data.minPurchase),
					maxDiscount:
						data.maxDiscount === null || data.maxDiscount === undefined
							? null
							: String(data.maxDiscount),
					validFrom: data.validFrom,
					validUntil: data.validUntil,
					usageLimit: data.usageLimit ?? null,
					isActive: data.isActive,
					...stampCreate(actor.id),
				},
				tx,
			)
			if (!written) throw VoucherError.createFailed()

			await this.audit.record(
				auditEntryOf(actor, {
					module: 'pos-voucher',
					entity: 'voucher',
					entityId: written.id,
					action: 'create',
					summary: `Created voucher "${data.name}" (${data.code})`,
					newValues: { code: data.code, name: data.name, type: data.type, value: data.value },
				}),
				tx,
			)
			return written
		})

		// 2. Invalidate cache after commit
		await this.cache.invalidateStandard()
		return result
	}

	async handleUpdate(data: VoucherUpdateDto, actor: Actor): Promise<EntityRef> {
		const { id, ...updateData } = data

		// 1. Verify exists
		const existing = await this.handleGetById(id)

		// 2. Check conflicts, update, and audit atomically
		const result = await this.uow.run(async (tx) => {
			await checkConflict({
				db: tx,
				table: vouchers,
				pkColumn: vouchers.id,
				fields: uniqueFields,
				input: updateData,
				excludeId: id,
			})

			const written = await this.repo.update(
				id,
				{
					code: updateData.code,
					name: updateData.name,
					type: updateData.type,
					value: String(updateData.value),
					minPurchase:
						updateData.minPurchase === null || updateData.minPurchase === undefined
							? null
							: String(updateData.minPurchase),
					maxDiscount:
						updateData.maxDiscount === null || updateData.maxDiscount === undefined
							? null
							: String(updateData.maxDiscount),
					validFrom: updateData.validFrom,
					validUntil: updateData.validUntil,
					usageLimit: updateData.usageLimit ?? null,
					isActive: updateData.isActive,
					...stampUpdate(actor.id),
				},
				tx,
			)
			if (!written) throw VoucherError.updateFailed(id)

			await this.audit.record(
				auditEntryOf(actor, {
					module: 'pos-voucher',
					entity: 'voucher',
					entityId: id,
					action: 'update',
					summary: `Updated voucher "${updateData.name}" (${updateData.code})`,
					newValues: {
						code: updateData.code,
						name: updateData.name,
						type: updateData.type,
						value: updateData.value,
					},
				}),
				tx,
			)
			return written
		})

		// 3. Invalidate cache after commit
		await this.cache.invalidateStandard(id)
		await this.cache.deleteFromKeys([byCodeKey(existing.code), byCodeKey(updateData.code)])
		return result
	}

	async handleDelete(id: number, actor: Actor): Promise<EntityRef> {
		// 1. Verify exists
		const existing = await this.handleGetById(id)

		// 2. Delete and audit atomically
		const result = await this.uow.run(async (tx) => {
			const written = await this.repo.remove(id, stampUpdate(actor.id), tx)
			if (!written) throw VoucherError.deleteFailed(id)

			await this.audit.record(
				auditEntryOf(actor, {
					module: 'pos-voucher',
					entity: 'voucher',
					entityId: id,
					action: 'delete',
					summary: `Deleted voucher "${existing.name}" (${existing.code})`,
				}),
				tx,
			)
			return written
		})

		// 3. Invalidate cache after commit
		await this.cache.invalidateStandard(id)
		await this.cache.deleteFromKeys([byCodeKey(existing.code)])
		return result
	}

	// ─── Validation ───

	async handleValidate(
		code: string,
		orderTotal: string | number,
	): Promise<VoucherValidateResponseDto> {
		const voucher = await this.getByCode(code)
		if (!voucher) {
			return { valid: false, discountAmount: '0', reason: VoucherValidationReason.NOT_FOUND }
		}
		const reason = voucherProblem(voucher, new Date(), orderTotal, true)
		if (reason) return { valid: false, discountAmount: '0', reason }
		return { valid: true, discountAmount: voucherDiscount(voucher, String(orderTotal)) }
	}

	/**
	 * A tablet's voucher code (ADR-0023 §6): a known voucher always gives its discount, and is
	 * invalid when inactive, expired at `soldAt` (the tablet's time) or below its minimum. An
	 * unknown code gives none and is invalid. Usage is judged by `lockUsage` in the transaction.
	 * Read through the cache, or on the caller's transaction when `db` is given.
	 */
	async priceForDevice(
		code: string,
		soldAt: Date,
		subtotal: string,
		db?: DbContext,
	): Promise<DeviceVoucher> {
		const voucher = db ? await this.repo.findByCode(code, db) : await this.getByCode(code)
		if (!voucher) return { voucher: null, discountAmount: '0', invalid: true, lapsed: false }
		const problem = voucherProblem(voucher, soldAt, subtotal, false)
		const { type, value, maxDiscount, minPurchase } = voucher
		return {
			voucher: {
				id: voucher.id,
				code: voucher.code,
				terms: { type, value, maxDiscount, minPurchase },
			},
			discountAmount: voucherDiscount(voucher, subtotal),
			invalid: problem !== null,
			lapsed:
				problem === VoucherValidationReason.INACTIVE || problem === VoucherValidationReason.EXPIRED,
		}
	}

	// ─── Usage Tracking (called by pos/order) ───

	/** Increments usage inside the caller's transaction; call `invalidate` after commit. */
	async incrementUsage(id: number, db: DbContext): Promise<void> {
		await this.repo.incrementUsage(id, db)
	}

	/** Reverses one use inside the caller's transaction, floored at 0 (a voided order). */
	async decrementUsage(id: number, db: DbContext): Promise<void> {
		await this.repo.decrementUsage(id, db)
	}

	/**
	 * Locks the voucher row in the caller's transaction and tells whether it has already reached
	 * its limit before this order counts. The lock serializes concurrent pushes of one voucher.
	 */
	async lockUsage(id: number, db: DbContext): Promise<{ limitReached: boolean }> {
		const usage = await this.repo.findUsageForUpdate(id, db)
		return {
			limitReached:
				usage !== undefined && usage.usageLimit !== null && usage.usageCount >= usage.usageLimit,
		}
	}

	async invalidate(id: number): Promise<void> {
		const voucher = await this.repo.findById(id)
		await this.cache.invalidateStandard(id)
		if (voucher) await this.cache.deleteFromKeys([byCodeKey(voucher.code)])
	}
}
