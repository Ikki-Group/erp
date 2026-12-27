import { useStore } from '@tanstack/react-form'
import { useQuery } from '@tanstack/react-query'

import { z } from 'zod'

import { useEntityForm } from '@/lib/form/index.ts'

import {
	createLineItem,
	LineItemEditor,
	type LineItem,
} from '@/components/shared/line-item-editor.tsx'

import { Button } from '@/components/ui/button'

import { MaterialLookupField } from '@/features/material/components/material-lookup-field.tsx'
import { pricingResource } from '@/features/supplier/api.ts'
import { SupplierLookupField } from '@/features/supplier/components/supplier-lookup-field.tsx'
import { UomLookupField } from '@/features/uom/components/uom-lookup-field.tsx'

// ─── Values / Schema ───

export interface ReceivingLineValues extends LineItem {
	materialId: number | null
	qty: string
	unitCost: string
	uomId: number | null
}

export interface ReceivingWizardValues {
	supplierId: number | null
	notes: string
	lines: ReceivingLineValues[]
}

const decimal = (message: string) =>
	z
		.string()
		.trim()
		.regex(/^\d+(\.\d+)?$/u, message)

const ReceivingLineSchema = z.object({
	materialId: z
		.number()
		.int()
		.positive()
		.nullable()
		.refine((v) => v !== null, { error: 'Select a material' }),
	qty: decimal('Enter a positive quantity'),
	unitCost: decimal('Enter a unit cost of zero or more'),
	uomId: z
		.number()
		.int()
		.positive()
		.nullable()
		.refine((v) => v !== null, { error: 'Select a UOM' }),
})

export const ReceivingWizardSchema = z.object({
	supplierId: z
		.number()
		.int()
		.positive()
		.nullable()
		.refine((v) => v !== null, { error: 'Select a supplier' }),
	notes: z.string().trim().default(''),
	lines: z.array(ReceivingLineSchema).min(1, 'Add at least one item'),
})

export function makeReceivingLineValues(): ReceivingLineValues {
	return createLineItem({ materialId: null, qty: '', unitCost: '', uomId: null })
}

export const EMPTY_RECEIVING_WIZARD_VALUES: ReceivingWizardValues = {
	supplierId: null,
	notes: '',
	lines: [],
}

export interface UseReceivingWizardOptions {
	onSubmit: (values: ReceivingWizardValues) => Promise<void>
}

export function useReceivingWizard({ onSubmit }: UseReceivingWizardOptions) {
	return useEntityForm({
		defaultValues: EMPTY_RECEIVING_WIZARD_VALUES,
		schema: ReceivingWizardSchema,
		onSubmit,
	})
}

export type ReceivingWizardForm = ReturnType<typeof useReceivingWizard>

// ─── Fields ───

export function ReceivingSupplierFields({ form }: { form: ReceivingWizardForm }) {
	return (
		<div className="grid gap-4">
			<form.AppField name="supplierId">
				{() => <SupplierLookupField label="Supplier" placeholder="Select supplier" />}
			</form.AppField>
			<form.AppField name="notes">
				{(field) => <field.TextField label="Notes" placeholder="Optional" />}
			</form.AppField>
		</div>
	)
}

export function ReceivingLineFields({ form }: { form: ReceivingWizardForm }) {
	const supplierId = useStore(form.store, (state) => state.values.supplierId)
	const pricingQuery = useQuery({
		...pricingResource.list.queryOptions({
			supplierId: supplierId ?? undefined,
			page: 1,
			limit: 100,
		}),
		enabled: supplierId !== null,
		throwOnError: false,
	})

	return (
		<form.AppField name="lines" mode="array">
			{(linesField) => (
				<LineItemEditor
					label="Receipt items"
					rows={linesField.state.value}
					createRow={makeReceivingLineValues}
					onAdd={(row) => linesField.pushValue(row)}
					onRemove={(index) => linesField.removeValue(index)}
					errors={linesField.state.meta.errors}
					fieldCount={4}
					emptyMessage="No items yet. Add a row, or load items from the supplier catalog."
					actions={
						supplierId !== null && (
							<Button
								type="button"
								size="sm"
								variant="outline"
								disabled={pricingQuery.isLoading || !pricingQuery.data?.data.length}
								onClick={() => {
									for (const price of pricingQuery.data?.data ?? []) {
										linesField.pushValue(
											createLineItem({
												materialId: price.materialId,
												qty: '',
												unitCost: price.unitPrice,
												uomId: price.uomId,
											}),
										)
									}
								}}
							>
								Load from supplier catalog
							</Button>
						)
					}
					renderFields={(_, index) => (
						<>
							<form.AppField name={`lines[${index}].materialId`}>
								{() => <MaterialLookupField label="Material" placeholder="Select material" />}
							</form.AppField>
							<form.AppField name={`lines[${index}].qty`}>
								{(field) => (
									<field.TextField
										label="Quantity"
										placeholder="0"
										inputMode="decimal"
										className="text-right font-mono tabular-nums"
									/>
								)}
							</form.AppField>
							<form.AppField name={`lines[${index}].unitCost`}>
								{(field) => <field.CurrencyField label="Unit cost" />}
							</form.AppField>
							<form.AppField name={`lines[${index}].uomId`}>
								{() => <UomLookupField label="UOM" placeholder="UOM" />}
							</form.AppField>
						</>
					)}
				/>
			)}
		</form.AppField>
	)
}
