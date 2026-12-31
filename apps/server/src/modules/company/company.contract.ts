import { z } from 'zod'

import { zc, zp } from '@/shared/schema/index.ts'

// ─── Mutation Base (internal, not exported) ───

/** POS tablet offline limit in whole hours (ADR-0023 §10). */
const offlineHours = z.number().int().min(1).max(168)

const CompanySettingsMutationDto = z.object({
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
	offlineWarnHours: offlineHours.optional().default(4),
	offlineBlockHours: offlineHours.optional().default(24),
})

/** The tablet warns before it blocks. */
function warnBelowBlock<
	T extends z.ZodType<{ offlineWarnHours: number; offlineBlockHours: number }>,
>(schema: T) {
	return schema.refine((data) => data.offlineWarnHours < data.offlineBlockHours, {
		path: ['offlineBlockHours'],
		error: 'Block after more hours than the warning',
	})
}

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
	offlineWarnHours: z.number().int(),
	offlineBlockHours: z.number().int(),
	...zc.AuditBasic.shape,
})
export type CompanySettingsDto = z.infer<typeof CompanySettingsDto>

// ─── Create / Update ───

export const CompanySettingsCreateDto = warnBelowBlock(CompanySettingsMutationDto)
export type CompanySettingsCreateDto = z.infer<typeof CompanySettingsCreateDto>

export const CompanySettingsUpdateDto = warnBelowBlock(
	z.object({
		id: zp.id,
		...CompanySettingsMutationDto.shape,
	}),
)
export type CompanySettingsUpdateDto = z.infer<typeof CompanySettingsUpdateDto>
