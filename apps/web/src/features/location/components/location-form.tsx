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
	code: z.string().trim().min(1, 'Kode wajib diisi').max(50),
	name: z.string().trim().min(3, 'Nama minimal 3 karakter').max(100),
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
		successMessage: location ? 'Lokasi berhasil diperbarui.' : 'Lokasi berhasil dibuat.',
		onSaved,
	})
}

export type LocationForm = ReturnType<typeof useLocationForm>

/** The location form's field layout. Shared by the full-page create/edit routes. */
export function LocationFormFields({ form }: { form: LocationForm }) {
	return (
		<>
			<FormSection
				title="Identitas lokasi"
				description="Gunakan nama yang jelas dan kode singkat yang mudah dikenali tim Anda."
				icon={<MapPinIcon />}
			>
				<form.AppField name="name">
					{(field) => (
						<field.TextField
							label="Nama"
							placeholder="mis. Toko Kemang"
							description="Nama yang ditampilkan di seluruh ruang kerja Anda."
						/>
					)}
				</form.AppField>

				<div className="grid gap-5 sm:grid-cols-2">
					<form.AppField name="code">
						{(field) => (
							<field.TextField
								label="Kode"
								placeholder="mis. LOC-001"
								description="Referensi internal yang unik."
							/>
						)}
					</form.AppField>
					<form.AppField name="type">
						{(field) => (
							<field.SelectField
								label="Tipe"
								options={[...LOCATION_TYPE_OPTIONS]}
								description="Membantu tim mengenali penggunaan lokasi ini."
							/>
						)}
					</form.AppField>
				</div>
			</FormSection>

			<FormSection
				title="Detail kontak"
				description="Opsional. Membantu tim menghubungi lokasi dengan cepat."
				icon={<PhoneIcon />}
			>
				<form.AppField name="address">
					{(field) => <field.TextField label="Alamat (opsional)" autoComplete="street-address" />}
				</form.AppField>
				<form.AppField name="phone">
					{(field) => (
						<field.TextField
							label="Telepon (opsional)"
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
							label="Tersedia untuk digunakan"
							description="Lokasi nonaktif tetap tersimpan, tetapi tidak muncul di pilihan."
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
		title="Lokasi adalah tempat kerja"
		description="Toko dan gudang menjaga stok, bahan, dan operasional harian tetap terorganisir per lokasi."
		tips={[
			'Jaga kode tetap singkat dan konsisten.',
			'Nonaktifkan lokasi alih-alih menghapus riwayatnya.',
		]}
	/>
)
