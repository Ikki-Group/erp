import { useStore } from '@tanstack/react-form'
import { useMutation } from '@tanstack/react-query'
import { createFileRoute, useNavigate } from '@tanstack/react-router'

import { useUnsavedChangesGuard } from '@/lib/form/index.ts'

import { LocationRequiredPage } from '@/components/shared/location-required-page.tsx'
import { WizardPage } from '@/components/shared/wizard-page.tsx'

import { toast } from '@/components/ui/toast'

import { receivingResource } from '@/features/inventory/api.ts'
import {
	ReceivingStepLines,
	ReceivingStepReview,
	ReceivingStepSupplier,
	isReceivingStepValid,
	useReceivingWizard,
} from '@/features/inventory/components/receiving-wizard.tsx'

import { useLocationContext } from '@/providers/location-provider.tsx'

export const Route = createFileRoute('/_authenticated/inventory/receiving/new')({
	component: NewReceivingPage,
})

function NewReceivingPage() {
	const { activeLocation } = useLocationContext()

	if (!activeLocation) {
		return (
			<LocationRequiredPage
				title="Create goods receipt"
				description="Record goods received from suppliers."
				message="Select a location to create a goods receipt."
			/>
		)
	}

	return <NewReceivingWizard locationId={activeLocation.id} />
}

function NewReceivingWizard({ locationId }: { locationId: number }) {
	const navigate = useNavigate()
	const createMut = useMutation(receivingResource.create.mutationOptions())

	const form = useReceivingWizard({
		onSubmit: async (values) => {
			await createMut.mutateAsync({
				locationId,
				supplierId: values.supplierId!,
				notes: values.notes || null,
				lines: values.lines.map((l) => ({
					materialId: l.materialId!,
					qty: l.qty,
					unitCost: l.unitCost,
					uomId: l.uomId!,
				})),
			})
			toast.add({ title: 'Goods receipt created.', type: 'success' })
			navigate({ to: '/inventory/receiving' })
		},
	})

	useUnsavedChangesGuard(form)

	const values = useStore(form.store, (state) => state.values)

	return (
		<form.AppForm>
			<WizardPage
				title="Create goods receipt"
				description="Record goods received from suppliers."
				form={form}
				onCancel={() => navigate({ to: '/inventory/receiving' })}
				submitLabel="Create goods receipt"
				steps={[
					{
						title: 'Supplier',
						content: <ReceivingStepSupplier form={form} />,
						isValid: isReceivingStepValid(1, values),
					},
					{
						title: 'Items',
						content: <ReceivingStepLines form={form} />,
						isValid: isReceivingStepValid(2, values),
					},
					{
						title: 'Tinjau',
						content: <ReceivingStepReview form={form} />,
						isValid: true,
					},
				]}
			/>
		</form.AppForm>
	)
}
