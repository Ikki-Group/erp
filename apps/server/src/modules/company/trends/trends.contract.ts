import { z } from 'zod'

import { zp } from '@/shared/schema/index.ts'

/** Longest range one request may span, in days. */
export const TRENDS_MAX_DAYS = 92

export const TrendsQueryDto = z.object({
	/** First business day (`YYYY-MM-DD`); defaults to six days before `to`. */
	from: z.iso.date().optional(),
	/** Last business day (`YYYY-MM-DD`); defaults to today's business day. */
	to: z.iso.date().optional(),
	/** One location; omitted = every location where the caller holds `order.read`. */
	locationId: z.coerce.number().int().positive().optional(),
})

const TrendsDayDto = z.object({
	date: z.string(),
	/** Completed orders on this business day. */
	orders: z.number().int(),
	/** Sum of completed order totals, 0 dp decimal string. */
	revenue: zp.decimal,
})

export const TrendsDto = z.object({
	from: z.string(),
	to: z.string(),
	/** One row per business day from `from` to `to`, oldest first; days without sales are zero. */
	days: z.array(TrendsDayDto),
	totals: z.object({ orders: z.number().int(), revenue: zp.decimal }),
	/** The equal-length period that ends the day before `from`. */
	previous: z.object({
		from: z.string(),
		to: z.string(),
		orders: z.number().int(),
		revenue: zp.decimal,
	}),
	/** Percent change versus `previous`, 1 dp (e.g. `"12.5"`, `"-3.0"`); null when previous is zero. */
	change: z.object({ orders: z.string().nullable(), revenue: z.string().nullable() }),
})

export type TrendsQueryDto = z.infer<typeof TrendsQueryDto>
export type TrendsDto = z.infer<typeof TrendsDto>
