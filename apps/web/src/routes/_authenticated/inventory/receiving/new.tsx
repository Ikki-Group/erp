import { useMutation } from '@tanstack/react-query'
import { createFileRoute, useNavigate } from '@tanstack/react-router'

import { useUnsavedChangesGuard } from '@/lib/form/index.ts'

import { LocationRequiredPage } from '@/components/shared/location-required-page.tsx'

import { toast } from '@/components/ui/toast'

import { receivingResource } from '@/features/inventory/api.ts'
import { ReceivingEditor } from '@/features/inventory/components/receiving-editor.tsx'
import { useReceivingWizard } from '@/features/inventory/components/receiving-fields.tsx'

import { useLocationContext } from '@/providers/location-provider.tsx'
export const Route = createFileRoute('/_authenticated/inventory/receiving/new')({
	staticData: { anyOf: ['receiving.create'] },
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

	return <NewReceivingDocument locationId={activeLocation.id} locationName={activeLocation.name} />
}

function NewReceivingDocument({
	locationId,
	locationName,
}: {
	locationId: number
	locationName: string
}) {
	const navigate = useNavigate()
	const createMut = useMutation(receivingResource.create.mutationOptions())
	const form = useReceivingWizard({
		onSubmit: async (values) => {
			const created = await createMut.mutateAsync({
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
			toast.add({ title: 'Draft goods receipt saved.', type: 'success' })
			// Open the new draft in the list's review sheet so it can be confirmed right away.
			void navigate({
				to: '/inventory/receiving',
				search: { status: 'draft', id: created.data.id },
			})
		},
	})
	useUnsavedChangesGuard(form)
	return (
		<ReceivingEditor
			form={form}
			locationName={locationName}
			onCancel={() => navigate({ to: '/inventory/receiving' })}
		/>
	)
}
