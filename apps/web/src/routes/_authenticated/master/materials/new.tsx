import { createFileRoute, useNavigate } from '@tanstack/react-router'

import { EntityEditorPage } from '@/components/shared/entity-editor-page'

import { MaterialFormFields, useMaterialForm } from '@/features/material/components/material-form'

export const Route = createFileRoute('/_authenticated/master/materials/new')({
	component: NewMaterialPage,
})

function NewMaterialPage() {
	const navigate = useNavigate()
	const onDone = () => navigate({ to: '/master/materials' })
	const form = useMaterialForm({ onSaved: onDone })

	return (
		<EntityEditorPage
			title="Tambah Bahan"
			description="Buat bahan baru."
			form={form}
			submitLabel="Buat bahan"
			onCancel={onDone}
		>
			<MaterialFormFields form={form} />
		</EntityEditorPage>
	)
}
