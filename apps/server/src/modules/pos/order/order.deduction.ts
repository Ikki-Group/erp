import type { DbContext } from '@/infra/database/index.ts'
import { getLogger } from '@/infra/logger/index.ts'
import { record } from '@/infra/otel/otel.ts'
import { Qty } from '@/shared/domain/qty.ts'

import type { InventoryApi } from '@/modules/inventory/index.ts'
import type { MaterialApi } from '@/modules/material/index.ts'
import type { RecipeApi } from '@/modules/recipe/index.ts'
import type { UomApi } from '@/modules/uom/index.ts'
import { resolveConversion } from '@/modules/uom/index.ts'
import type { UomConversionDto } from '@/modules/uom/index.ts'

import type { OrderLineDto } from './order.contract.ts'

const logger = getLogger(['pos', 'deduction'])

// ─── Dependencies ───

export interface DeductionDeps {
	recipeService: RecipeApi['service']
	inventoryApi: InventoryApi['stock']
	uomService: UomApi['service']
	materialService: MaterialApi['service']
}

// ─── Collaborator ───

/** The one entry point OrderService uses for stock effects of completing and voiding an order. */
export class StockDeductor {
	constructor(private readonly deps: DeductionDeps) {}

	deduct(
		orderId: number,
		locationId: number,
		orderLines: OrderLineDto[],
		actorId: number,
		db?: DbContext,
	): Promise<void> {
		return deductStockForOrder(orderId, locationId, orderLines, actorId, this.deps, db)
	}

	reverse(
		orderId: number,
		locationId: number,
		orderLines: OrderLineDto[],
		actorId: number,
		db?: DbContext,
	): Promise<void> {
		return reverseStockForOrder(orderId, locationId, orderLines, actorId, this.deps, db)
	}

	/** Drop cached stock balances after a committed completion or void. */
	invalidateCache(): Promise<void> {
		return this.deps.inventoryApi.invalidateCache()
	}
}

// ─── Deduction Engine ───

/**
 * Deducts inventory stock for each order line based on active recipes.
 *
 * Missing recipes and missing materials are non-blocking domain conditions.
 * Database and conversion failures propagate so the caller's UoW can roll back.
 *
 * All deductions are planned first and then recorded in ascending materialId
 * order (the location is fixed), matching the canonical balance lock order so
 * concurrent orders touching the same materials cannot deadlock.
 */
async function deductStockForOrder(
	orderId: number,
	locationId: number,
	orderLines: OrderLineDto[],
	actorId: number,
	deps: DeductionDeps,
	db?: DbContext,
): Promise<void> {
	return record('order.deductStock', async () => {
		const planned = await planDeductions(orderId, orderLines, deps, db)
		for (const deduction of planned) {
			await deps.inventoryApi.recordMovement(
				{
					materialId: deduction.materialId,
					locationId,
					type: 'sales',
					direction: 'out',
					qty: deduction.qty.toNumeric(),
					referenceType: 'order',
					referenceId: orderId,
					actorId,
				},
				db,
			)
		}
	})
}

/**
 * Adds back the stock deducted when a completed order is voided. Mirrors
 * `deductStockForOrder` so the same recipe quantities are reversed; the
 * movement is typed `return_in` so reports can tell it apart from a purchase.
 */
async function reverseStockForOrder(
	orderId: number,
	locationId: number,
	orderLines: OrderLineDto[],
	actorId: number,
	deps: DeductionDeps,
	db?: DbContext,
): Promise<void> {
	return record('order.reverseStock', async () => {
		const planned = await planDeductions(orderId, orderLines, deps, db)
		for (const reversal of planned) {
			await deps.inventoryApi.recordMovement(
				{
					materialId: reversal.materialId,
					locationId,
					type: 'return_in',
					direction: 'in',
					qty: reversal.qty.toNumeric(),
					referenceType: 'order',
					referenceId: orderId,
					notes: `Void reversal for order #${orderId}`,
					actorId,
				},
				db,
			)
		}
	})
}

async function planDeductions(
	orderId: number,
	orderLines: OrderLineDto[],
	deps: DeductionDeps,
	db?: DbContext,
): Promise<PlannedDeduction[]> {
	const { recipeService, materialService, uomService } = deps
	// Every lookup here reads on the caller's transaction connection (`db`), never the cache's
	// pool reads: a cold cache would take a second pool connection while the transaction holds
	// one, and concurrent completions (web or pushed) then starve the pool and time out.
	const conversions = await uomService.getAllConversions(db)
	const planned: PlannedDeduction[] = []

	for (const line of orderLines) {
		await planOrderLine(orderId, line, { recipeService, materialService, conversions, db }, planned)
	}

	// Array.prototype.sort is stable: same-material deductions keep line order.
	planned.sort((a, b) => a.materialId - b.materialId)
	return planned
}

// ─── Planning ───

interface PlannedDeduction {
	materialId: number
	/** Quantity in the material's base UoM. */
	qty: Qty
}

interface PlanCtx {
	recipeService: RecipeApi['service']
	materialService: MaterialApi['service']
	conversions: UomConversionDto[]
	db: DbContext | undefined
}

async function planOrderLine(
	orderId: number,
	line: OrderLineDto,
	ctx: PlanCtx,
	planned: PlannedDeduction[],
): Promise<void> {
	const { recipeService, materialService, conversions, db } = ctx

	const recipe = await recipeService.getActiveByMenuItemId(line.menuItemId, db)
	if (!recipe) {
		logger.warn('No active recipe for menu item, skipping deduction', {
			menuItemId: line.menuItemId,
			orderId,
		})
		return
	}

	const recipeLines = await recipeService.getLinesByRecipeId(recipe.id, db)
	const orderQty = Qty.of(line.quantity)
	const yieldQty = Qty.of(recipe.yieldQty)

	for (const recipeLine of recipeLines) {
		// On the transaction connection, like the conversions (see planDeductions).
		const material = await materialService.getById(recipeLine.materialId, db)
		if (!material) {
			logger.warn('Material not found, skipping deduction', {
				materialId: recipeLine.materialId,
				orderId,
			})
			continue
		}

		const deductQty = Qty.of(recipeLine.quantity).mul(orderQty).div(yieldQty)
		planned.push({
			materialId: recipeLine.materialId,
			qty: convertToBaseUom(deductQty, recipeLine.uomId, material.baseUomId, conversions, {
				materialId: recipeLine.materialId,
				orderId,
			}),
		})
	}
}

// ─── Helpers ───

function convertToBaseUom(
	qty: Qty,
	fromUomId: number,
	toUomId: number,
	conversions: UomConversionDto[],
	context: { materialId: number; orderId: number },
): Qty {
	if (fromUomId === toUomId) return qty

	const conversion = resolveConversion(fromUomId, toUomId, qty, conversions)
	if (conversion) return conversion.result

	logger.warn('No UoM conversion path, using raw qty', {
		fromUomId,
		toUomId,
		materialId: context.materialId,
		orderId: context.orderId,
	})
	return qty
}
