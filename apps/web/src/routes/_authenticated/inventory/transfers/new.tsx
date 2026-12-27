import { useStore } from '@tanstack/react-form'
import { useMutation } from '@tanstack/react-query'
import { createFileRoute, useNavigate } from '@tanstack/react-router'

import { useUnsavedChangesGuard } from '@/lib/form/index.ts'

import { LocationRequiredPage } from '@/components/shared/location-required-page.tsx'
import { WizardPage } from '@/components/shared/wizard-page.tsx'

import { toast } from '@/components/ui/toast'

import { transferResource } from '@/features/inventory/api.ts'
import {
	TransferStepLines,
	TransferStepLocations,
	TransferStepReview,
	isTransferStepValid,
	makeEmptyTransferWizardValues,
	useTransferWizard,
} from '@/features/inventory/components/transfer-wizard.tsx'

import { useLocationContext } from '@/providers/location-provider.tsx'

export const Route = createFileRoute('/_authenticated/inventory/transfers/new')({
	staticData: { anyOf: ['transfer.create'] },
	component: NewTransferPage,
})

function NewTransferPage() {
	const { activeLocation } = useLocationContext()

	if (!activeLocation) {
		return (
			<LocationRequiredPage
				title="Create transfer"
				description="Request a transfer of materials between locations."
				message="Select a location to create a transfer."
			/>
		)
	}

	return <NewTransferWizard fromLocationId={activeLocation.id} />
}

function NewTransferWizard({ fromLocationId }: { fromLocationId: number }) {
	const navigate = useNavigate()
	const createMut = useMutation(transferResource.create.mutationOptions())

	const form = useTransferWizard({
		defaultValues: makeEmptyTransferWizardValues(fromLocationId),
		onSubmit: async (values) => {
			await createMut.mutateAsync({
				fromLocationId: values.fromLocationId!,
				toLocationId: values.toLocationId!,
				notes: values.notes || null,
				lines: values.lines.map((l) => ({
					materialId: l.materialId!,
					qty: l.qty,
					uomId: l.uomId!,
				})),
			})
			toast.add({ title: 'Stock transfer created.', type: 'success' })
			navigate({ to: '/inventory/transfers' })
		},
	})

	useUnsavedChangesGuard(form)

	const values = useStore(form.store, (state) => state.values)

	return (
		<form.AppForm>
			<WizardPage
				title="Create transfer"
				description="Request a transfer of materials between locations."
				form={form}
				onCancel={() => navigate({ to: '/inventory/transfers' })}
				submitLabel="Create transfer"
				steps={[
					{
						title: 'Location',
						content: <TransferStepLocations form={form} fromLocationLocked />,
						isValid: isTransferStepValid(1, values),
					},
					{
						title: 'Items',
						content: <TransferStepLines form={form} />,
						isValid: isTransferStepValid(2, values),
					},
					{
						title: 'Review',
						content: <TransferStepReview form={form} />,
						isValid: true,
					},
				]}
			/>
		</form.AppForm>
	)
}
