import { z } from 'zod'

import { zp } from '@/shared/schema/index.ts'

// ─── Query ───

export const SyncPullQueryDto = z.object({
	/** The `cursor` of the previous pull; omit for a full snapshot. */
	cursor: z
		.string()
		.regex(/^\d{1,20}$/u)
		.optional(),
})
export type SyncPullQueryDto = z.infer<typeof SyncPullQueryDto>

// ─── Delta rows ───

const int = z.number().int()

export const SyncCategoryDto = z.object({
	id: zp.id,
	name: zp.str,
	parentId: zp.id.nullable(),
	sortOrder: int,
})
export type SyncCategoryDto = z.infer<typeof SyncCategoryDto>

export const SyncItemDto = z.object({
	id: zp.id,
	categoryId: zp.id.nullable(),
	sku: zp.str,
	name: zp.str,
	basePrice: zp.str,
	status: z.enum(['active', 'inactive']),
	isSoldOut: zp.bool,
	imageUrl: zp.str.nullable(),
})
export type SyncItemDto = z.infer<typeof SyncItemDto>

export const SyncModifierGroupDto = z.object({
	id: zp.id,
	name: zp.str,
	selectionType: z.enum(['single', 'multiple']),
	isRequired: zp.bool,
	minSelect: int,
	maxSelect: int.nullable(),
})
export type SyncModifierGroupDto = z.infer<typeof SyncModifierGroupDto>

export const SyncModifierOptionDto = z.object({
	id: zp.id,
	groupId: zp.id,
	name: zp.str,
	/** Amount, may be negative. */
	priceAdjustment: zp.str,
	isDefault: zp.bool,
	sortOrder: int,
	isActive: zp.bool,
})
export type SyncModifierOptionDto = z.infer<typeof SyncModifierOptionDto>

export const SyncItemModifierDto = z.object({
	id: zp.id,
	menuItemId: zp.id,
	modifierGroupId: zp.id,
	sortOrder: int,
})
export type SyncItemModifierDto = z.infer<typeof SyncItemModifierDto>

export const SyncTableDto = z.object({
	id: zp.id,
	number: zp.str,
	capacity: int,
	status: z.enum(['available', 'occupied', 'reserved']),
	isActive: zp.bool,
})
export type SyncTableDto = z.infer<typeof SyncTableDto>

export const SyncVoucherDto = z.object({
	id: zp.id,
	code: zp.str,
	name: zp.str,
	type: z.enum(['percentage', 'fixed']),
	/** Percent (2 dp) or amount. */
	value: zp.str,
	minPurchase: zp.str.nullable(),
	maxDiscount: zp.str.nullable(),
	validFrom: zp.datetime,
	validUntil: zp.datetime,
	usageLimit: int.nullable(),
	usageCount: int,
	isActive: zp.bool,
})
export type SyncVoucherDto = z.infer<typeof SyncVoucherDto>

export const SyncChangesDto = z.object({
	categories: z.array(SyncCategoryDto),
	items: z.array(SyncItemDto),
	modifierGroups: z.array(SyncModifierGroupDto),
	modifierOptions: z.array(SyncModifierOptionDto),
	itemModifiers: z.array(SyncItemModifierDto),
	tables: z.array(SyncTableDto),
	vouchers: z.array(SyncVoucherDto),
})
export type SyncChangesDto = z.infer<typeof SyncChangesDto>

/** A delta set name; tombstones name the set their row belonged to. */
export const SyncEntityEnum = z.enum(SyncChangesDto.keyof().options)
export type SyncEntityEnum = z.infer<typeof SyncEntityEnum>

export const SyncTombstoneDto = z.object({
	entity: SyncEntityEnum,
	id: zp.id,
})
export type SyncTombstoneDto = z.infer<typeof SyncTombstoneDto>

// ─── Reference sets (sent whole on every pull) ───

/** A user who may unlock the device (ADR-0023 §2) with their permissions at its Store. */
export const SyncStaffDto = z.object({
	id: zp.id,
	name: zp.str,
	/** bcrypt `$2b$` cost 10 of the 6-digit PIN, verified on the tablet. */
	pinHash: zp.str,
	isOwner: zp.bool,
	permissions: z.array(zp.str),
})
export type SyncStaffDto = z.infer<typeof SyncStaffDto>

export const SyncPaymentMethodDto = z.object({
	id: zp.id,
	code: zp.str,
	name: zp.str,
	type: z.enum(['cash', 'digital']),
})
export type SyncPaymentMethodDto = z.infer<typeof SyncPaymentMethodDto>

export const SyncSettingsDto = z.object({
	/** Company tax rate in percent. */
	taxRate: zp.str,
	offlineWarnHours: int,
	offlineBlockHours: int,
})
export type SyncSettingsDto = z.infer<typeof SyncSettingsDto>

