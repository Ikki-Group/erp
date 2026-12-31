import { locations } from '@/db/schema/core.ts'
import { receivings, stockBalances, stockOpnames, transferRequests } from '@/db/schema/inventory.ts'
import { materials } from '@/db/schema/material.ts'
import { cashierShifts, orders } from '@/db/schema/pos.ts'

import { allOf, eq, inScope, sql } from '@/infra/database/index.ts'
import type { DbContext, LocationScope, PgColumn, PgTable, SQL } from '@/infra/database/index.ts'

// ─── Types ───

export interface LocationCount {
	locationId: number
	locationName: string
	count: number
}

interface StockCounts {
	locationId: number
	locationName: string
	negative: number
	out: number
	low: number
}

export interface INotificationsRepo {
	/** Balances per stock status at active locations in scope. */
	countStock(scope: LocationScope): Promise<StockCounts[]>
	/** Transfers in transit towards each location. */
	countIncomingTransfers(scope: LocationScope): Promise<LocationCount[]>
	countDraftReceivings(scope: LocationScope): Promise<LocationCount[]>
	countDraftOpnames(scope: LocationScope): Promise<LocationCount[]>
	/** Shifts still open that were opened before today's business day started. */
	countStaleShifts(scope: LocationScope): Promise<LocationCount[]>
	/** Flagged orders not reviewed yet (ADR-0023 §6). */
	countFlaggedOrders(scope: LocationScope): Promise<LocationCount[]>
}

// ─── Implementation ───

const count = sql<number>`count(*)::int`
const countWhere = (condition: SQL) => sql<number>`(count(*) filter (where ${condition}))::int`

/** `timeZone` is an IANA name; the business day starts at local midnight (as in the overview). */
export function createNotificationsRepo(db: DbContext, timeZone: string): INotificationsRepo {
	const startOfToday = sql`(date_trunc('day', now() AT TIME ZONE ${timeZone}) AT TIME ZONE ${timeZone})`

	const countByLocation = (
		scope: LocationScope,
		table: PgTable,
		locationColumn: PgColumn,
		where: SQL | undefined,
	) =>
		db
			.select({ locationId: locations.id, locationName: locations.name, count })
			.from(table)
			.innerJoin(locations, eq(locations.id, locationColumn))
			.where(allOf(eq(locations.isActive, true), inScope(scope, locationColumn), where))
			.groupBy(locations.id, locations.name)

	return {
		countStock(scope) {
			const qty = stockBalances.quantity
			// Same rule as stockStatusOf (inventory/stock/stock.internal.ts); keep in sync.
			return db
				.select({
					locationId: locations.id,
					locationName: locations.name,
					negative: countWhere(sql`${qty} < 0`),
					out: countWhere(sql`${qty} = 0`),
					low: countWhere(
						sql`${qty} > 0 and ${materials.minStock} is not null and ${qty} < ${materials.minStock}`,
					),
				})
				.from(stockBalances)
				.innerJoin(materials, eq(materials.id, stockBalances.materialId))
				.innerJoin(locations, eq(locations.id, stockBalances.locationId))
				.where(allOf(eq(locations.isActive, true), inScope(scope, stockBalances.locationId)))
				.groupBy(locations.id, locations.name)
		},
		countIncomingTransfers(scope) {
			return countByLocation(
				scope,
				transferRequests,
				transferRequests.toLocationId,
				eq(transferRequests.status, 'in_transit'),
			)
		},
		countDraftReceivings(scope) {
			return countByLocation(
				scope,
				receivings,
				receivings.locationId,
				eq(receivings.status, 'draft'),
			)
		},
		countDraftOpnames(scope) {
			return countByLocation(
				scope,
				stockOpnames,
				stockOpnames.locationId,
				eq(stockOpnames.status, 'draft'),
			)
		},
		countStaleShifts(scope) {
			return countByLocation(
				scope,
				cashierShifts,
				cashierShifts.locationId,
				allOf(eq(cashierShifts.status, 'open'), sql`${cashierShifts.openedAt} < ${startOfToday}`),
			)
		},
		countFlaggedOrders(scope) {
			// Same predicate as the orders list `flagged=true` (pos/order/order.repo.ts) and the
			// partial index `orders_flags_unreviewed_idx`; keep in sync.
			return countByLocation(
				scope,
				orders,
				orders.locationId,
				sql`cardinality(${orders.flags}) > 0 AND ${orders.flagsReviewedAt} IS NULL`,
			)
		},
	}
}
