import { locations } from '@/db/schema/core.ts'
import { users } from '@/db/schema/iam.ts'
import { posDevices } from '@/db/schema/pos.ts'

import { asc, eq, sql, takeFirst } from '@/infra/database/index.ts'
import type { DbContext } from '@/infra/database/index.ts'
import type { DeviceLookup, StoredDevice } from '@/shared/auth/device.port.ts'
import type { EntityRef } from '@/shared/types/utils.ts'

import type { DeviceDto } from './device.contract.ts'

// ─── Types ───

type DeviceInsert = typeof posDevices.$inferInsert
type DeviceUpdate = Partial<Omit<DeviceInsert, 'id'>>
type DeviceRow = typeof posDevices.$inferSelect

/** A device whose pairing code matched, with who issued the code (the audit actor). */
export interface PairingCandidate {
	id: number
	code: string
	name: string
	locationId: number
	locationName: string
	pairingExpiresAt: Date | null
	issuedBy: { id: number; name: string }
}

/** Maps a raw DB row to the DTO shape; hashes never leave the repo. */
function toDto(row: DeviceRow): DeviceDto {
	return {
		id: row.id,
		locationId: row.locationId,
		code: row.code,
		name: row.name,
		status: row.revokedAt ? 'revoked' : row.credentialHash ? 'paired' : 'pending',
		pairingExpiresAt: row.pairingExpiresAt,
		pairedAt: row.pairedAt,
		lastSeenAt: row.lastSeenAt,
		lastSyncAt: row.lastSyncAt,
		revokedAt: row.revokedAt,
		createdAt: row.createdAt,
	}
}

/** Serializes device-code assignment across concurrent registrations. */
const DEVICE_CODE_LOCK = 0x504f_5344 // 'POSD'

// ─── Interface ───

export interface IDeviceRepo extends DeviceLookup {
	readonly db: DbContext
	findById(id: number, db?: DbContext): Promise<DeviceDto | undefined>
	findByLocation(locationId: number, db?: DbContext): Promise<DeviceDto[]>
	findByPairingCodeHash(hash: string, db?: DbContext): Promise<PairingCandidate | undefined>
	/** Next device sequence; holds a transaction lock, so call it inside the insert's transaction. */
	nextSequence(db: DbContext): Promise<number>
	insert(data: DeviceInsert, db?: DbContext): Promise<EntityRef | undefined>
	update(id: number, data: DeviceUpdate, db?: DbContext): Promise<EntityRef | undefined>
}

// ─── Implementation ───

export class DeviceRepo implements IDeviceRepo {
	constructor(readonly db: DbContext) {}

	async findById(id: number, db: DbContext = this.db): Promise<DeviceDto | undefined> {
		const row = await db
			.select()
			.from(posDevices)
			.where(eq(posDevices.id, id))
			.limit(1)
			.then(takeFirst)
		return row ? toDto(row) : undefined
	}

	async findByLocation(locationId: number, db: DbContext = this.db): Promise<DeviceDto[]> {
		const rows = await db
			.select()
			.from(posDevices)
			.where(eq(posDevices.locationId, locationId))
			.orderBy(asc(posDevices.code))
		return rows.map(toDto)
	}

	async findByPairingCodeHash(
		hash: string,
		db: DbContext = this.db,
	): Promise<PairingCandidate | undefined> {
		return db
			.select({
				id: posDevices.id,
				code: posDevices.code,
				name: posDevices.name,
				locationId: posDevices.locationId,
				locationName: locations.name,
				pairingExpiresAt: posDevices.pairingExpiresAt,
				issuedBy: { id: users.id, name: users.name },
			})
			.from(posDevices)
			.innerJoin(locations, eq(locations.id, posDevices.locationId))
			.innerJoin(users, eq(users.id, posDevices.updatedBy))
			.where(eq(posDevices.pairingCodeHash, hash))
			.limit(1)
			.for('update', { of: posDevices })
			.then(takeFirst)
	}

	async findByCredentialHash(
		credentialHash: string,
		db: DbContext = this.db,
	): Promise<StoredDevice | undefined> {
		return db
			.select({
				device: {
					id: posDevices.id,
					code: posDevices.code,
					name: posDevices.name,
					locationId: posDevices.locationId,
				},
				location: { id: locations.id, name: locations.name, address: locations.address },
				revokedAt: posDevices.revokedAt,
				locationIsActive: locations.isActive,
			})
			.from(posDevices)
			.innerJoin(locations, eq(locations.id, posDevices.locationId))
			.where(eq(posDevices.credentialHash, credentialHash))
			.limit(1)
			.then(takeFirst)
	}

	async touchLastSeen(deviceId: number, db: DbContext = this.db): Promise<void> {
		await db.update(posDevices).set({ lastSeenAt: new Date() }).where(eq(posDevices.id, deviceId))
	}

	async nextSequence(db: DbContext): Promise<number> {
		await db.execute(sql`select pg_advisory_xact_lock(${DEVICE_CODE_LOCK})`)
		const row = await db
			.select({ max: sql<number | null>`max(substring(${posDevices.code} from 2)::int)` })
			.from(posDevices)
			.then(takeFirst)
		return Number(row?.max ?? 0) + 1
	}

	async insert(data: DeviceInsert, db: DbContext = this.db): Promise<EntityRef | undefined> {
		const [result] = await db.insert(posDevices).values(data).returning({ id: posDevices.id })
		return result
	}

	async update(
		id: number,
		data: DeviceUpdate,
		db: DbContext = this.db,
	): Promise<EntityRef | undefined> {
		const [result] = await db
			.update(posDevices)
			.set(data)
			.where(eq(posDevices.id, id))
			.returning({ id: posDevices.id })
		return result
	}
}
