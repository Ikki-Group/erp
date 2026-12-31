import type { Tx } from '@/infra/database/index.ts'
import type { Actor } from '@/shared/auth/actor.ts'
import type { DeviceAuthContext } from '@/shared/auth/device.port.ts'
import { Money } from '@/shared/domain/money.ts'

import type { DeviceOrder, OrderService } from '../order/order.service.ts'
import type { ShiftService } from '../shift/shift.service.ts'
import { OrderUpsertPayload, ShiftClosePayload, ShiftOpenPayload } from './sync.contract.ts'
import type { SyncPushEntryDto, SyncPushKindEnum, SyncPushResultDto } from './sync.contract.ts'
import { SyncError } from './sync.internal.ts'
import type { z } from 'zod'

// ─── Types ───

/** What an entry's unit of work runs with: the authenticated device and the checked cashier. */
interface PushEntryContext extends DeviceAuthContext {
	entry: SyncPushEntryDto
	/** The entry's cashier at the device's Store; the audit actor. */
	cashier: Actor
	/**
	 * Another user at the device's Store holding `permission` there (a manager authorizing a
	 * void); refuses an unknown user (`SYNC_VOIDER_UNKNOWN`) or a missing permission.
	 */
	staffAt: (userId: number, permission: string) => Promise<Actor>
}

type PushApplied = Omit<SyncPushResultDto, 'seq'>

/** An entry's result, and its cache invalidation to run once the entry committed. */
export interface PushOutcome {
	applied: PushApplied
	afterCommit?: () => Promise<void>
}

/** The part of an entry that runs inside its unit of work, after the device and cashier checks. */
export type PushStep = (ctx: PushEntryContext, tx: Tx) => Promise<PushOutcome>

/** One entry kind. */
export interface PushHandler {
	/** What the cashier needs at the device's Store (`shared/auth/permissions.ts`). */
	permission: string
	/**
	 * Before the unit of work: validates the payload and does read-only lookups of cached
	 * reference data (so the transaction holds its connection only for its own work), then
	 * returns the step to run inside it. The step must be re-runnable.
	 */
	prepare(entry: SyncPushEntryDto, auth: DeviceAuthContext): Promise<PushStep>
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

export function createPushHandlers(deps: {
	shiftService: ShiftService
	orderService: OrderService
}): PushHandlers {
	const { shiftService, orderService } = deps
	const shiftOutcome = (write: { id: number; duplicate: boolean }): PushOutcome => ({
		applied: result(write),
		...(write.duplicate ? {} : { afterCommit: () => shiftService.invalidateAfterWrite(write.id) }),
	})

	return {
		'shift.open': {
			permission: 'shift.open',
			prepare(entry) {
				const payload = parsePayload(ShiftOpenPayload, entry)
				return Promise.resolve(async ({ device, location, cashier }, tx) =>
					shiftOutcome(
						await shiftService.openOnDevice(
							{
								locationId: location.id,
								deviceId: device.id,
								clientId: entry.clientId,
								openingCash: Money.of(payload.openingCash),
								openedAt: payload.openedAt,
							},
							cashier,
							tx,
						),
					),
				)
			},
		},
		'shift.close': {
			permission: 'shift.close',
			prepare(entry) {
				const payload = parsePayload(ShiftClosePayload, entry)
				return Promise.resolve(async ({ device, cashier }, tx) =>
					shiftOutcome(
						await shiftService.closeOnDevice(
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
						),
					),
				)
			},
		},
		'order.upsert': {
			permission: 'order.create',
			async prepare(entry, { device, location }) {
				const payload = parsePayload(OrderUpsertPayload, entry)
				const voidOf = (v: z.output<typeof OrderUpsertPayload>['void']) =>
					v ? { at: v.voidedAt, reason: v.reason, by: v.voidedBy } : null
				const order: DeviceOrder = {
					locationId: location.id,
					device: { id: device.id, code: device.code },
					clientId: entry.clientId,
					revision: entry.revision,
					shiftClientId: payload.shiftClientId,
					receiptNo: payload.receiptNo,
					type: payload.type,
					tableId: payload.tableId ?? null,
					status: payload.status,
					orderedAt: payload.orderedAt,
					completedAt: payload.completedAt,
					notes: payload.notes ?? null,
					voucherCode: payload.voucherCode ?? null,
					discount: payload.discount ?? null,
					void: voidOf(payload.void),
					lines: payload.lines.map((line) => ({
						...line,
						notes: line.notes ?? null,
						discount: line.discount ?? null,
						void: voidOf(line.void),
					})),
					payments: payload.payments.map((payment) => ({
						...payment,
						reference: payment.reference ?? null,
					})),
					totals: payload.totals,
				}
				const priced = await orderService.priceDeviceOrder(order)
				return async ({ cashier, staffAt }, tx) => {
					if (order.payments.length > 0) cashier.assertCan(location.id, 'payment.create')
					const write = await orderService.upsertFromDevice(
						order,
						priced,
						{
							cashier,
							voider: (userId) =>
								userId === cashier.id ? Promise.resolve(cashier) : staffAt(userId, 'order.void'),
						},
						tx,
					)
					return {
						applied:
							write.flags.length > 0 ? { ...result(write), flags: write.flags } : result(write),
						...(write.duplicate
							? {}
							: { afterCommit: () => orderService.invalidateAfterDeviceWrite(write) }),
					}
				}
			},
		},
	}
}
