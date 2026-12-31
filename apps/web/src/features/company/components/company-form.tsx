import { z } from 'zod'

import { useEntityEditor } from '@/lib/form/use-entity-editor.ts'
import type { EntityForm } from '@/lib/form/use-entity-form.ts'

import { FormSection } from '@/components/shared/form-section'

import { companyUpdate } from '../api.ts'
import { CompanySettingsUpdateDto } from '../dto/index.ts'
import type { CompanySettingsDto } from '../dto/index.ts'

export interface CompanyFormValues {
	name: string
	address: string
	phone: string
	email: string
	taxId: string
	taxRate: string
	currencyCode: string
	currencySymbol: string
	receiptFooter: string
	offlineWarnHours: string
	offlineBlockHours: string
}

/** POS tablet offline limit: whole hours, 1 to 168 (one week). */
const OfflineHoursField = z
	.string()
	.trim()
	.regex(/^\d{1,3}$/u, 'Enter whole hours from 1 to 168')
	.refine((value) => Number(value) >= 1 && Number(value) <= 168, 'Enter whole hours from 1 to 168')

/**
 * Validates the form's own shape — plain strings for the optional/nullable
 * text fields (matches the `TextField`/`Textarea` convention), converted to
 * `string | null` at the submit boundary. See `docs/web/06-ui-patterns.md`.
 */
const CompanyFormSchema = z
	.object({
		name: z.string().trim().min(2, 'Name must be at least 2 characters').max(255),
		address: z.string().trim().max(500).default(''),
		phone: z.string().trim().max(50).default(''),
		email: z
			.union([z.string().trim().max(255).email('Enter a valid email address'), z.literal('')])
			.default(''),
		taxId: z.string().trim().max(50).default(''),
		taxRate: z
			.string()
			.trim()
			.regex(/^\d+(\.\d{1,2})?$/u, 'Enter a positive number with up to 2 decimals'),
		currencyCode: z.string().trim().min(1, 'Enter a currency code').max(10),
		currencySymbol: z.string().trim().min(1, 'Enter a currency symbol').max(10),
		receiptFooter: z.string().trim().max(1000).default(''),
		offlineWarnHours: OfflineHoursField,
		offlineBlockHours: OfflineHoursField,
	})
	.refine((values) => Number(values.offlineWarnHours) < Number(values.offlineBlockHours), {
		path: ['offlineBlockHours'],
		error: 'Enter more hours than the warning',
	})

export function toCompanyFormValues(
	settings: Pick<
		CompanySettingsDto,
		| 'name'
		| 'address'
		| 'phone'
		| 'email'
		| 'taxId'
		| 'taxRate'
		| 'currencyCode'
		| 'currencySymbol'
		| 'receiptFooter'
		| 'offlineWarnHours'
		| 'offlineBlockHours'
	>,
): CompanyFormValues {
	return {
		name: settings.name,
		address: settings.address ?? '',
		phone: settings.phone ?? '',
		email: settings.email ?? '',
		taxId: settings.taxId ?? '',
		taxRate: settings.taxRate,
		currencyCode: settings.currencyCode,
		currencySymbol: settings.currencySymbol,
		receiptFooter: settings.receiptFooter ?? '',
		offlineWarnHours: String(settings.offlineWarnHours),
		offlineBlockHours: String(settings.offlineBlockHours),
	}
}

/**
 * The update body for the singleton. `logoUrl` has no field on this form, so it is
 * carried over from the loaded record instead of being erased by the save.
 */
export function toCompanyInput(
	values: CompanyFormValues,
	existing: Pick<CompanySettingsDto, 'id' | 'logoUrl'>,
): CompanySettingsUpdateDto {
	return CompanySettingsUpdateDto.parse({
		...values,
		id: existing.id,
		logoUrl: existing.logoUrl,
		offlineWarnHours: Number(values.offlineWarnHours),
		offlineBlockHours: Number(values.offlineBlockHours),
	})
}

export const COMPANY_UPDATE_DENIED = 'You need permission to change company settings.'

