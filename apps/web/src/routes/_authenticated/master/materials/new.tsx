import { createFileRoute, useNavigate } from '@tanstack/react-router'

import { EntityEditorPage } from '@/components/shared/entity-editor-page'

import { MaterialFormFields, useMaterialForm } from '@/features/material/components/material-form'

export const Route = createFileRoute('/_authenticated/master/materials/new')({
	staticData: { anyOf: ['material.create'] },
	component: NewMaterialPage,
})

function NewMaterialPage() {
	const navigate = useNavigate()
	const onDone = () => navigate({ to: '/master/materials' })
	const form = useMaterialForm({ onSaved: onDone })

	return (
		<EntityEditorPage
			title="Create material"
			description="Create a new material."
			form={form}
			submitLabel="Create material"
			onCancel={onDone}
		>
			<MaterialFormFields form={form} />
		</EntityEditorPage>
	)
}
