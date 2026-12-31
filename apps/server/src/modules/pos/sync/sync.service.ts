import type { Tx } from '@/infra/database/index.ts'
import { PG_UNIQUE_VIOLATION, findPgError, toHttpError } from '@/infra/database/pg-errors.ts'
import { getLogger } from '@/infra/logger/index.ts'
import { actorFor } from '@/shared/auth/actor.ts'
import type { DeviceAuthContext } from '@/shared/auth/device.port.ts'
import { HttpError } from '@/shared/errors/http-error.ts'
import type { UnitOfWork } from '@/shared/uow/uow.port.ts'

import type {
	SyncPullDto,
	SyncPullQueryDto,
	SyncPushBodyDto,
	SyncPushDto,
	SyncPushEntryDto,
} from './sync.contract.ts'
import { SyncError } from './sync.internal.ts'
import type { PushHandler, PushHandlers, PushOutcome, PushStep } from './sync.push.ts'
import type { CashierAccess, ISyncRepo } from './sync.repo.ts'

// ─── Constants ───

/** ADR-0023 §10 defaults; company settings replace them when the offline limits are built. */
const OFFLINE_LIMIT_DEFAULTS = { offlineWarnHours: 4, offlineBlockHours: 24 }

// ─── Dependencies ───

interface SyncServiceDeps {
	repo: ISyncRepo
	uow: UnitOfWork
	push: PushHandlers
}

const logger = getLogger(['pos', 'sync'])

/** A refusal that stops the batch (4xx); anything else is a server fault the tablet retries. */
function entryRefusal(error: unknown): HttpError | undefined {
	const http = error instanceof HttpError ? error : toHttpError(error)
	return http && http.statusCode >= 400 && http.statusCode < 500 ? http : undefined
}

// ─── Service ───

export class SyncService {
	constructor(private readonly deps: SyncServiceDeps) {}

	/**
	 * Pull (ADR-0023 §3): everything the device's Store needs, read in one snapshot. The next
	 * cursor is the snapshot's xmin: every transaction below it had finished, so a write that
	 * commits during this pull has an id at or above it and comes back in the next pull. Rows
	 * and tombstones at or above the given cursor are returned; overlap is safe (the tablet
	 * upserts). No cursor, or one beyond this server's xids (another database), is a full
	 * snapshot.
	 */
	async handlePull(
		{ device, location }: DeviceAuthContext,
		query: SyncPullQueryDto,
	): Promise<SyncPullDto> {
		const { repo } = this.deps
		const pulled = await this.deps.uow.readSnapshot(async (tx) => {
			const snapshot = await repo.snapshot(tx)
			const since =
				query.cursor !== undefined && BigInt(query.cursor) <= BigInt(snapshot.xmax)
					? query.cursor
					: undefined
			// One after another: the snapshot is one connection.
			const changes = await repo.changes(location.id, since, tx)
			const tombstones = since === undefined ? [] : await repo.tombstones(location.id, since, tx)
			const staff = await repo.eligibleStaff(location.id, tx)
			const paymentMethods = await repo.paymentMethods(location.id, tx)
			const taxRate = await repo.taxRate(tx)
			const lastReceiptSeq = await repo.lastReceiptSeq(device.id, device.code, tx)
			const openShifts = await repo.openShifts(device.id, location.id, tx)
			return {
				cursor: snapshot.xmin,
				full: since === undefined,
				lastReceiptSeq,
				settings: { taxRate, ...OFFLINE_LIMIT_DEFAULTS },
				staff,
				paymentMethods,
				openShifts,
				changes,
				tombstones,
			}
		})

		const serverTime = new Date()
		await repo.markSynced(device.id, serverTime)
		return {
			...pulled,
			serverTime,
			device: {
				id: device.id,
				code: device.code,
				name: device.name,
				locationId: location.id,
				locationName: location.name,
				locationAddress: location.address,
			},
		}
	}

	/**
	 * Push (ADR-0023 §4): entries in order, each in its own unit of work. A refused entry
	 * stops the batch: earlier entries stay committed, later ones are not tried. Every entry
	 * re-checks the device (a revoke that commits mid-batch stops it) and its cashier's
	 * permission at the device's Store; the cashier is the audit actor.
	 */
	async handlePush(auth: DeviceAuthContext, body: SyncPushBodyDto): Promise<SyncPushDto> {
		const results: SyncPushDto['results'] = []
		for (const entry of body.entries) {
			const handler = this.deps.push[entry.kind]
			let outcome: PushOutcome
			try {
				outcome = await this.#runEntry(handler, entry, auth)
			} catch (error) {
				const refusal = entryRefusal(error)
				if (!refusal) throw error
				logger.warn('Push entry refused', {
					deviceId: auth.device.id,
					seq: entry.seq,
					kind: entry.kind,
					code: refusal.code,
				})
				return {
					results,
					stoppedAt: { seq: entry.seq, code: refusal.code, message: refusal.message },
				}
			}
			results.push({ seq: entry.seq, ...outcome.applied })
			await outcome.afterCommit?.()
		}
		return { results }
	}

	/**
	 * One unit of work per entry, after the handler's read-only `prepare`. A unique violation
	 * usually means a concurrent push of the same entry committed first: one more run sees the
	 * stored row and answers `duplicate` (or the real refusal).
	 */
	async #runEntry(
		handler: PushHandler,
		entry: SyncPushEntryDto,
		auth: DeviceAuthContext,
	): Promise<PushOutcome> {
		const step = await handler.prepare(entry, auth)
		const run = () => this.deps.uow.run((tx) => this.#applyEntry(step, handler, entry, auth, tx))
		try {
			return await run()
		} catch (error) {
			if (findPgError(error)?.code !== PG_UNIQUE_VIOLATION) throw error
			return run()
		}
	}

	async #applyEntry(
		step: PushStep,
		handler: PushHandler,
		entry: SyncPushEntryDto,
		{ device, location }: DeviceAuthContext,
		tx: Tx,
	): Promise<PushOutcome> {
		const { repo } = this.deps
		const current = await repo.lockDevice(device.id, tx)
		if (!current || current.revokedAt) throw SyncError.deviceRevoked(device.id)

		const actorAt = (access: CashierAccess, permission: string) =>
			actorFor(
				{
					sessionId: `device:${device.id}`,
					userId: access.id,
					userName: access.name,
					locationId: location.id,
					isOwner: access.isOwner,
					globalPermissions: [],
					access: { [String(location.id)]: access.permissions },
				},
				permission,
			)
		const access = await repo.cashierAt(entry.cashierId, location.id, tx)
		if (!access) throw SyncError.cashierUnknown(entry.cashierId)
		const cashier = actorAt(access, handler.permission)
		cashier.assertCan(location.id)

		// Another user named by the entry (a manager authorizing a void), loaded in this unit of work.
		const staffAt = async (userId: number, permission: string) => {
			const staff = await repo.cashierAt(userId, location.id, tx)
			if (!staff) throw SyncError.voiderUnknown(userId)
			const actor = actorAt(staff, permission)
			actor.assertCan(location.id)
			return actor
		}

		return step({ device, location, entry, cashier, staffAt }, tx)
	}
}
