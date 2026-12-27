import { useMutation } from '@tanstack/react-query'
import { createFileRoute, useNavigate } from '@tanstack/react-router'

import { EntityEditorPage } from '@/components/shared/entity-editor-page.tsx'
import { LocationRequiredPage } from '@/components/shared/location-required-page.tsx'

import { toast } from '@/components/ui/toast'

import { tableResource } from '@/features/pos/api.ts'
import { TableFormFields, useTableForm } from '@/features/pos/components/table-form.tsx'

import { useLocationContext } from '@/providers/location-provider.tsx'

export const Route = createFileRoute('/_authenticated/pos/tables/new')({
	staticData: { anyOf: ['table.manage'] },
	component: NewTablePage,
})

function NewTablePage() {
	const { activeLocation } = useLocationContext()
	const navigate = useNavigate()
	const createMut = useMutation(tableResource.create.mutationOptions())

	const form = useTableForm({
		onSubmit: async (values) => {
			await createMut.mutateAsync({
				locationId: activeLocation!.id,
				number: values.number,
				capacity: Number(values.capacity),
				isActive: values.isActive,
			})
			toast.add({ title: 'Table created.', type: 'success' })
			navigate({ to: '/pos/tables' })
		},
	})

	if (!activeLocation) {
		return (
			<LocationRequiredPage
				title="Add table"
				description="Create a new table for this location."
				message="Select a location to manage tables."
			/>
		)
	}

	return (
		<EntityEditorPage
			title="Add table"
			description="Create a new table for this location."
			form={form}
			submitLabel="Create table"
			onCancel={() => navigate({ to: '/pos/tables' })}
		>
			<TableFormFields form={form} />
		</EntityEditorPage>
	)
}
