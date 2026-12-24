import type { OrderLineDto } from '@/modules/pos/order/order.contract.ts'
import { StockDeductor } from '@/modules/pos/order/order.deduction.ts'

import { describe, expect, test } from 'bun:test'

interface Movement {
	materialId: number
	type: string
	direction: string
	qty: string
}

function setup() {
	const movements: Movement[] = []
	let invalidated = 0
	const deps = {
		recipeService: {
			getActiveByMenuItemId: (menuItemId: number) =>
				Promise.resolve(menuItemId === 1 ? { id: 10, yieldQty: '1' } : undefined),
			getLinesByRecipeId: () =>
				Promise.resolve([
					{ materialId: 9, quantity: '2', uomId: 5 },
					{ materialId: 3, quantity: '1', uomId: 5 },
				]),
		},
		materialService: { getById: (id: number) => Promise.resolve({ id, baseUomId: 5 }) },
		uomService: { getAllConversions: () => Promise.resolve([]) },
		inventoryApi: {
			recordMovement: (m: Movement) => {
				movements.push(m)
				return Promise.resolve()
			},
			invalidateCache: () => {
				invalidated += 1
				return Promise.resolve()
			},
		},
	}
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- partial stubs of the collaborator APIs
	const deductor = new StockDeductor(deps as never)
	return { deductor, movements, invalidated: () => invalidated }
}

// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- only the fields the deductor reads
const lines = [
	{ menuItemId: 1, quantity: '3' },
	{ menuItemId: 2, quantity: '1' },
] as OrderLineDto[]

describe('StockDeductor', () => {
	test('deduct records sales-out movements in ascending material order and skips lines without a recipe', async () => {
		const { deductor, movements } = setup()
		await deductor.deduct(100, 1, lines, 7)
		expect(movements.map((m) => [m.materialId, m.type, m.direction])).toEqual([
			[3, 'sales', 'out'],
			[9, 'sales', 'out'],
		])
		expect(movements.map((m) => Number(m.qty))).toEqual([3, 6])
	})

	test('reverse records return_in movements and invalidateCache delegates to inventory', async () => {
		const { deductor, movements, invalidated } = setup()
		await deductor.reverse(100, 1, lines, 7)
		expect(movements.every((m) => m.type === 'return_in' && m.direction === 'in')).toBe(true)
		await deductor.invalidateCache()
		expect(invalidated()).toBe(1)
	})
})
