import type { AuditPort } from '@/shared/audit/audit.port.ts'
import { auditEntryOf } from '@/shared/audit/audit.port.ts'
import { stampCreate, stampUpdate } from '@/shared/audit/stamp.ts'
import type { Actor } from '@/shared/auth/actor.ts'
import {
	generateDeviceCredential,
	generatePairingCode,
	hashDeviceSecret,
	normalizePairingCode,
} from '@/shared/auth/device-credential.ts'
import type { DeviceAuthContext } from '@/shared/auth/device.port.ts'
import { mutate } from '@/shared/service/mutate.ts'
import type { MutationScope } from '@/shared/service/mutate.ts'
import type { EntityRef } from '@/shared/types/utils.ts'
import type { UnitOfWork } from '@/shared/uow/uow.port.ts'
import { assertFound } from '@/shared/utils/index.ts'

import type { LocationApi } from '@/modules/location/index.ts'

import type {
	DeviceCreateDto,
	DeviceDto,
	DeviceFilterDto,
	DevicePairingCodeDto,
	DevicePairingDto,
	DevicePairingResultDto,
	PairedDeviceDto,
} from './device.contract.ts'
import { DeviceError, PAIRING_CODE_TTL_MS, deviceCodeFor } from './device.internal.ts'
import type { IDeviceRepo } from './device.repo.ts'

// ─── Dependencies ───

export interface DeviceServiceDeps {
	repo: IDeviceRepo
	locationService: LocationApi['service']
	uow: UnitOfWork
	audit: AuditPort
}

function newPairingCode(): { pairingCode: string; pairingCodeHash: string; expiresAt: Date } {
	const pairingCode = generatePairingCode()
	return {
		pairingCode,
		pairingCodeHash: hashDeviceSecret(pairingCode),
		expiresAt: new Date(Date.now() + PAIRING_CODE_TTL_MS),
	}
}

// ─── Service ───

export class DeviceService {
	private readonly mutation: MutationScope

	constructor(private readonly deps: DeviceServiceDeps) {
		this.mutation = { uow: deps.uow, audit: deps.audit, module: 'pos-device', entity: 'device' }
	}

	// ─── Handlers (owner, web) ───

	async handleList(filter: DeviceFilterDto): Promise<DeviceDto[]> {
		return this.deps.repo.findByLocation(filter.locationId)
	}

	/** Registers a tablet at a Store and returns its first one-time pairing code. */
	async handleCreate(data: DeviceCreateDto, actor: Actor): Promise<DevicePairingCodeDto> {
		const location = await this.deps.locationService.handleGetById(data.locationId)
		if (location.type !== 'store') throw DeviceError.notStoreLocation(data.locationId)

		return mutate(this.mutation, actor, async (tx) => {
			const code = deviceCodeFor(await this.deps.repo.nextSequence(tx))
			const issued = newPairingCode()
			const written = await this.deps.repo.insert(
				{
					locationId: data.locationId,
					code,
					name: data.name,
					pairingCodeHash: issued.pairingCodeHash,
					pairingExpiresAt: issued.expiresAt,
					...stampCreate(actor.id),
				},
				tx,
			)
			if (!written) throw DeviceError.createFailed()
			return {
				result: {
					id: written.id,
					code,
					pairingCode: issued.pairingCode,
					pairingExpiresAt: issued.expiresAt,
				},
				audit: {
					action: 'create',
					summary: `Registered device ${code} "${data.name}" at ${location.name}`,
					newValues: { code, name: data.name, locationId: data.locationId },
				},
			}
		})
	}

	/** Re-pair: a new code for the same device; its old credential stops working now. */
	async handleIssuePairingCode(id: number, actor: Actor): Promise<DevicePairingCodeDto> {
		return mutate(this.mutation, actor, async (tx) => {
			const device = await this.#loadFor(id, actor, tx)
			const issued = newPairingCode()
			const written = await this.deps.repo.update(
				id,
				{
					credentialHash: null,
					revokedAt: null,
					pairingCodeHash: issued.pairingCodeHash,
					pairingExpiresAt: issued.expiresAt,
					...stampUpdate(actor.id),
				},
				tx,
			)
			if (!written) throw DeviceError.updateFailed(id)
			return {
				result: {
					id,
					code: device.code,
					pairingCode: issued.pairingCode,
					pairingExpiresAt: issued.expiresAt,
				},
				audit: {
					action: 'issue-code',
					summary: `Issued a pairing code for device ${device.code}; its previous credential is revoked`,
					oldValues: { status: device.status },
				},
			}
		})
	}

