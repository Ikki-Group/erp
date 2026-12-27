import { useStore } from '@tanstack/react-form'
import { useQuery } from '@tanstack/react-query'

import { toDisplayCurrency } from '@/lib/currency.ts'
import { FormRoot } from '@/lib/form/form-root.tsx'

import { PageHeader } from '@/components/ikki'
import {
	DocumentLayout,
	DocumentSection,
	DocumentSummary,
} from '@/components/shared/document-layout.tsx'
import { LoadingButton } from '@/components/shared/loading-button.tsx'

import { Button } from '@/components/ui/button'

import { supplierResource } from '@/features/supplier/api.ts'

import { calculateReceivingAmounts } from '../receiving-amounts.ts'
import {
	ReceivingLineFields,
	ReceivingSupplierFields,
	type ReceivingWizardForm,
} from './receiving-fields.tsx'

/**
 * Goods receipt as one document: supplier and notes, the items, and a summary that
 * stays beside them so the total is never a step away. Saving creates a draft; stock
 * changes only when the draft is confirmed from the list.
 */
export function ReceivingEditor({
	form,
	locationName,
	onCancel,
}: {
	form: ReceivingWizardForm
	locationName: string
	onCancel: () => void
}) {
	const values = useStore(form.store, (state) => state.values)
	const isSubmitting = useStore(form.store, (state) => state.isSubmitting)
	const supplierQuery = useQuery({
		...supplierResource.detail.queryOptions({ id: values.supplierId! }),
		enabled: values.supplierId !== null,
		throwOnError: false,
	})
	const supplier = supplierQuery.data?.data
	const amounts = calculateReceivingAmounts(values.lines)
	return (
		<form.AppForm>
			<FormRoot form={form} className="mx-auto max-w-6xl space-y-6">
				<PageHeader
					title="New goods receipt"
					description={`Receiving at ${locationName}. Saved as a draft: stock changes only when you confirm it.`}
				/>
				<DocumentLayout
					body={
						<>
							<DocumentSection id="receipt-supplier" title="Details">
								<ReceivingSupplierFields form={form} />
							</DocumentSection>
							<DocumentSection id="receipt-items" title="Items">
								<ReceivingLineFields form={form} />
							</DocumentSection>
						</>
					}
					summary={
						<DocumentSummary
							facts={[
								{
									label: 'Supplier',
									value: supplier
										? `${supplier.name} (${supplier.code})`
										: values.supplierId === null
											? 'Not chosen yet'
											: 'Loading…',
								},
								{ label: 'Items', value: values.lines.length },
							]}
							total={amounts.total === undefined ? undefined : toDisplayCurrency(amounts.total)}
							hint={
								amounts.total === undefined && values.lines.length > 0
									? 'Shown once every item has a quantity and unit cost.'
									: undefined
							}
							actions={
								<>
									<LoadingButton type="submit" loading={isSubmitting}>
										Save draft receipt
									</LoadingButton>
									<Button type="button" variant="ghost" disabled={isSubmitting} onClick={onCancel}>
										Cancel
									</Button>
								</>
							}
						>
							<form.FormError />
						</DocumentSummary>
					}
				/>
			</FormRoot>
		</form.AppForm>
	)
}
