import { z } from 'zod'

import { createLineItem } from '@/components/shared/line-item-editor.tsx'
import type { LineItem } from '@/components/shared/line-item-editor.tsx'

import { RecipeCreateDto, RecipeUpdateDto } from './dto/index.ts'
import type { RecipeDetailDto } from './dto/index.ts'

// ─── Values ───

/** `clientKey` is UI identity only; it never reaches a request body. */
export interface RecipeLineValues extends LineItem {
	materialId: number | null
	/** Decimal string, passed through unchanged. */
	quantity: string
	uomId: number | null
}

export interface RecipeFormValues {
	menuItemId: number | null
	name: string
	/** Decimal string, passed through unchanged. */
	yieldQty: string
	lines: RecipeLineValues[]
}

// ─── Schema ───

const decimal = (message: string) =>
	z
		.string()
		.trim()
		.regex(/^\d+(\.\d+)?$/u, message)

const requiredId = (message: string) =>
	z
		.number()
		.int()
		.positive()
		.nullable()
		.refine((v) => v !== null, { error: message })

const RecipeLineSchema = z.object({
	materialId: requiredId('Select a material'),
	quantity: decimal('Enter a positive number'),
	uomId: requiredId('Select a UOM'),
})

/** Form-shape schema: incomplete inputs get field-level guidance rather than DTO errors. */
export const RecipeFormSchema = z.object({
	menuItemId: requiredId('Select a menu item'),
	name: z.string().trim().min(2, 'Enter at least 2 characters').max(255),
	yieldQty: decimal('Yield quantity must be a positive number'),
	lines: z.array(RecipeLineSchema).min(1, 'Add at least one material'),
})

// ─── Mapping ───

export function createRecipeLine(): RecipeLineValues {
	return createLineItem({ materialId: null, quantity: '', uomId: null })
}

export function emptyRecipeFormValues(): RecipeFormValues {
	return { menuItemId: null, name: '', yieldQty: '1', lines: [createRecipeLine()] }
}

export function toRecipeFormValues(recipe: RecipeDetailDto): RecipeFormValues {
	return {
		menuItemId: recipe.menuItemId,
		name: recipe.name,
		yieldQty: recipe.yieldQty,
		lines: recipe.lines.map((line) =>
			createLineItem({
				materialId: line.materialId,
				quantity: line.quantity,
				uomId: line.uomId,
			}),
		),
	}
}

export function toRecipeInput(values: RecipeFormValues): RecipeCreateDto {
	return RecipeCreateDto.parse({
		menuItemId: values.menuItemId,
		name: values.name,
		yieldQty: values.yieldQty,
		lines: values.lines.map((line) => ({
			materialId: line.materialId,
			quantity: line.quantity,
			uomId: line.uomId,
		})),
	})
}

/** The menu item is immutable after creation, so it is deliberately absent from the update body. */
export function toRecipeUpdateInput(id: number, input: RecipeCreateDto): RecipeUpdateDto {
	return RecipeUpdateDto.parse({
		id,
		name: input.name,
		yieldQty: input.yieldQty,
		lines: input.lines,
	})
}