export function useCompanyForm({
	settings,
	canWrite,
	onSaved,
}: {
	settings: CompanySettingsDto
	canWrite: boolean
	onSaved?: () => void | Promise<void>
}): CompanyForm {
	return useEntityEditor({
		defaultValues: toCompanyFormValues(settings),
		schema: CompanyFormSchema,
		mutation: {
			mutationFn: async (input: CompanySettingsUpdateDto) => {
				if (!canWrite) throw new Error(COMPANY_UPDATE_DENIED)
				return companyUpdate.fetch(input)
			},
		},
		toPayload: (values) => toCompanyInput(values, settings),
		baselineAfterSave: (payload) =>
			toCompanyFormValues({
				...payload,
				address: payload.address ?? null,
				phone: payload.phone ?? null,
				email: payload.email ?? null,
				taxId: payload.taxId ?? null,
				receiptFooter: payload.receiptFooter ?? null,
			}),
		successMessage: 'Company settings updated.',
		onSaved,
	})
}

export type CompanyForm = EntityForm<CompanyFormValues>

/** The company settings field layout, split into logical sections like the previous card layout. */
export function CompanyFormFields({ form }: { form: CompanyForm }) {
	return (
		<>
			<FormSection title="Company info">
				<form.AppField name="name">
					{(field) => (
						<field.TextField
							label="Company name"
							placeholder="PT. Example"
							autoComplete="organization"
						/>
					)}
				</form.AppField>
				<form.AppField name="email">
					{(field) => (
						<field.TextField
							label="Email"
							placeholder="info@company.com"
							type="email"
							inputMode="email"
							autoComplete="email"
						/>
					)}
				</form.AppField>
				<form.AppField name="phone">
					{(field) => (
						<field.TextField
							label="Phone"
							placeholder="+62 812 3456 7890"
							type="tel"
							inputMode="tel"
							autoComplete="tel"
						/>
					)}
				</form.AppField>
				<form.AppField name="address">
					{(field) => (
						<field.TextareaField
							label="Address"
							placeholder="1 Example Street, Jakarta"
							rows={3}
							autoComplete="street-address"
						/>
					)}
				</form.AppField>
			</FormSection>

			<FormSection title="Tax and currency">
				<form.AppField name="taxId">
					{(field) => <field.TextField label="Tax ID" placeholder="00.000.000.0-000.000" />}
				</form.AppField>
				<form.AppField name="taxRate">
					{(field) => (
						<field.TextField
							label="Tax rate (%)"
							placeholder="11"
							inputMode="decimal"
							className="text-right font-mono tabular-nums"
							description="Default tax rate for transactions."
						/>
					)}
				</form.AppField>
				<div className="grid gap-4 sm:grid-cols-2">
					<form.AppField name="currencyCode">
						{(field) => <field.TextField label="Currency code" placeholder="IDR" />}
					</form.AppField>
					<form.AppField name="currencySymbol">
						{(field) => <field.TextField label="Currency symbol" placeholder="Rp" />}
					</form.AppField>
				</div>
			</FormSection>

			<FormSection title="Receipt">
				<form.AppField name="receiptFooter">
					{(field) => (
						<field.TextareaField
							label="Receipt footer"
							placeholder="Thank you for your purchase!"
							rows={3}
						/>
					)}
				</form.AppField>
			</FormSection>

			<FormSection
				title="POS tablets"
				description="How long a tablet may go without syncing with the server."
			>
				<div className="grid gap-4 sm:grid-cols-2">
					<form.AppField name="offlineWarnHours">
						{(field) => (
							<field.TextField
								label="Warn after (hours)"
								placeholder="4"
								inputMode="numeric"
								className="text-right font-mono tabular-nums"
								description="The tablet shows a warning."
							/>
						)}
					</form.AppField>
					<form.AppField name="offlineBlockHours">
						{(field) => (
							<field.TextField
								label="Block new orders after (hours)"
								placeholder="24"
								inputMode="numeric"
								className="text-right font-mono tabular-nums"
								description="Charging open orders and syncing still work."
							/>
						)}
					</form.AppField>
				</div>
			</FormSection>
		</>
	)
}