	async handleRevoke(id: number, actor: Actor): Promise<EntityRef> {
		return mutate(this.mutation, actor, async (tx) => {
			const device = await this.#loadFor(id, actor, tx)
			if (device.revokedAt) throw DeviceError.alreadyRevoked(id)
			const written = await this.deps.repo.update(
				id,
				{
					revokedAt: new Date(),
					pairingCodeHash: null,
					pairingExpiresAt: null,
					...stampUpdate(actor.id),
				},
				tx,
			)
			if (!written) throw DeviceError.updateFailed(id)
			return {
				result: written,
				audit: {
					action: 'revoke',
					summary: `Revoked device ${device.code} "${device.name}"`,
					oldValues: { status: device.status },
				},
			}
		})
	}

	// ─── Handlers (tablet) ───

	/**
	 * Public exchange of a one-time pairing code for a device credential. The row is
	 * locked, so two tablets racing with the same code cannot both pair. The audit actor
	 * is the user who issued the code. A tablet with unsent entries of another device is
	 * refused (409 `DEVICE_PAIRING_OTHER_DEVICE`) and the code stays usable (ADR-0023 §12).
	 */
	async handlePair(data: DevicePairingDto): Promise<DevicePairingResultDto> {
		const hash = hashDeviceSecret(normalizePairingCode(data.pairingCode))
		return this.deps.uow.run(async (tx) => {
			const candidate = await this.deps.repo.findByPairingCodeHash(hash, tx)
			if (!candidate?.pairingExpiresAt) throw DeviceError.pairingCodeInvalid()
			if (candidate.pairingExpiresAt.getTime() <= Date.now()) {
				throw DeviceError.pairingCodeExpired()
			}
			// Unsent outbox entries of another device would be pushed under this one: refuse
			// before the code is used, so the owner can re-issue one for the right device.
			if (
				data.hasUnsyncedEntries === true &&
				data.previousDeviceId !== undefined &&
				data.previousDeviceId !== candidate.id
			) {
				throw DeviceError.pairingOtherDevice()
			}

			const token = generateDeviceCredential()
			const now = new Date()
			const written = await this.deps.repo.update(
				candidate.id,
				{
					credentialHash: hashDeviceSecret(token),
					pairingCodeHash: null,
					pairingExpiresAt: null,
					revokedAt: null,
					pairedAt: now,
					lastSeenAt: now,
					updatedAt: now,
				},
				tx,
			)
			if (!written) throw DeviceError.updateFailed(candidate.id)

			await this.deps.audit.record(
				auditEntryOf(
					{ ...candidate.issuedBy, locationId: candidate.locationId },
					{
						module: this.mutation.module,
						entity: this.mutation.entity,
						entityId: candidate.id,
						action: 'pair',
						summary: `Paired device ${candidate.code} "${candidate.name}" with a pairing code`,
					},
				),
				tx,
			)

			return {
				token,
				device: {
					id: candidate.id,
					code: candidate.code,
					name: candidate.name,
					locationId: candidate.locationId,
					locationName: candidate.locationName,
				},
			}
		})
	}

	handleMe({ device, location }: DeviceAuthContext): PairedDeviceDto {
		return {
			id: device.id,
			code: device.code,
			name: device.name,
			locationId: device.locationId,
			locationName: location.name,
		}
	}

	// ─── Private ───

	/** Loads a device by id and authorizes the actor at its own Store. */
	async #loadFor(id: number, actor: Actor, tx: Parameters<IDeviceRepo['findById']>[1]) {
		const device = assertFound(await this.deps.repo.findById(id, tx), () =>
			DeviceError.notFound(id),
		)
		actor.assertCan(device.locationId)
		return device
	}
}
