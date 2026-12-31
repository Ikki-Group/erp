import { Money } from '@/shared/domain/money.ts'

import { totalsDiffer } from './order.calculator.ts'
import type { OrderTotalsResult } from './order.calculator.ts'
import { OrderFlagEnum } from './order.contract.ts'

// ─── Types ───

/** What one pushed revision is checked against (ADR-0023 §6). */
export interface DeviceOrderFacts {
	/** A line's item was sold out or inactive when the revision was pushed. */
	itemUnavailable: boolean
	/** The voucher code was unknown, or the voucher inactive, expired, below its minimum or over its limit. */
	voucherInvalid: boolean
	serverTotals: OrderTotalsResult
	deviceTotals: OrderTotalsResult
	/** Sum of the applied payments. */
	paid: Money
	completed: boolean
	/** The named table held another open order, so the order was stored without it. */
	tableClash: boolean
}

/** An order's flags with their review state, as stored. */
export interface FlagReview {
	flags: OrderFlagEnum[]
	flagsReviewedAt: Date | null
	flagsReviewedBy: number | null
}

// ─── Rules ───

/** The flags of one pushed revision, in `OrderFlagEnum` order. Recomputed for every revision. */
export function deviceOrderFlags(facts: DeviceOrderFacts): OrderFlagEnum[] {
	const raised = new Set<OrderFlagEnum>()
	if (facts.itemUnavailable) raised.add('item_unavailable')
	if (facts.voucherInvalid) raised.add('voucher_invalid')
	if (totalsDiffer(facts.serverTotals, facts.deviceTotals)) raised.add('totals_mismatch')
	if (facts.completed && facts.paid.lt(Money.of(facts.serverTotals.total))) {
		raised.add('payment_short')
	}
	if (facts.tableClash) raised.add('table_clash')
	return OrderFlagEnum.options.filter((flag) => raised.has(flag))
}

/**
 * A later revision replaces the stored flags with its own. The review stands while the new
 * flags are ones the reviewer already saw; any flag the stored set did not have reopens it.
 */
export function reviewAfterRevision(stored: FlagReview, next: OrderFlagEnum[]): FlagReview {
	const seen = new Set(stored.flags)
	if (next.some((flag) => !seen.has(flag))) {
		return { flags: next, flagsReviewedAt: null, flagsReviewedBy: null }
	}
	return { ...stored, flags: next }
}