export const SyncDeviceDto = z.object({
	id: zp.id,
	code: zp.str,
	name: zp.str,
	locationId: zp.id,
	locationName: zp.str,
	locationAddress: zp.str.nullable(),
})
export type SyncDeviceDto = z.infer<typeof SyncDeviceDto>

/** An open shift of this device on the server: the tablet adopts it after losing its data. */
export const SyncOpenShiftDto = z.object({
	clientId: zp.str,
	cashierId: zp.id,
	openedAt: zp.datetime,
	openingCash: zp.str,
})
export type SyncOpenShiftDto = z.infer<typeof SyncOpenShiftDto>

// ─── Response ───

export const SyncPullDto = z.object({
	/** Send back as `?cursor=` on the next pull. */
	cursor: zp.str,
	/** True: a full snapshot, replace every local delta table. False: upsert changes, delete tombstones. */
	full: zp.bool,
	serverTime: zp.datetime,
	device: SyncDeviceDto,
	/** Highest receipt sequence stored for this device (`<code>-<seq>` order numbers), 0 if none. */
	lastReceiptSeq: int,
	settings: SyncSettingsDto,
	staff: z.array(SyncStaffDto),
	paymentMethods: z.array(SyncPaymentMethodDto),
	/** This device's open shifts, sent whole every pull. */
	openShifts: z.array(SyncOpenShiftDto),
	changes: SyncChangesDto,
	tombstones: z.array(SyncTombstoneDto),
})
export type SyncPullDto = z.infer<typeof SyncPullDto>

// ─── Push (ADR-0023 §4) ───

/** Push batch limit. */
export const PUSH_BATCH_MAX = 50

/** Entry kinds the server applies; each has one handler in `sync.push.ts`. */
export const SyncPushKindEnum = z.enum(['shift.open', 'shift.close', 'order.upsert'])
export type SyncPushKindEnum = z.infer<typeof SyncPushKindEnum>

export const SyncPushEntryDto = z.object({
	/** The tablet's outbox id: increasing within a batch, echoed in the result. */
	seq: z.number().int().positive(),
	kind: SyncPushKindEnum,
	/** UUIDv7 of the entity on the tablet (the shift, the order); idempotency key. */
	clientId: z.uuid(),
	/** The acting cashier, checked at the device's Store for every entry. */
	cashierId: zp.id,
	/** The entity's snapshot revision on the tablet, from 1. */
	revision: z.number().int().positive(),
	/** Shape per `kind`; validated per entry, so a malformed one stops the batch there. */
	payload: z.record(z.string(), z.unknown()),
})
export type SyncPushEntryDto = z.infer<typeof SyncPushEntryDto>

export const SyncPushBodyDto = z.object({
	entries: z
		.array(SyncPushEntryDto)
		.min(1)
		.max(PUSH_BATCH_MAX)
		.refine(
			(entries) =>
				entries.every((entry, index) => index === 0 || entry.seq > (entries[index - 1]?.seq ?? 0)),
			{ error: 'seq must increase within a batch' },
		),
})
export type SyncPushBodyDto = z.infer<typeof SyncPushBodyDto>

export const SyncPushResultDto = z.object({
	seq: z.number().int().positive(),
	/** `duplicate`: an earlier push already stored this entry; nothing changed. */
	status: z.enum(['applied', 'duplicate']),
	serverId: zp.id,
	/**
	 * `order.upsert` only, when the stored revision has flags (`OrderFlagEnum`, ADR-0023 §6).
	 * Plain strings so a tablet built before a new flag still reads the response.
	 */
	flags: z.array(zp.str).optional(),
})
export type SyncPushResultDto = z.infer<typeof SyncPushResultDto>

export const SyncPushDto = z.object({
	/** One per committed entry, in order. */
	results: z.array(SyncPushResultDto),
	/** The entry that was refused; it and every later entry were not applied. */
	stoppedAt: z
		.object({ seq: z.number().int().positive(), code: zp.str, message: zp.str })
		.optional(),
})
export type SyncPushDto = z.infer<typeof SyncPushDto>

// ─── Push payloads ───

/** A whole, non-negative amount (0 dp), as a decimal string. */
const amount = z.string().regex(/^\d{1,18}$/u)
const deviceTime = z.iso.datetime({ offset: true }).transform((value) => new Date(value))

export const ShiftOpenPayload = z.object({
	openingCash: amount,
	openedAt: deviceTime,
})

export const ShiftClosePayload = z.object({
	closingCash: amount,
	closedAt: deviceTime,
	notes: z.string().trim().max(1000).optional(),
	/** Client ids of every order the tablet holds for the shift. */
	orderClientIds: z.array(z.uuid()).max(10_000),
})

