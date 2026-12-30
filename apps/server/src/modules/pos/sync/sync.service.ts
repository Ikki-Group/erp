import type { DeviceAuthContext } from '@/shared/auth/device.port.ts'
import type { UnitOfWork } from '@/shared/uow/uow.port.ts'

import type { SyncPullDto, SyncPullQueryDto } from './sync.contract.ts'
import type { ISyncRepo } from './sync.repo.ts'

// ─── Constants ───

/** ADR-0023 §10 defaults; company settings replace them when the offline limits are built. */
const OFFLINE_LIMIT_DEFAULTS = { offlineWarnHours: 4, offlineBlockHours: 24 }

// ─── Dependencies ───

interface SyncServiceDeps {
	repo: ISyncRepo
	uow: UnitOfWork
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
			const lastReceiptSeq = await repo.lastReceiptSeq(location.id, device.code, tx)
			return {
				cursor: snapshot.xmin,
				full: since === undefined,
				lastReceiptSeq,
				settings: { taxRate, ...OFFLINE_LIMIT_DEFAULTS },
				staff,
				paymentMethods,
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
}
