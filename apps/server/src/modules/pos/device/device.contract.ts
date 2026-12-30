import { z } from 'zod'

import { zc, zp } from '@/shared/schema/index.ts'

// ─── Enums ───

/** `pending`: no credential yet (a code may be outstanding or expired). */
export const DeviceStatusEnum = z.enum(['pending', 'paired', 'revoked'])
export type DeviceStatusEnum = z.infer<typeof DeviceStatusEnum>

// ─── Response ───

export const DeviceDto = z.object({
	id: zp.id,
	locationId: zp.id,
	code: zp.str,
	name: zp.str,
	status: DeviceStatusEnum,
	pairingExpiresAt: zp.datetime.nullable(),
	pairedAt: zp.datetime.nullable(),
	lastSeenAt: zp.datetime.nullable(),
	lastSyncAt: zp.datetime.nullable(),
	revokedAt: zp.datetime.nullable(),
	createdAt: zp.datetime,
})
export type DeviceDto = z.infer<typeof DeviceDto>

/** The one-time pairing code is returned once, here, and stored only hashed. */
export const DevicePairingCodeDto = z.object({
	id: zp.id,
	code: zp.str,
	pairingCode: zp.str,
	pairingExpiresAt: zp.datetime,
})
export type DevicePairingCodeDto = z.infer<typeof DevicePairingCodeDto>

/** What a tablet knows about itself: its device and its Store. */
export const PairedDeviceDto = z.object({
	id: zp.id,
	code: zp.str,
	name: zp.str,
	locationId: zp.id,
	locationName: zp.str,
})
export type PairedDeviceDto = z.infer<typeof PairedDeviceDto>

export const DevicePairingResultDto = z.object({
	/** Device credential: send as `Authorization: Device <token>`. Shown once. */
	token: zp.str,
	device: PairedDeviceDto,
})
export type DevicePairingResultDto = z.infer<typeof DevicePairingResultDto>

// ─── Requests ───

export const DeviceFilterDto = z.object({
	locationId: z.coerce.number().int().positive(),
})
export type DeviceFilterDto = z.infer<typeof DeviceFilterDto>

export const DeviceCreateDto = z.object({
	locationId: zp.id,
	name: zc.strTrim.max(100),
})
export type DeviceCreateDto = z.infer<typeof DeviceCreateDto>

export const DeviceIdParamDto = z.object({
	id: z.coerce.number().int().positive(),
})

export const DevicePairingDto = z.object({
	pairingCode: zc.strTrim.max(32),
	/** The device this tablet was paired as (from its last pull), if any. */
	previousDeviceId: zp.id.optional(),
	/** The tablet's outbox still holds entries (pending or failed) of `previousDeviceId`. */
	hasUnsyncedEntries: zp.bool.optional(),
})
export type DevicePairingDto = z.infer<typeof DevicePairingDto>
