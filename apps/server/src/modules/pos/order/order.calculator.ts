import { Money } from '@/shared/domain/money.ts'
import { Qty } from '@/shared/domain/qty.ts'

// ─── Types ───

/** A manual discount: a percent of its base or a fixed amount (ADR-0013 §7, ADR-0022 §2). */
export interface DiscountInput {
	type: 'percent' | 'fixed'
	value: string
}

export interface LinePriceInput {
	basePrice: string
	modifierPrices: string[]
	qty: string
	/** Off the whole line (unit price × quantity). */
	discount?: DiscountInput | undefined
}

export interface LinePriceResult {
	unitPrice: string
	modifierTotal: string
	discountAmount: string
	lineTotal: string
}

export interface OrderTotalsInput {
	lineTotals: string[]
	/** The voucher discount, as an amount. */
	discountAmount: string
	taxRate: string
	/** Off the subtotal left after the voucher discount. The web sends none. */
	manualDiscount?: DiscountInput | undefined
}

export interface OrderTotalsResult {
	subtotal: string
	/** Voucher plus manual discount. */
	discountAmount: string
	taxAmount: string
	total: string
}

/** What `voucherDiscount` needs of a voucher (`VoucherDto`). */
export interface VoucherDiscountInput {
	type: 'percentage' | 'fixed'
	value: string
	maxDiscount: string | null
}

// ─── Helpers ───

function clamp(value: Money, max: Money): Money {
	if (value.lt(Money.zero())) return Money.zero()
	return value.gt(max) ? max : value
}

/**
 * A discount off `base`, clamped to [0, base] at full precision and rounded once to an amount:
 * the discount is a stored amount, and totals subtract that amount. A base below zero takes none.
 */
function discountOff(base: Money, discount: DiscountInput | undefined): Money {
	if (!discount) return Money.zero()
	const positive = base.lt(Money.zero()) ? Money.zero() : base
	const raw =
		discount.type === 'percent' ? positive.percent(discount.value) : Money.of(discount.value)
	return Money.of(clamp(raw, positive).toAmount())
}

// ─── Calculations ───

export function calculateLineTotal(input: LinePriceInput): LinePriceResult {
	const modifierSum = input.modifierPrices.reduce(
		(sum, price) => sum.add(Money.of(price)),
		Money.zero(),
	)
	const unitPrice = Money.of(input.basePrice).add(modifierSum)
	const qty = Qty.of(input.qty)
	const gross = unitPrice.mul(qty)
	const discount = discountOff(gross, input.discount)

	return {
		unitPrice: unitPrice.toAmount(),
		modifierTotal: modifierSum.mul(qty).toAmount(),
		discountAmount: discount.toAmount(),
		lineTotal: Money.of(gross.toAmount()).sub(discount).toAmount(),
	}
}

export function calculateOrderTotals(input: OrderTotalsInput): OrderTotalsResult {
	const subtotal = input.lineTotals.reduce(
		(sum, lineTotal) => sum.add(Money.of(lineTotal)),
		Money.zero(),
	)
	const voucherAmount = Money.of(input.discountAmount)
	const manualAmount = discountOff(subtotal.sub(voucherAmount), input.manualDiscount)
	const discountAmount = voucherAmount.add(manualAmount)
	const taxableAmount = subtotal.sub(discountAmount)
	const clampedTaxableAmount = taxableAmount.lt(Money.zero()) ? Money.zero() : taxableAmount
	const taxAmount = clampedTaxableAmount.percent(input.taxRate)
	const total = clampedTaxableAmount.add(taxAmount)

	return {
		subtotal: subtotal.toAmount(),
		discountAmount: discountAmount.toAmount(),
		taxAmount: taxAmount.toAmount(),
		total: total.toAmount(),
	}
}

/**
 * A voucher's discount on `subtotal`: a percent of it or a fixed amount, capped at the
 * voucher's maximum and at the subtotal, as an amount. Validity (active, dates, minimum,
 * usage) is not checked here.
 */
export function voucherDiscount(voucher: VoucherDiscountInput, subtotal: string): string {
	const base = Money.of(subtotal)
	let discount =
		voucher.type === 'percentage' ? base.percent(voucher.value) : Money.of(voucher.value)
	if (voucher.maxDiscount !== null && discount.gt(Money.of(voucher.maxDiscount))) {
		discount = Money.of(voucher.maxDiscount)
	}
	return clamp(discount, base.lt(Money.zero()) ? Money.zero() : base).toAmount()
}

/** Whether two sets of order totals differ in any amount (tablet vs server, ADR-0022 §3). */
export function totalsDiffer(a: OrderTotalsResult, b: OrderTotalsResult): boolean {
	return (['subtotal', 'discountAmount', 'taxAmount', 'total'] as const).some(
		(key) => !Money.of(a[key]).sub(Money.of(b[key])).isZero(),
	)
}
