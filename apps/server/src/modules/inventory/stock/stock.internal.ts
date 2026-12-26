import { Qty } from '@/shared/domain/qty.ts'
import { BadRequestError, InternalServerError, NotFoundError } from '@/shared/errors/http-error.ts'

import type { StockStatusEnum } from './stock.contract.ts'

/** Stock status rule; the SQL twin is `statusCase` in stock.repo.ts. */
export function stockStatusOf(quantity: string, minStock: string | null): StockStatusEnum {
	const qty = Qty.of(quantity)
	if (qty.lt(Qty.zero())) return 'negative'
	if (qty.isZero()) return 'out'
	if (minStock !== null && qty.lt(Qty.of(minStock))) return 'low'
	return 'ok'
}

// ─── Error Factories ───

export const StockError = {
	insufficientStock: (
		materialId: number,
		locationId: number,
		available: string,
		requested: string,
	) =>
		new BadRequestError('Insufficient stock for this operation', {
			code: 'STOCK_INSUFFICIENT',
			context: { materialId, locationId, available, requested },
		}),
	materialNotAssigned: (materialId: number, locationId: number) =>
		new BadRequestError('Material is not assigned to this location', {
			code: 'STOCK_MATERIAL_NOT_ASSIGNED',
			context: { materialId, locationId },
		}),
	balanceNotFound: (materialId: number, locationId: number) =>
		new NotFoundError('Stock balance not found', {
			code: 'STOCK_BALANCE_NOT_FOUND',
			context: { materialId, locationId },
		}),
	movementFailed: () =>
		new InternalServerError('Stock movement recording failed', {
			code: 'STOCK_MOVEMENT_FAILED',
		}),
}
