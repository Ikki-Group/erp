import { defineEntityErrors } from '@/shared/errors/entity-errors.ts'
import { BadRequestError, ConflictError, UnauthorizedError } from '@/shared/errors/http-error.ts'

// ─── Constants ───

export const PAIRING_CODE_TTL_MS = 15 * 60 * 1000

/** `T01`, `T02`, … `T99`, `T100`: the next number after the highest one ever assigned. */
export function deviceCodeFor(sequence: number): string {
	return `T${String(sequence).padStart(2, '0')}`
}

// ─── Error Factories ───

export const DeviceError = {
	...defineEntityErrors('Device', 'DEVICE'),
	notStoreLocation: (locationId: number) =>
		new BadRequestError('Devices can only be registered at store-type locations', {
			code: 'DEVICE_NOT_STORE_LOCATION',
			context: { locationId },
		}),
	alreadyRevoked: (id: number) =>
		new ConflictError('Device is already revoked', {
			code: 'DEVICE_ALREADY_REVOKED',
			context: { id },
		}),
	// Unknown and already-used codes look the same, so the public endpoint reveals nothing.
	pairingCodeInvalid: () =>
		new UnauthorizedError('Pairing code is not valid', { code: 'DEVICE_PAIRING_CODE_INVALID' }),
	pairingOtherDevice: () =>
		new ConflictError(
			'This code is for another device and the tablet still has unsent changes; issue a new code for the device it was paired as',
			{ code: 'DEVICE_PAIRING_OTHER_DEVICE' },
		),
	pairingCodeExpired: () =>
		new UnauthorizedError('Pairing code has expired, ask for a new one', {
			code: 'DEVICE_PAIRING_CODE_EXPIRED',
		}),
}
