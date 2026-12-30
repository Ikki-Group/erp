import { Elysia } from 'elysia'

import { DEVICE_SECURITY } from '@/server/openapi.ts'
import { hashDeviceSecret } from '@/shared/auth/device-credential.ts'
import type { DeviceAuthContext, DeviceLookup } from '@/shared/auth/device.port.ts'
import { ForbiddenError, UnauthorizedError } from '@/shared/errors/http-error.ts'

const SCHEME = 'Device '

// The composition root (app.ts) supplies the DB-backed lookup, so this layer imports nothing from modules/.
let deviceLookup: DeviceLookup | undefined
export function configureDeviceLookup(lookup: DeviceLookup): void {
	deviceLookup = lookup
}
function requireDeviceLookup(): DeviceLookup {
	if (!deviceLookup) throw new Error('Device lookup is not configured')
	return deviceLookup
}

const unauthorized = () =>
	new UnauthorizedError('Device credential missing or not recognised', {
		code: 'DEVICE_UNAUTHORIZED',
	})

/** Resolves the paired tablet; unknown, replaced and revoked credentials never get through. */
async function resolveDevice(header: string | undefined): Promise<DeviceAuthContext> {
	const token = header?.startsWith(SCHEME) ? header.slice(SCHEME.length).trim() : ''
	if (!token) throw unauthorized()

	const lookup = requireDeviceLookup()
	const stored = await lookup.findByCredentialHash(hashDeviceSecret(token))
	if (!stored) throw unauthorized()
	if (stored.revokedAt) {
		throw new ForbiddenError('Device has been revoked', {
			code: 'DEVICE_REVOKED',
			context: { deviceId: stored.device.id },
		})
	}
	if (!stored.locationIsActive) {
		throw new ForbiddenError('Device store is inactive', {
			code: 'DEVICE_LOCATION_INACTIVE',
			context: { locationId: stored.location.id },
		})
	}

	await lookup.touchLastSeen(stored.device.id)
	return { device: stored.device, location: stored.location }
}

/**
 * Tablet routes: `{ device: true }` authenticates `Authorization: Device <token>`
 * (not a user session) and resolves `{ device, location }`, the device's Store.
 * Unknown or replaced credential → 401 `DEVICE_UNAUTHORIZED`; revoked device → 403
 * `DEVICE_REVOKED`; deactivated Store → 403 `DEVICE_LOCATION_INACTIVE`.
 */
export const deviceAuth = new Elysia({ name: 'device-auth' }).macro({
	device: {
		detail: { security: DEVICE_SECURITY },
		resolve: ({ headers }) => resolveDevice(headers['authorization']),
	},
})
