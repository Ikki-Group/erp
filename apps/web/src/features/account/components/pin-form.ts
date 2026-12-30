import { z } from 'zod'

import { isApiError } from '@/lib/api/errors.ts'
import { useAppForm } from '@/lib/form/app-form.ts'
import type { EntityForm } from '@/lib/form/use-entity-form.ts'

import { toast } from '@/components/ui/toast'

import { pinChange } from '../api.ts'

export interface PinFormValues {
	currentPassword: string
	pin: string
	confirmPin: string
}

export const EMPTY_PIN_VALUES: PinFormValues = {
	currentPassword: '',
	pin: '',
	confirmPin: '',
}

export const PinFormSchema = z
	.object({
		currentPassword: z.string().min(1, 'Enter your account password'),
		pin: z.string().regex(/^[0-9]{6}$/u, 'Enter exactly 6 digits'),
		confirmPin: z.string(),
	})
	.refine((values) => values.pin === values.confirmPin, {
		path: ['confirmPin'],
		message: 'PINs do not match',
	})

export type PinForm = EntityForm<PinFormValues>

export function usePinForm({ hadPin }: { hadPin: boolean }): PinForm {
	return useAppForm({
		defaultValues: EMPTY_PIN_VALUES,
		validators: { onChange: PinFormSchema, onSubmit: PinFormSchema } as never,
		onSubmit: async ({ value, formApi }) => {
			try {
				await pinChange.fetch({ currentPassword: value.currentPassword, pin: value.pin })
				toast.add({ title: hadPin ? 'PIN changed.' : 'PIN set.', type: 'success' })
				formApi.reset(EMPTY_PIN_VALUES)
			} catch (error) {
				if (isApiError(error) && error.code === 'INVALID_CURRENT_PASSWORD') {
					formApi.setErrorMap({
						onSubmit: { fields: { currentPassword: 'Account password is incorrect' } },
					})
					return
				}
				const message = isApiError(error)
					? error.friendlyMessage
					: error instanceof Error
						? error.message
						: 'Something unexpected happened.'
				formApi.setErrorMap({ onSubmit: { form: message, fields: {} } })
			}
		},
	}) as PinForm
}
