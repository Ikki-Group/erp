import {
	BadRequestError,
	ConflictError,
	InternalServerError,
	NotFoundError,
} from '@/shared/errors/http-error.ts'

// ─── Error Factories ───

export const ShiftError = {
	notFound: (id: number) =>
		new NotFoundError('Shift not found', {
			code: 'SHIFT_NOT_FOUND',
			context: { id },
		}),
	notFoundByClientId: (clientId: string) =>
		new NotFoundError('Shift not found', {
			code: 'SHIFT_NOT_FOUND',
			context: { clientId },
		}),
	clientIdTaken: (clientId: string) =>
		new ConflictError('The shift client id belongs to another device', {
			code: 'SHIFT_CLIENT_ID_TAKEN',
			context: { clientId },
		}),
	ordersMissing: (id: number, missing: string[]) =>
		new ConflictError(`${missing.length} order(s) of the shift are not stored yet`, {
			code: 'SHIFT_ORDERS_MISSING',
			context: { id, missing },
		}),
	deviceBound: (id: number, deviceId: number) =>
		new ConflictError('This shift runs on a tablet: close it on the tablet', {
			code: 'SHIFT_DEVICE_BOUND',
			context: { id, deviceId },
		}),
	alreadyOpen: (userId: number, locationId: number) =>
		new BadRequestError('A shift is already open for this user at this location', {
			code: 'SHIFT_ALREADY_OPEN',
			context: { userId, locationId },
		}),
	notOpen: (id: number) =>
		new BadRequestError('Shift is not open', {
			code: 'SHIFT_NOT_OPEN',
			context: { id },
		}),
	notStoreLocation: (locationId: number) =>
		new BadRequestError('Shifts can only be opened at store-type locations', {
			code: 'SHIFT_NOT_STORE_LOCATION',
			context: { locationId },
		}),
	closeFailed: (id: number) =>
		new InternalServerError('Shift close failed', {
			code: 'SHIFT_CLOSE_FAILED',
			context: { id },
		}),
	openFailed: () =>
		new InternalServerError('Shift open failed', {
			code: 'SHIFT_OPEN_FAILED',
		}),
}
