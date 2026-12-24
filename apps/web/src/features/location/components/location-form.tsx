import { Building2Icon, MapPinIcon, PhoneIcon, PowerIcon } from 'lucide-react'
import { z } from 'zod'

import { useEntityEditor } from '@/lib/form/use-entity-editor'

import { FormAside, FormSection } from '@/components/shared/form-section'

import { locationResource } from '../api.ts'
import { LOCATION_TYPE_OPTIONS, LocationCreateDto, LocationTypeEnum } from '../dto/index.ts'
import type { LocationDto } from '../dto/index.ts'

export interface LocationFormValues {
	code: string
	name: string
	type: LocationTypeEnum
	address: string
	phone: string
	isActive: boolean
}

/**
 * Validates the form's own shape — see `docs/web/06-ui-patterns.md` for why
 * this is never the wire-contract `LocationCreateDto` directly. `address`/
 * `phone` are plain `string` here (empty text inputs) vs. the DTO's
 * `string | null | undefined`.
 */
const LocationFormSchema = z.object({
	code: z.string().trim().min(1, 'Enter a code').max(50),
	name: z.string().trim().min(3, 'Name must be at least 3 characters').max(100),
	type: LocationTypeEnum,
	address: z.string().trim().max(500).default(''),
	phone: z.string().trim().max(50).default(''),
	isActive: z.boolean(),
})

export const EMPTY_LOCATION_FORM_VALUES: LocationFormValues = {
	code: '',
	name: '',
	type: 'store',
	address: '',
	phone: '',
	isActive: true,
}

export function toLocationFormValues(location: LocationDto): LocationFormValues {
	return {
		code: location.code,
		name: location.name,
		type: location.type,
		address: location.address ?? '',
		phone: location.phone ?? '',
		isActive: location.isActive,
	}
}

export function toLocationInput(values: LocationFormValues): LocationCreateDto {
	return LocationCreateDto.parse(values)
}

export function useLocationForm({
	location,
	onSaved,
}: {
	location?: LocationDto
	onSaved: () => void | Promise<void>
}) {
	return useEntityEditor({
		defaultValues: location ? toLocationFormValues(location) : EMPTY_LOCATION_FORM_VALUES,
		schema: LocationFormSchema,
		mutation: {
			mutationFn: (input: LocationCreateDto) =>
				location
					? locationResource.update.fetch({ ...input, id: location.id })
					: locationResource.create.fetch(input),
		},
		toPayload: toLocationInput,
		successMessage: location ? 'Location updated.' : 'Location created.',
		onSaved,
	})
}

export type LocationForm = ReturnType<typeof useLocationForm>

/** The location form's field layout. Shared by the full-page create/edit routes. */
export function LocationFormFields({ form }: { form: LocationForm }) {
	return (
		<>
			<FormSection
				title="Location details"
				description="Use a clear name and a short code your team can recognize."
				icon={<MapPinIcon />}
			>
				<form.AppField name="name">
					{(field) => (
						<field.TextField
							label="Name"
							placeholder="e.g. Kemang Store"
							description="The name shown across your workspace."
						/>
					)}
				</form.AppField>

				<div className="grid gap-5 sm:grid-cols-2">
					<form.AppField name="code">
						{(field) => (
							<field.TextField
								label="Code"
								placeholder="e.g. LOC-001"
								description="A unique internal reference."
							/>
						)}
					</form.AppField>
					<form.AppField name="type">
						{(field) => (
							<field.SelectField
								label="Type"
								options={[...LOCATION_TYPE_OPTIONS]}
								description="Helps your team see how this location is used."
							/>
						)}
					</form.AppField>
				</div>
			</FormSection>

			<FormSection
				title="Contact details"
				description="Optional. Helps your team reach this location quickly."
				icon={<PhoneIcon />}
			>
				<form.AppField name="address">
					{(field) => <field.TextField label="Address (optional)" autoComplete="street-address" />}
				</form.AppField>
				<form.AppField name="phone">
					{(field) => (
						<field.TextField
							label="Phone (optional)"
							type="tel"
							inputMode="tel"
							autoComplete="tel"
							className="sm:max-w-xs"
						/>
					)}
				</form.AppField>
			</FormSection>

			<FormSection title="Status" icon={<PowerIcon />}>
				<form.AppField name="isActive">
					{(field) => (
						<field.SwitchField
							label="Available for use"
							description="Inactive locations are kept, but do not appear in choices."
						/>
					)}
				</form.AppField>
			</FormSection>
		</>
	)
}

export const locationFormAside = (
	<FormAside
		icon={<Building2Icon />}
		title="A location is a workplace"
		description="Stores and warehouses keep stock, materials, and daily operations organized by location."
		tips={[
			'Keep codes short and consistent.',
			'Deactivate a location instead of deleting its history.',
		]}
	/>
)
