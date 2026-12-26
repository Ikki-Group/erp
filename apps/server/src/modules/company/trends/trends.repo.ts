import { orders } from '@/db/schema/pos.ts'

import { allOf, eq, inScope, sql } from '@/infra/database/index.ts'
import type { DbContext, LocationScope, SQL } from '@/infra/database/index.ts'

import type { TrendsDto } from './trends.contract.ts'

// ─── Types ───

export interface DateRange {
	from: string
	to: string
}

type TrendsSummary = Pick<TrendsDto, 'totals' | 'change'> & {
	previous: { orders: number; revenue: string }
}

export interface ITrendsRepo {
	/** Business date (`YYYY-MM-DD`) of "now" in the configured time zone. */
	businessDate(): Promise<string>
	/** Completed orders and revenue per business day, one row per day in `range`. */
	findDays(scope: LocationScope, range: DateRange): Promise<TrendsDto['days']>
	/** Totals of `current` and `previous` with the percent change between them. */
	summarize(scope: LocationScope, current: DateRange, previous: DateRange): Promise<TrendsSummary>
}

// ─── Implementation ───

/** Same business-day rule as the overview: dates are local to `timeZone` (IANA name). */
export function createTrendsRepo(db: DbContext, timeZone: string): ITrendsRepo {
	const localDay = sql`(${orders.completedAt} AT TIME ZONE ${timeZone})::date`
	// Range bounds on the raw column so the completed_at comparison can use an index.
	const completedIn = (scope: LocationScope, from: string, to: string) =>
		allOf(
			eq(orders.status, 'completed'),
			sql`${orders.completedAt} >= (${from}::date::timestamp AT TIME ZONE ${timeZone})`,
			sql`${orders.completedAt} < ((${to}::date + 1)::timestamp AT TIME ZONE ${timeZone})`,
			inScope(scope, orders.locationId),
		)
	const change = (current: SQL, previous: SQL) =>
		sql<string | null>`round((${current} - ${previous}) * 100.0 / nullif(${previous}, 0), 1)::text`

	return {
		async businessDate() {
			const [row] = await db
				.select({ date: sql<string>`to_char(now() AT TIME ZONE ${timeZone}, 'YYYY-MM-DD')` })
				.from(sql`(select 1) as t`)
			return row?.date ?? ''
		},

		findDays(scope, { from, to }) {
			return db
				.select({
					date: sql<string>`to_char(d.day, 'YYYY-MM-DD')`,
					orders: sql<number>`count(${orders.id})::int`,
					revenue: sql<string>`coalesce(sum(${orders.total}), 0)::numeric(18,0)::text`,
				})
				.from(sql`generate_series(${from}::date, ${to}::date, interval '1 day') as d(day)`)
				.leftJoin(orders, allOf(completedIn(scope, from, to), sql`${localDay} = d.day::date`))
				.groupBy(sql`d.day`)
				.orderBy(sql`d.day`)
		},

		async summarize(scope, current, previous) {
			const inCurrent = sql`${localDay} >= ${current.from}::date`
			const curOrders = sql`count(*) filter (where ${inCurrent})`
			const prevOrders = sql`count(*) filter (where not ${inCurrent})`
			const curRevenue = sql`coalesce(sum(${orders.total}) filter (where ${inCurrent}), 0)`
			const prevRevenue = sql`coalesce(sum(${orders.total}) filter (where not ${inCurrent}), 0)`
			// `previous` ends the day before `current` starts, so one scan covers both periods.
			const [row] = await db
				.select({
					orders: sql<number>`${curOrders}::int`,
					revenue: sql<string>`${curRevenue}::numeric(18,0)::text`,
					prevOrders: sql<number>`${prevOrders}::int`,
					prevRevenue: sql<string>`${prevRevenue}::numeric(18,0)::text`,
					ordersChange: change(curOrders, prevOrders),
					revenueChange: change(curRevenue, prevRevenue),
				})
				.from(orders)
				.where(completedIn(scope, previous.from, current.to))
			// An aggregate without GROUP BY always returns one row.
			return {
				totals: { orders: row?.orders ?? 0, revenue: row?.revenue ?? '0' },
				previous: { orders: row?.prevOrders ?? 0, revenue: row?.prevRevenue ?? '0' },
				change: { orders: row?.ordersChange ?? null, revenue: row?.revenueChange ?? null },
			}
		},
	}
}
