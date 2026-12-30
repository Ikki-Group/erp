import { CacheService } from '@/infra/cache/index.ts'
import type { CacheClient } from '@/infra/cache/index.ts'
import type { Tx } from '@/infra/database/index.ts'
import { auditEntryOf } from '@/shared/audit/audit.port.ts'
import type { AuditPort } from '@/shared/audit/audit.port.ts'
import type { Actor } from '@/shared/auth/actor.ts'
import { Money } from '@/shared/domain/money.ts'
import type { WithPaginationResult } from '@/shared/types/pagination.ts'
import type { EntityRef } from '@/shared/types/utils.ts'
import type { UnitOfWork } from '@/shared/uow/uow.port.ts'
import { assertFound } from '@/shared/utils/index.ts'

import type { LocationApi } from '@/modules/location/index.ts'

import type {
	ShiftCloseDto,
	ShiftDetailDto,
	ShiftDto,
	ShiftFilterDto,
	ShiftOpenDto,
} from './shift.contract.ts'
import { ShiftError } from './shift.internal.ts'
import type { IShiftRepo } from './shift.repo.ts'

// ─── Types ───

/** A tablet's shift open, already validated (push entry `shift.open`). */
export interface DeviceShiftOpen {
	locationId: number
	deviceId: number
	clientId: string
	openingCash: Money
	/** The tablet's time: the shift's business timestamp. */
	openedAt: Date
}

/** A tablet's shift close (push entry `shift.close`). */
export interface DeviceShiftClose {
	deviceId: number
	clientId: string
	closingCash: Money
	closedAt: Date
	notes: string | null
	/** Client ids of every order the tablet holds for the shift. */
	orderClientIds: string[]
}

export interface DeviceShiftWrite {
	id: number
	/** Already stored by an earlier push: nothing was written. */
	duplicate: boolean
}

type ShiftInsert = Parameters<IShiftRepo['insert']>[0]

/** A stored shift for a repeated client id; another device's id is a conflict. */
function replayed(
	stored: ShiftDto,
	data: { clientId: string; deviceId: number },
): DeviceShiftWrite {
	if (stored.deviceId !== data.deviceId) throw ShiftError.clientIdTaken(data.clientId)
	return { id: stored.id, duplicate: true }
}

// ─── Service ───

export class ShiftService {
	private readonly cache: CacheService

	constructor(
		private readonly repo: IShiftRepo,
		cacheClient: CacheClient,
		private readonly locationService: LocationApi['service'],
		private readonly uow: UnitOfWork,
		private readonly audit: AuditPort,
	) {
		this.cache = CacheService.createWithDefaultKeys(cacheClient, 'pos-shift')
	}

	// ─── Cached Reads ───

	async getById(id: number): Promise<ShiftDto | undefined> {
		return this.cache.getOrSetWithSkip({
			key: this.cache.keys.byId(id),
			factory: () => this.repo.findById(id),
		})
	}

	// ─── Handlers ───

	async handleOpen(data: ShiftOpenDto, actor: Actor): Promise<EntityRef> {
		// 1. Validate location is store type
		const location = await this.locationService.handleGetById(data.locationId)
		if (location.type !== 'store') {
			throw ShiftError.notStoreLocation(data.locationId)
		}

		// 2. Check no existing open shift for this user at this location
		const existing = await this.repo.findActive(actor.id, data.locationId)
		if (existing) {
			throw ShiftError.alreadyOpen(actor.id, data.locationId)
		}

		// 3. Insert shift and audit atomically
		const result = await this.uow.run(async (tx) => {
			const written = await this.#open(
				{
					locationId: data.locationId,
					userId: actor.id,
					status: 'open',
					openingCash: String(data.openingCash),
				},
				actor,
				tx,
			)
			if (!written) throw ShiftError.openFailed()
			return written
		})

