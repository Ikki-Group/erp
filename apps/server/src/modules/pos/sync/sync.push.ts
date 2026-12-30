import type { Tx } from '@/infra/database/index.ts'
import type { Actor } from '@/shared/auth/actor.ts'
import type { DeviceAuthContext } from '@/shared/auth/device.port.ts'
import { Money } from '@/shared/domain/money.ts'

import type { ShiftService } from '../shift/shift.service.ts'
import { ShiftClosePayload, ShiftOpenPayload } from './sync.contract.ts'
import type { SyncPushEntryDto, SyncPushKindEnum, SyncPushResultDto } from './sync.contract.ts'
import { SyncError } from './sync.internal.ts'
import type { z } from 'zod'

// ─── Types ───

/** What an entry's unit of work runs with: the authenticated device and the checked cashier. */
interface PushEntryContext extends DeviceAuthContext {
	entry: SyncPushEntryDto
	/** The entry's cashier at the device's Store; the audit actor. */
	cashier: Actor
}

export type PushApplied = Omit<SyncPushResultDto, 'seq'>

/** One entry kind. The dispatcher has already checked the device and `permission`. */
export interface PushHandler {
	/** What the cashier needs at the device's Store (`shared/auth/permissions.ts`). */
	permission: string
	/** Validates the payload and applies it inside the entry's unit of work. */
	apply(ctx: PushEntryContext, tx: Tx): Promise<PushApplied>
	/** After the entry committed: cache invalidation. */
	afterCommit?(applied: PushApplied): Promise<void>
}

/** Every kind has exactly one handler; adding a kind = an enum value plus a handler here. */
export type PushHandlers = Record<SyncPushKindEnum, PushHandler>

// ─── Helpers ───

function parsePayload<S extends z.ZodType>(schema: S, entry: SyncPushEntryDto): z.output<S> {
	const parsed = schema.safeParse(entry.payload)
	if (parsed.success) return parsed.data
	const detail = parsed.error.issues
		.map((issue) => `${issue.path.join('.') || 'payload'}: ${issue.message}`)
		.join('; ')
	throw SyncError.payloadInvalid(entry.kind, detail)
}

function result(write: { id: number; duplicate: boolean }): PushApplied {
	return { status: write.duplicate ? 'duplicate' : 'applied', serverId: write.id }
}

// ─── Handlers ───

export function createPushHandlers(deps: { shiftService: ShiftService }): PushHandlers {
	const { shiftService } = deps
	const invalidateShift = (applied: PushApplied) =>
		applied.status === 'applied'
			? shiftService.invalidateAfterWrite(applied.serverId)
			: Promise.resolve()

	return {
		'shift.open': {
			permission: 'shift.open',
			async apply({ entry, device, location, cashier }, tx) {
				const payload = parsePayload(ShiftOpenPayload, entry)
				const write = await shiftService.openOnDevice(
					{
						locationId: location.id,
						deviceId: device.id,
						clientId: entry.clientId,
						openingCash: Money.of(payload.openingCash),
						openedAt: payload.openedAt,
					},
					cashier,
					tx,
				)
				return result(write)
			},
			afterCommit: invalidateShift,
		},
		'shift.close': {
			permission: 'shift.close',
			async apply({ entry, device, cashier }, tx) {
				const payload = parsePayload(ShiftClosePayload, entry)
				const write = await shiftService.closeOnDevice(
					{
						deviceId: device.id,
						clientId: entry.clientId,
						closingCash: Money.of(payload.closingCash),
						closedAt: payload.closedAt,
						notes: payload.notes ?? null,
						orderClientIds: payload.orderClientIds,
					},
					cashier,
					tx,
				)
				return result(write)
			},
			afterCommit: invalidateShift,
		},
	}
}
