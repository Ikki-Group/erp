import type { Tx } from '@/infra/database/index.ts'
import { getLogger } from '@/infra/logger/index.ts'
import type { Actor } from '@/shared/auth/actor.ts'
import type { DeviceAuthContext } from '@/shared/auth/device.port.ts'
import { Money } from '@/shared/domain/money.ts'

import type { DeviceOrder, OrderService } from '../order/order.service.ts'
import type { ShiftService } from '../shift/shift.service.ts'
import { OrderUpsertPayload, ShiftClosePayload, ShiftOpenPayload } from './sync.contract.ts'
import type { SyncPushEntryDto, SyncPushKindEnum, SyncPushResultDto } from './sync.contract.ts'
import { SyncError } from './sync.internal.ts'
import type { z } from 'zod'

const logger = getLogger(['pos', 'sync'])

// ─── Types ───

/** What an entry's unit of work runs with: the authenticated device and the checked cashier. */
interface PushEntryContext extends DeviceAuthContext {
	entry: SyncPushEntryDto
	/** The entry's cashier at the device's Store; the audit actor. */
	cashier: Actor
}

export type PushApplied = Omit<SyncPushResultDto, 'seq'>

/** The part of an entry that runs inside its unit of work, after the device and cashier checks. */
export type PushStep = (ctx: PushEntryContext, tx: Tx) => Promise<PushApplied>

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

export function createPushHandlers(deps: {
	shiftService: ShiftService
	orderService: OrderService
}): PushHandlers {
	const { shiftService, orderService } = deps
	const invalidateShift = (applied: PushApplied) =>
		applied.status === 'applied'
			? shiftService.invalidateAfterWrite(applied.serverId)
			: Promise.resolve()

	return {
		'shift.open': {
			permission: 'shift.open',
			prepare(entry) {
				const payload = parsePayload(ShiftOpenPayload, entry)
				return Promise.resolve(async ({ device, location, cashier }, tx) =>
					result(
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
			afterCommit: invalidateShift,
		},
		'shift.close': {
			permission: 'shift.close',
			prepare(entry) {
				const payload = parsePayload(ShiftClosePayload, entry)
				return Promise.resolve(async ({ device, cashier }, tx) =>
					result(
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
			afterCommit: invalidateShift,
		},
		'order.upsert': {
			permission: 'order.create',
			async prepare(entry, { device, location }) {
				const payload = parsePayload(OrderUpsertPayload, entry)
				const order: DeviceOrder = {
					locationId: location.id,
					device: { id: device.id, code: device.code },
					clientId: entry.clientId,
					revision: entry.revision,
					shiftClientId: payload.shiftClientId,
					receiptNo: payload.receiptNo,
					type: payload.type,
					tableId: payload.tableId ?? null,
					orderedAt: payload.orderedAt,
					completedAt: payload.completedAt,
					notes: payload.notes ?? null,
					voucherCode: payload.voucherCode ?? null,
					lines: payload.lines.map((line) => ({ ...line, notes: line.notes ?? null })),
					payments: payload.payments.map((payment) => ({
						...payment,
						reference: payment.reference ?? null,
					})),
					totals: payload.totals,
				}
				const priced = await orderService.priceDeviceOrder(order)
				return async ({ cashier }, tx) => {
					if (order.payments.length > 0) cashier.assertCan(location.id, 'payment.create')
					const write = await orderService.upsertFromDevice(order, priced, cashier, tx)
					if (write.totalsMismatch) {
						// Stored as the `totals_mismatch` flag once conflict flags exist (ADR-0023 §6).
						logger.info('Pushed order totals differ from the server', {
							deviceId: device.id,
							orderId: write.id,
						})
					}
					return result(write)
				}
			},
			afterCommit: (applied) =>
				applied.status === 'applied'
					? orderService.invalidateAfterDeviceWrite(applied.serverId)
					: Promise.resolve(),
		},
	}
}
