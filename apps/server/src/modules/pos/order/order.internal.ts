import {
	BadRequestError,
	ConflictError,
	InternalServerError,
	NotFoundError,
} from '@/shared/errors/http-error.ts'

// ─── Error Factories ───

export const OrderError = {
	notFound: (id: number) =>
		new NotFoundError('Order not found', {
			code: 'ORDER_NOT_FOUND',
			context: { id },
		}),
	tableNotFound: (tableId: number) =>
		new NotFoundError('Table not found', {
			code: 'TABLE_NOT_FOUND',
			context: { tableId },
		}),
	tableWrongLocation: (tableId: number, locationId: number) =>
		new BadRequestError('Table does not belong to order location', {
			code: 'TABLE_WRONG_LOCATION',
			context: { tableId, locationId },
		}),
	notOpen: (id: number) =>
		new BadRequestError('Order is not in open status', {
			code: 'ORDER_NOT_OPEN',
			context: { id },
		}),
	deviceBound: (id: number, deviceCode: string) =>
		new ConflictError(
			`This order is open on tablet ${deviceCode}: change it there, or revoke the tablet`,
			{ code: 'ORDER_DEVICE_BOUND', context: { id, deviceCode } },
		),
	notVoidable: (id: number, status: string) =>
		new BadRequestError('Order cannot be voided in its current status', {
			code: 'ORDER_NOT_VOIDABLE',
			context: { id, status },
		}),
	externalRefLocationMismatch: (externalRef: string, orderId: number, locationId: number) =>
		new ConflictError('External reference already used by an order at another location', {
			code: 'ORDER_EXTERNAL_REF_CONFLICT',
			context: { externalRef, orderId, locationId },
		}),
	noActiveShift: (userId: number, locationId: number) =>
		new BadRequestError('No active shift found at this location', {
			code: 'NO_ACTIVE_SHIFT',
			context: { userId, locationId },
		}),
	notFullyPaid: (orderId: number, remaining: string) =>
		new BadRequestError('Order is not fully paid', {
			code: 'ORDER_NOT_FULLY_PAID',
			context: { orderId, remaining },
		}),
	paymentExceedsTotal: (orderId: number, excess: string) =>
		new BadRequestError('Payment amount exceeds remaining balance', {
			code: 'PAYMENT_EXCEEDS_TOTAL',
			context: { orderId, excess },
		}),
	menuItemNotFound: (menuItemId: number) =>
		new NotFoundError('Menu item not found', {
			code: 'MENU_ITEM_NOT_FOUND',
			context: { menuItemId },
		}),
	menuItemWrongLocation: (menuItemId: number, locationId: number) =>
		new BadRequestError('Menu item does not belong to order location', {
			code: 'MENU_ITEM_WRONG_LOCATION',
			context: { menuItemId, locationId },
		}),
	menuItemSoldOut: (menuItemId: number) =>
		new ConflictError('Menu item is sold out', {
			code: 'MENU_ITEM_SOLD_OUT',
			context: { menuItemId },
		}),
	paymentMethodNotAvailable: (methodId: number, locationId: number) =>
		new BadRequestError('Payment method not available at this location', {
			code: 'PAYMENT_METHOD_NOT_AVAILABLE',
			context: { methodId, locationId },
		}),
	paymentMethodNotFound: (methodId: number) =>
		new NotFoundError('Payment method not found', {
			code: 'PAYMENT_METHOD_NOT_FOUND',
			context: { methodId },
		}),
	receiptNoInvalid: (receiptNo: string, deviceCode: string) =>
		new BadRequestError("Receipt number is not of this device's sequence", {
			code: 'ORDER_RECEIPT_NO_INVALID',
			context: { receiptNo, deviceCode },
		}),
	receiptNoTaken: (receiptNo: string) =>
		new ConflictError('Receipt number already used by another order', {
			code: 'ORDER_RECEIPT_NO_TAKEN',
			context: { receiptNo },
		}),
	clientIdTaken: (clientId: string) =>
		new ConflictError('Order client id belongs to another device', {
			code: 'ORDER_CLIENT_ID_TAKEN',
			context: { clientId },
		}),
	revisionRefused: (id: number, status: string) =>
		new ConflictError('This order takes no later revision in its current status', {
			code: 'ORDER_REVISION_REFUSED',
			context: { id, status },
		}),
	revisionLinesChanged: (id: number) =>
		new BadRequestError(
			'A later revision must keep the stored lines in order; it may only void them',
			{ code: 'ORDER_REVISION_LINES_CHANGED', context: { id } },
		),
	notFlagged: (id: number) =>
		new BadRequestError('Order has no flags to review', {
			code: 'ORDER_NOT_FLAGGED',
			context: { id },
		}),
	flagsAlreadyReviewed: (id: number) =>
		new ConflictError("Order's flags are already reviewed", {
			code: 'ORDER_FLAGS_ALREADY_REVIEWED',
			context: { id },
		}),
	voucherAlreadyApplied: (orderId: number) =>
		new BadRequestError('A voucher is already applied to this order', {
			code: 'VOUCHER_ALREADY_APPLIED',
			context: { orderId },
		}),
	noVoucherApplied: (orderId: number) =>
		new BadRequestError('No voucher is applied to this order', {
			code: 'NO_VOUCHER_APPLIED',
			context: { orderId },
		}),
	createFailed: () =>
		new InternalServerError('Order creation failed', {
			code: 'ORDER_CREATE_FAILED',
		}),
	updateFailed: (id: number) =>
		new InternalServerError('Order update failed', {
			code: 'ORDER_UPDATE_FAILED',
			context: { id },
		}),
	paymentFailed: (orderId: number) =>
		new InternalServerError('Payment recording failed', {
			code: 'ORDER_PAYMENT_FAILED',
			context: { orderId },
		}),
}