		// 4. Invalidate cache after commit
		await this.cache.invalidateStandard()
		return result
	}

	async handleClose(data: ShiftCloseDto, actor: Actor): Promise<EntityRef> {
		// 1. Find shift, assert found and open
		const shift = assertFound(await this.repo.findById(data.shiftId), () =>
			ShiftError.notFound(data.shiftId),
		)
		actor.assertCan(shift.locationId)
		if (shift.status !== 'open') {
			throw ShiftError.notOpen(data.shiftId)
		}

		// 2. Check ownership — own shift or requires close-other permission at its location
		this.#assertMayClose(shift, actor)

		// 3. Update shift and audit atomically
		const result = await this.uow.run(async (tx) => {
			const current = assertFound(await this.repo.findById(data.shiftId, tx), () =>
				ShiftError.notFound(data.shiftId),
			)
			if (current.status !== 'open') throw ShiftError.notOpen(data.shiftId)
			// A tablet's shift closes on the tablet, which knows its orders; a revoked (lost)
			// tablet's shift may close here. The device row stays locked until commit, so a
			// revoke or re-pair cannot change the answer meanwhile.
			if (current.deviceId !== null && !(await this.repo.isDeviceRevoked(current.deviceId, tx))) {
				throw ShiftError.deviceBound(current.id, current.deviceId)
			}
			return this.#close(
				current,
				{
					closingCash: Money.of(String(data.closingCash)),
					closedAt: new Date(),
					notes: data.notes ?? null,
				},
				actor,
				tx,
			)
		})

		// 4. Invalidate cache after commit
		await this.cache.invalidateStandard(data.shiftId)
		return result
	}

	// ─── Device shifts (push, ADR-0023 §8) ───

	/**
	 * Opens a tablet shift inside the caller's unit of work. A client id already stored for
	 * this device is a duplicate. One open shift per cashier per Store per device. A
	 * concurrent duplicate fails on a unique index; the push runs the entry again.
	 */
	async openOnDevice(data: DeviceShiftOpen, actor: Actor, tx: Tx): Promise<DeviceShiftWrite> {
		const existing = await this.repo.findByClientId(data.clientId, tx)
		if (existing) return replayed(existing, data)
		if (await this.repo.findActiveOnDevice(actor.id, data.locationId, data.deviceId, tx)) {
			// A concurrent push of this same entry may have committed between the two reads.
			const committed = await this.repo.findByClientId(data.clientId, tx)
			if (committed) return replayed(committed, data)
			throw ShiftError.alreadyOpen(actor.id, data.locationId)
		}

		const written = await this.#open(
			{
				locationId: data.locationId,
				userId: actor.id,
				status: 'open',
				openingCash: data.openingCash.toAmount(),
				openedAt: data.openedAt,
				deviceId: data.deviceId,
				clientId: data.clientId,
			},
			actor,
			tx,
		)
		if (!written) throw ShiftError.openFailed()
		return { id: written.id, duplicate: false }
	}

	/**
	 * Closes a tablet shift inside the caller's unit of work, once every order the tablet
	 * lists for it is stored. Expected cash = opening cash + stored cash payments. A shift
	 * that is already closed is a duplicate.
	 */
	async closeOnDevice(data: DeviceShiftClose, actor: Actor, tx: Tx): Promise<DeviceShiftWrite> {
		const shift = await this.repo.findByClientId(data.clientId, tx, { forUpdate: true })
		if (!shift || shift.deviceId !== data.deviceId) {
			throw ShiftError.notFoundByClientId(data.clientId)
		}
		if (shift.status !== 'open') return { id: shift.id, duplicate: true }
		this.#assertMayClose(shift, actor)

		const stored = new Set(await this.repo.storedOrderClientIds(shift.id, data.orderClientIds, tx))
		const missing = data.orderClientIds.filter((clientId) => !stored.has(clientId))
		if (missing.length > 0) throw ShiftError.ordersMissing(shift.id, missing)

		await this.#close(
			shift,
			{ closingCash: data.closingCash, closedAt: data.closedAt, notes: data.notes },
			actor,
			tx,
		)
		return { id: shift.id, duplicate: false }
	}

	/** Cache invalidation after a device shift write commits. */
	async invalidateAfterWrite(id: number): Promise<void> {
		await this.cache.invalidateStandard(id)
	}

	/** The tablet's shift by its client id, inside the caller's unit of work (order push). */
	async getOnDevice(clientId: string, deviceId: number, tx: Tx): Promise<ShiftDto> {
		const shift = await this.repo.findByClientId(clientId, tx)
		if (!shift || shift.deviceId !== deviceId) throw ShiftError.notFoundByClientId(clientId)
		return shift
	}

	/** The user's open shift at a location (used by order creation). */
	async findActive(userId: number, locationId: number): Promise<ShiftDto | null> {
		return (await this.repo.findActive(userId, locationId)) ?? null
	}

	/** The actor's open shift at the active location; null when no location is selected. */
	handleGetActive(actor: Actor): Promise<ShiftDto | null> {
		return actor.locationId === null
			? Promise.resolve(null)
			: this.findActive(actor.id, actor.locationId)
	}

	async handleList(filter: ShiftFilterDto): Promise<WithPaginationResult<ShiftDto>> {
		return this.repo.findPage(filter)
	}

	async handleDetail(id: number, actor: Actor): Promise<ShiftDetailDto> {
		const detail = assertFound(await this.repo.findDetail(id), () => ShiftError.notFound(id))
		actor.assertCan(detail.locationId)
		return detail
	}

	// ─── Private ───

	#assertMayClose(shift: ShiftDto, actor: Actor): void {
		if (shift.userId !== actor.id) actor.assertCan(shift.locationId, 'shift.close-other')
	}

	async #open(data: ShiftInsert, actor: Actor, tx: Tx): Promise<EntityRef | undefined> {
		const written = await this.repo.insert(data, tx)
		if (!written) return undefined
		await this.audit.record(
			auditEntryOf(actor, {
				module: 'pos-shift',
				entity: 'cashier_shift',
				entityId: written.id,
				action: 'create',
				summary: `Opened shift at location ${data.locationId} with opening cash ${data.openingCash}${data.deviceId ? ` on device #${data.deviceId}` : ''}`,
				newValues: {
					locationId: data.locationId,
					openingCash: data.openingCash,
					...(data.deviceId ? { deviceId: data.deviceId } : {}),
				},
			}),
			tx,
		)
		return written
	}

	async #close(
		current: ShiftDto,
		data: { closingCash: Money; closedAt: Date; notes: string | null },
		actor: Actor,
		tx: Tx,
	): Promise<EntityRef> {
		const cashPayments = await this.repo.sumCashPayments(current.id, tx)
		const expectedCash = Money.of(current.openingCash).add(Money.of(cashPayments))
		const { closingCash } = data
		const written = await this.repo.update(
			current.id,
			{
				status: 'closed',
				closedAt: data.closedAt,
				closingCash: closingCash.toAmount(),
				expectedCash: expectedCash.toAmount(),
				notes: data.notes,
			},
			tx,
		)
		if (!written) throw ShiftError.closeFailed(current.id)

		await this.audit.record(
			auditEntryOf(actor, {
				module: 'pos-shift',
				entity: 'cashier_shift',
				entityId: current.id,
				action: 'update',
				summary: `Closed shift #${current.id} — closing: ${closingCash.toAmount()}, expected: ${expectedCash.toAmount()}`,
				oldValues: { status: 'open' },
				newValues: {
					status: 'closed',
					closingCash: closingCash.toAmount(),
					expectedCash: expectedCash.toAmount(),
					variance: closingCash.sub(expectedCash).toAmount(),
				},
			}),
			tx,
		)
		return written
	}
}
