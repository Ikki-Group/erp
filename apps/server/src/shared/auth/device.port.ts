/** The paired tablet behind a device-authenticated request (ADR-0023 §1). */
interface AuthenticatedDevice {
	id: number
	code: string
	name: string
	locationId: number
}

/** The Store the device belongs to. */
interface DeviceLocation {
	id: number
	name: string
	address: string | null
}

// A type alias, not an interface: Elysia's macro `resolve` needs an indexable record.
export type DeviceAuthContext = {
	device: AuthenticatedDevice
	location: DeviceLocation
}

/** A stored device as the device-auth plugin needs it; `revokedAt` set means revoked. */
export type StoredDevice = DeviceAuthContext & {
	revokedAt: Date | null
	locationIsActive: boolean
}

/**
 * Source-of-truth lookup by credential hash, supplied by the composition root so the
 * plugin layer imports nothing from modules/ (same split as `SessionLookup`).
 */
export interface DeviceLookup {
	findByCredentialHash(credentialHash: string): Promise<StoredDevice | undefined>
	touchLastSeen(deviceId: number): Promise<void>
}
