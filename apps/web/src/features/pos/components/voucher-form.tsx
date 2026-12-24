import { CalendarRangeIcon, PercentIcon, TicketIcon } from 'lucide-react'
import { z } from 'zod'

import { useEntityForm } from '@/lib/form/index.ts'

import { FormSection } from '@/components/shared/form-section'

import { VOUCHER_TYPE_OPTIONS, VoucherTypeEnum } from '../dto/index.ts'
import type { VoucherDto } from '../dto/index.ts'

export interface VoucherFormValues {
	code: string
	name: string
	type: VoucherTypeEnum
	value: string
	minPurchase: string
	maxDiscount: string
	validFrom: Date | undefined
	validUntil: Date | undefined
	usageLimit: string
	isActive: boolean
}

const decimalString = (message: string) =>
	z
		.string()
		.trim()
		.regex(/^\d*(\.\d+)?$/u, message)
		.default('')

const VoucherFormSchema = z
	.object({
		code: z.string().trim().min(1, 'Enter a code').max(50),
		name: z.string().trim().min(3, 'Name must be at least 3 characters').max(255),
		type: VoucherTypeEnum,
		value: z
			.string()
			.trim()
			.regex(/^\d+(\.\d+)?$/u, 'Enter a positive number'),
		minPurchase: decimalString('Enter a positive number'),
		maxDiscount: decimalString('Enter a positive number'),
		validFrom: z.date({ error: 'Valid from is required' }),
		validUntil: z.date({ error: 'Valid until is required' }),
		usageLimit: z.string().trim().regex(/^\d*$/u, 'Enter a whole number').default(''),
		isActive: z.boolean(),
	})
	.refine((v) => v.validFrom < v.validUntil, {
		error: 'Valid until must be after valid from',
		path: ['validUntil'],
	})
	.refine((v) => v.type !== 'percentage' || Number(v.value) <= 100, {
		error: 'Percentage cannot exceed 100',
		path: ['value'],
	})

export const EMPTY_VOUCHER_FORM_VALUES: VoucherFormValues = {
	code: '',
	name: '',
	type: 'percentage',
	value: '',
	minPurchase: '',
	maxDiscount: '',
	validFrom: undefined,
	validUntil: undefined,
	usageLimit: '',
	isActive: true,
}

export function toVoucherFormValues(voucher: VoucherDto): VoucherFormValues {
	return {
		code: voucher.code,
		name: voucher.name,
		type: voucher.type,
		value: voucher.value,
		minPurchase: voucher.minPurchase ?? '',
		maxDiscount: voucher.maxDiscount ?? '',
		validFrom: new Date(voucher.validFrom),
		validUntil: new Date(voucher.validUntil),
		usageLimit: voucher.usageLimit?.toString() ?? '',
		isActive: voucher.isActive,
	}
}

export interface UseVoucherFormOptions {
	defaultValues?: VoucherFormValues
	onSubmit: (values: VoucherFormValues) => Promise<void>
}

export function useVoucherForm({ defaultValues, onSubmit }: UseVoucherFormOptions) {
	return useEntityForm({
		defaultValues: defaultValues ?? EMPTY_VOUCHER_FORM_VALUES,
		schema: VoucherFormSchema,
		onSubmit,
	})
}

export type VoucherForm = ReturnType<typeof useVoucherForm>

export function VoucherFormFields({ form }: { form: VoucherForm }) {
	return (
		<>
			<FormSection title="Voucher" icon={<TicketIcon />}>
				<div className="grid gap-5 sm:grid-cols-2">
					<form.AppField name="code">
						{(field) => <field.TextField label="Code" placeholder="e.g. DISC20" />}
					</form.AppField>
					<form.AppField name="type">
						{(field) => <field.SelectField label="Type" options={[...VOUCHER_TYPE_OPTIONS]} />}
					</form.AppField>
				</div>
				<form.AppField name="name">
					{(field) => <field.TextField label="Name" placeholder="e.g. 20% off all items" />}
				</form.AppField>
			</FormSection>

			<FormSection title="Discount" icon={<PercentIcon />}>
				<div className="grid gap-5 sm:grid-cols-2">
					<form.Subscribe selector={(state) => state.values.type}>
						{(type) => (
							<form.AppField name="value">
								{(field) =>
									type === 'percentage' ? (
										<field.TextField
											label="Value (%)"
											placeholder="e.g. 20"
											inputMode="decimal"
											className="text-right font-mono tabular-nums"
										/>
									) : (
										<field.CurrencyField label="Value" />
									)
								}
							</form.AppField>
						)}
					</form.Subscribe>
					<form.AppField name="minPurchase">
						{(field) => <field.CurrencyField label="Minimum purchase (optional)" />}
					</form.AppField>
				</div>
				<form.Subscribe selector={(state) => state.values.type}>
					{(type) =>
						type === 'percentage' && (
							<form.AppField name="maxDiscount">
								{(field) => (
									<field.CurrencyField
										label="Maximum discount (optional)"
										description="Caps the discount for percentage vouchers."
									/>
								)}
							</form.AppField>
						)
					}
				</form.Subscribe>
			</FormSection>

			<FormSection title="Validity and usage" icon={<CalendarRangeIcon />}>
				<div className="grid gap-5 sm:grid-cols-2">
					<form.AppField name="validFrom">
						{(field) => <field.DatePickerField label="Valid from" />}
					</form.AppField>
					<form.AppField name="validUntil">
						{(field) => <field.DatePickerField label="Valid until" />}
					</form.AppField>
				</div>
				<form.AppField name="usageLimit">
					{(field) => (
						<field.TextField
							label="Usage limit (optional)"
							description="Leave empty for unlimited use."
							inputMode="numeric"
							className="text-right font-mono tabular-nums sm:max-w-40"
						/>
					)}
				</form.AppField>
				<form.AppField name="isActive">
					{(field) => (
						<field.SwitchField
							label="Active"
							description="Inactive vouchers cannot be used at payment."
						/>
					)}
				</form.AppField>
			</FormSection>
		</>
	)
}
