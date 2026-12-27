import { createFileRoute, useNavigate } from '@tanstack/react-router'

import { EntityEditorPage } from '@/components/shared/entity-editor-page'

import {
	LocationFormFields,
	locationFormAside,
	useLocationForm,
} from '@/features/location/components/location-form'

export const Route = createFileRoute('/_authenticated/settings/locations/new')({
	staticData: { anyOf: ['location.create'] },
	component: NewLocationPage,
})

function NewLocationPage() {
	const navigate = useNavigate()
	const onDone = () => navigate({ to: '/settings/locations' })
	const form = useLocationForm({ onSaved: onDone })

	return (
		<EntityEditorPage
			aside={locationFormAside}
			title="New location"
			description="Add a new store or warehouse location."
			form={form}
			className="max-w-5xl"
			submitLabel="Create location"
			onCancel={onDone}
		>
			<LocationFormFields form={form} />
		</EntityEditorPage>
	)
}
