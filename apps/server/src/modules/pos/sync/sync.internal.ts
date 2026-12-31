import { ForbiddenError, UnprocessableEntityError } from '@/shared/errors/http-error.ts'

// ─── Error Factories ───

export const SyncError = {
	payloadInvalid: (kind: string, detail: string) =>
		new UnprocessableEntityError(`Invalid ${kind} payload: ${detail}`, {
			code: 'SYNC_PAYLOAD_INVALID',
		}),
	cashierUnknown: (cashierId: number) =>
		new UnprocessableEntityError('Cashier not found or deactivated', {
			code: 'SYNC_CASHIER_UNKNOWN',
			context: { cashierId },
		}),
	voiderUnknown: (userId: number) =>
		new UnprocessableEntityError('The user who authorized the void is not found or deactivated', {
			code: 'SYNC_VOIDER_UNKNOWN',
			context: { userId },
		}),
	/** Same code as the device-auth plugin: revoked after the request was authenticated. */
	deviceRevoked: (deviceId: number) =>
		new ForbiddenError('Device has been revoked', {
			code: 'DEVICE_REVOKED',
			context: { deviceId },
		}),
}
