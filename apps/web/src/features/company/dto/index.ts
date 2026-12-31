import { z } from 'zod'

import { zc, zp } from '@/lib/validation/index.ts'

// ─── Response ───

export const CompanySettingsDto = z.object({
	id: zp.id,
	name: zp.str,
	address: zp.str.nullable(),
	phone: zp.str.nullable(),
	email: zp.str.nullable(),
	taxId: zp.str.nullable(),
	taxRate: zp.str,
	currencyCode: zp.str,
	currencySymbol: zp.str,
	logoUrl: zp.str.nullable(),
	receiptFooter: zp.str.nullable(),
	/** POS tablet offline limits in whole hours. */
	offlineWarnHours: z.number().int(),
	offlineBlockHours: z.number().int(),
	...zc.AuditBasic.shape,
})
export type CompanySettingsDto = z.infer<typeof CompanySettingsDto>

// ─── Update ───

export const CompanySettingsUpdateDto = z.object({
	id: zp.id,
	name: zc.strTrim.min(2).max(255),
	address: zc.strTrimNullable.optional(),
	phone: zc.strTrimNullable.optional(),
	email: zc.strTrimNullable.optional(),
	taxId: zc.strTrimNullable.optional(),
	taxRate: z
		.string()
		.regex(/^\d+(\.\d{1,2})?$/u)
		.optional()
		.default('0'),
	currencyCode: zc.strTrim.max(10).optional().default('IDR'),
	currencySymbol: zc.strTrim.max(10).optional().default('Rp'),
	logoUrl: zc.strTrimNullable.optional(),
	receiptFooter: zc.strTrimNullable.optional(),
	offlineWarnHours: z.number().int().min(1).max(168),
	offlineBlockHours: z.number().int().min(1).max(168),
})
export type CompanySettingsUpdateDto = z.infer<typeof CompanySettingsUpdateDto>

// ─── Overview ───

const count = z.number().int()

export const CompanyOverviewSiteDto = z.object({
	id: zp.id,
	code: zp.str,
	name: zp.str,
	type: z.enum(['store', 'warehouse']),
	isActive: z.boolean(),
	staff: count,
	transfersInTransit: count,
	draftReceivings: count,
	openOpnames: count,
	/** Balances per Stock page status at this site. */
	stock: z.object({ negative: count, out: count, low: count }),
	openShifts: count,
	salesToday: z.object({ orders: count, revenue: zp.str }),
})
export type CompanyOverviewSiteDto = z.infer<typeof CompanyOverviewSiteDto>

export const CompanyOverviewDto = z.object({
	locations: z.object({ total: count, stores: count, warehouses: count, inactive: count }),
	// null when the caller lacks a global iam.read grant.
	people: z
		.object({
			activeUsers: count,
			inactiveUsers: count,
			usersWithoutAccess: count,
			roles: count,
		})
		.nullable(),
	businessDate: zp.str,
	sites: z.array(CompanyOverviewSiteDto),
})
export type CompanyOverviewDto = z.infer<typeof CompanyOverviewDto>

// ─── Trends ───

export const CompanyTrendsQueryDto = z.object({
	locationId: zp.id.optional(),
})
export type CompanyTrendsQueryDto = z.infer<typeof CompanyTrendsQueryDto>

/** Revenue fields are 0 dp decimal strings; `change` is a 1 dp percent or null. */
export const CompanyTrendsDto = z.object({
	from: zp.str,
	to: zp.str,
	days: z.array(z.object({ date: zp.str, orders: count, revenue: zp.str })),
	totals: z.object({ orders: count, revenue: zp.str }),
	previous: z.object({ from: zp.str, to: zp.str, orders: count, revenue: zp.str }),
	change: z.object({ orders: zp.str.nullable(), revenue: zp.str.nullable() }),
})
export type CompanyTrendsDto = z.infer<typeof CompanyTrendsDto>

// ─── Notifications ───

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
export type NotificationKindEnum = z.infer<typeof NotificationKindEnum>

export const CompanyNotificationsQueryDto = z.object({
	locationId: zp.id.optional(),
})
export type CompanyNotificationsQueryDto = z.infer<typeof CompanyNotificationsQueryDto>

export const CompanyNotificationsDto = z.object({
	items: z.array(
		z.object({
			kind: NotificationKindEnum,
			locationId: zp.id,
			locationName: zp.str,
			count,
		}),
	),
})
export type CompanyNotificationsDto = z.infer<typeof CompanyNotificationsDto>
