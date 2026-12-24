import { BoxesIcon, PackageIcon, RulerIcon } from 'lucide-react'
import { z } from 'zod'

import { useEntityEditor } from '@/lib/form/use-entity-editor'

import { FormSection } from '@/components/shared/form-section'

import { UomLookupField } from '@/features/uom/components/uom-lookup-field'

import { materialResource } from '../api.ts'
import { MATERIAL_TYPE_OPTIONS, MaterialCreateDto, MaterialTypeEnum } from '../dto/index.ts'
import type { MaterialDto } from '../dto/index.ts'
import { CategoryLookupField } from './category-lookup-field'

export interface MaterialFormValues {
	code: string
	name: string
	type: 'raw' | 'semi_finished'
	categoryId: number | null
	baseUomId: number | null
	defaultPurchaseUomId: number | null
	defaultStockUomId: number | null
	defaultRecipeUomId: number | null
	minStock: string
	isActive: boolean
}

/** Form state remains separate from the wire DTO so incomplete inputs have helpful errors. */
const MaterialFormSchema = z.object({
	code: z.string().trim().min(1, 'Enter a code').max(50),
	name: z.string().trim().min(2, 'Enter at least 2 characters').max(255),
	type: MaterialTypeEnum,
	categoryId: z.number().int().positive().nullable(),
	baseUomId: z
		.number()
		.int()
		.positive()
		.nullable()
		.refine((v) => v !== null, { error: 'Select a base unit' }),
	defaultPurchaseUomId: z.number().int().positive().nullable(),
	defaultStockUomId: z.number().int().positive().nullable(),
	defaultRecipeUomId: z.number().int().positive().nullable(),
	minStock: z
		.string()
		.trim()
		.regex(/^\d+(\.\d+)?$/u, 'Enter a positive decimal number')
		.or(z.literal(''))
		.default(''),
	isActive: z.boolean(),
})

export const EMPTY_MATERIAL_FORM_VALUES: MaterialFormValues = {
	code: '',
	name: '',
	type: 'raw',
	categoryId: null,
	baseUomId: null,
	defaultPurchaseUomId: null,
	defaultStockUomId: null,
	defaultRecipeUomId: null,
	minStock: '',
	isActive: true,
}

export function toMaterialFormValues(material: MaterialDto): MaterialFormValues {
	return {
		code: material.code,
		name: material.name,
		type: material.type,
		categoryId: material.categoryId,
		baseUomId: material.baseUomId,
		defaultPurchaseUomId: material.defaultPurchaseUomId,
		defaultStockUomId: material.defaultStockUomId,
		defaultRecipeUomId: material.defaultRecipeUomId,
		minStock: material.minStock ?? '',
		isActive: material.isActive,
	}
}

export function toMaterialInput(values: MaterialFormValues): MaterialCreateDto {
	return MaterialCreateDto.parse({ ...values, minStock: values.minStock.trim() || null })
}

export function useMaterialForm({
	material,
	onSaved,
}: {
	material?: MaterialDto
	onSaved: () => void | Promise<void>
}) {
	return useEntityEditor({
		defaultValues: material ? toMaterialFormValues(material) : EMPTY_MATERIAL_FORM_VALUES,
		schema: MaterialFormSchema,
		mutation: {
			mutationFn: (input: MaterialCreateDto) =>
				material
					? materialResource.update.fetch({ ...input, id: material.id })
					: materialResource.create.fetch(input),
		},
		toPayload: toMaterialInput,
		successMessage: material ? 'Material updated.' : 'Material created.',
		onSaved,
	})
}

export type MaterialForm = ReturnType<typeof useMaterialForm>

interface MaterialFormFieldsProps {
	form: MaterialForm
}

/** The material form's field layout. Shared by the full-page and dialog entry points. */
export function MaterialFormFields({ form }: MaterialFormFieldsProps) {
	return (
		<>
			<FormSection
				title="Details"
				description="The code and name used in stock, recipes, and purchasing."
				icon={<PackageIcon />}
			>
				<div className="grid gap-5 sm:grid-cols-2">
					<form.AppField name="code">
						{(field) => <field.TextField label="Code" placeholder="e.g. MAT-001" />}
					</form.AppField>
					<form.AppField name="type">
						{(field) => <field.SelectField label="Type" options={[...MATERIAL_TYPE_OPTIONS]} />}
					</form.AppField>
				</div>
				<form.AppField name="name">
					{(field) => <field.TextField label="Name" placeholder="e.g. Wheat flour" />}
				</form.AppField>
				<form.AppField name="categoryId">
					{() => (
						<CategoryLookupField
							label="Category (optional)"
							placeholder="Select category..."
							description="Leave empty for no category."
						/>
					)}
				</form.AppField>
			</FormSection>

			<FormSection
				title="Unit of measure"
				description="Purchasing, stock, and recipe units use the base unit when left empty."
				icon={<RulerIcon />}
			>
				<form.AppField name="baseUomId">
					{() => <UomLookupField label="Base unit" placeholder="Select unit..." />}
				</form.AppField>
				<div className="grid gap-5 sm:grid-cols-3">
					<form.AppField name="defaultPurchaseUomId">
						{() => <UomLookupField label="Purchasing (optional)" placeholder="Same as base" />}
					</form.AppField>
					<form.AppField name="defaultStockUomId">
						{() => <UomLookupField label="Stock (optional)" placeholder="Same as base" />}
					</form.AppField>
					<form.AppField name="defaultRecipeUomId">
						{() => <UomLookupField label="Recipe (optional)" placeholder="Same as base" />}
					</form.AppField>
				</div>
			</FormSection>

			<FormSection title="Stock and status" icon={<BoxesIcon />}>
				<form.AppField name="minStock">
					{(field) => (
						<field.TextField
							label="Minimum stock (optional)"
							description="Materials below this quantity appear in the low-stock list."
							placeholder="e.g. 10.5"
							inputMode="decimal"
							className="text-right font-mono tabular-nums sm:max-w-48"
						/>
					)}
				</form.AppField>
				<form.AppField name="isActive">
					{(field) => (
						<field.SwitchField
							label="Active"
							description="Inactive materials do not appear in choices."
						/>
					)}
				</form.AppField>
			</FormSection>
		</>
	)
}
