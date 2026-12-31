import { z } from 'zod'

/** Declaration order is the response order: most urgent first. */
export const NotificationKindEnum = z.enum([
	'negative_stock',
	'out_of_stock',
	'low_stock',
	'flagged_order',
	'stale_shift',
	'transfer_incoming',
	'draft_receiving',
	'draft_opname',
])

export const NotificationsQueryDto = z.object({
	/** One location; omitted = every location the caller may act on, per kind. */
	locationId: z.coerce.number().int().positive().optional(),
})

const NotificationDto = z.object({
	kind: NotificationKindEnum,
	locationId: z.number().int(),
	locationName: z.string(),
	/** Records waiting at this location; always above zero. */
	count: z.number().int().positive(),
})

export const NotificationsDto = z.object({
	/** Ordered by kind, then location name. */
	items: z.array(NotificationDto),
})

export type NotificationKindEnum = z.infer<typeof NotificationKindEnum>
export type NotificationsQueryDto = z.infer<typeof NotificationsQueryDto>
export type NotificationDto = z.infer<typeof NotificationDto>
export type NotificationsDto = z.infer<typeof NotificationsDto>