/** A whole amount (0 dp) that may be negative (a line with a negative modifier). */
const signedAmount = z.string().regex(/^-?\d{1,18}$/u)
/** A whole amount above 0. */
const positiveAmount = amount.refine((value) => /[1-9]/u.test(value), { error: 'must be above 0' })
/** A quantity above 0 with up to 6 decimals (ADR-0003), as a decimal string. */
const quantity = z
	.string()
	.regex(/^\d{1,12}(\.\d{1,6})?$/u)
	.refine((value) => /[1-9]/u.test(value), { error: 'must be above 0' })

/** A percent of at most 100 with up to 2 decimals. */
const percent = z.string().regex(/^(100(\.0{1,2})?|\d{1,2}(\.\d{1,2})?)$/u)

/** A manual discount (`discount.apply`, ADR-0013 §7): a percent of its base or a whole amount. */
const DiscountPayload = z.discriminatedUnion('type', [
	z.object({ type: z.literal('percent'), value: percent }),
	z.object({ type: z.literal('fixed'), value: amount }),
])

/**
 * A void on the tablet (ADR-0023 §7): when, why and who authorized it, the cashier or a
 * manager who entered their PIN. The server checks `voidedBy` holds `order.void` at the Store.
 */
const VoidPayload = z.object({
	voidedAt: deviceTime,
	reason: z.string().trim().min(1).max(500),
	voidedBy: zp.id,
})

/**
 * A takeaway or dine-in order sold on the tablet (`order.upsert`, ADR-0023 §5, §9): open
 * (dine-in, still at its table), completed or voided. A later revision keeps the stored lines
 * in the same order (same item and quantity) and may void them; an open order may also append
 * new lines, move to another table, and complete or void. Stored lines keep their prices.
 */
export const OrderUpsertPayload = z
	.object({
		/** The tablet shift the order was sold in. */
		shiftClientId: z.uuid(),
		/** `<deviceCode>-<6 digits>`, the printed receipt number; stored as the order number. */
		receiptNo: z.string().regex(/^[A-Z0-9]{1,20}-\d{6}$/u),
		type: z.enum(['dine_in', 'takeaway']),
		/** A table of the device's Store; a move is a new table id. */
		tableId: zp.id.nullable().optional(),
		status: z.enum(['open', 'completed', 'voided']),
		orderedAt: deviceTime,
		/** Required when `status` is `completed`; absent while the order is open. */
		completedAt: deviceTime.nullable().optional(),
		notes: z.string().trim().max(1000).nullable().optional(),
		/** One voucher per order; an unknown code is stored without a discount and flagged. */
		voucherCode: z.string().trim().min(1).max(50).nullable().optional(),
		/** Manual order discount, off the subtotal left after the voucher. */
		discount: DiscountPayload.nullable().optional(),
		/** Required when `status` is `voided`. */
		void: VoidPayload.nullable().optional(),
		lines: z
			.array(
				z.object({
					menuItemId: zp.id,
					qty: quantity,
					modifierOptionIds: z.array(zp.id).max(50),
					notes: z.string().trim().max(500).nullable().optional(),
					discount: DiscountPayload.nullable().optional(),
					/** The tablet's prices for this line (audit only; the server prices it). */
					unitPrice: signedAmount,
					modifierTotal: signedAmount,
					discountAmount: amount.default('0'),
					lineTotal: signedAmount,
					/** A voided line leaves the totals; its stock comes back on a completed order. */
					void: VoidPayload.nullable().optional(),
				}),
			)
			.min(1)
			.max(500),
		/** Applied amounts; tendered cash and change stay on the tablet. None while open. */
		payments: z
			.array(
				z.object({
					paymentMethodId: zp.id,
					amount: positiveAmount,
					reference: z.string().trim().max(255).nullable().optional(),
					paidAt: deviceTime,
				}),
			)
			.max(50),
		/** The tablet's provisional totals (stored as `device_totals`). */
		totals: z.object({
			subtotal: signedAmount,
			discountAmount: amount,
			taxAmount: amount,
			total: amount,
		}),
	})
	.refine((order) => order.status !== 'voided' || Boolean(order.void), {
		error: 'a voided order needs void { voidedAt, reason, voidedBy }',
		path: ['void'],
	})
	.refine((order) => order.status !== 'completed' || Boolean(order.completedAt), {
		error: 'a completed order needs completedAt',
		path: ['completedAt'],
	})
	.refine(
		(order) =>
			order.status !== 'open' || (!order.completedAt && !order.void && order.payments.length === 0),
		{ error: 'an open order has no completedAt, void or payments', path: ['status'] },
	)
