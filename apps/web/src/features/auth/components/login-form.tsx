import { useStore } from '@tanstack/react-form'
import { useNavigate } from '@tanstack/react-router'

import { ArrowRightIcon, LoaderIcon } from 'lucide-react'

import { isApiError } from '@/lib/api/errors.ts'
import { useAppForm } from '@/lib/form/app-form.ts'
import { FormRoot } from '@/lib/form/form-root.tsx'

import { Button } from '@/components/ui/button'

import { LoginDto } from '../dto/index.ts'
import { useAuth } from '@/providers/auth-provider.tsx'

/** Username/password form. On success navigates to `redirectTo` (default `/`). */
export function LoginForm({ redirectTo }: { redirectTo?: string }) {
	const navigate = useNavigate()
	const { login } = useAuth()
	const form = useAppForm({
		defaultValues: { username: '', password: '' },
		validators: { onSubmit: LoginDto } as never,
		onSubmit: async ({ value, formApi }) => {
			try {
				await login(value)
				await navigate({ to: redirectTo || '/', replace: true })
			} catch (error) {
				const message = isApiError(error)
					? error.friendlyMessage
					: 'Terjadi kesalahan yang tidak terduga.'
				formApi.setErrorMap({ onSubmit: { form: message, fields: {} } })
			}
		},
	})
	const isSubmitting = useStore(form.store, (state) => state.isSubmitting)

	return (
		<FormRoot form={form} className="space-y-5">
			<form.AppForm>
				<form.FormError />
			</form.AppForm>
			<form.AppField name="username">
				{(field) => (
					<field.TextField
						label="Nama pengguna"
						autoComplete="username"
						placeholder="Masukkan nama pengguna"
						disabled={isSubmitting}
					/>
				)}
			</form.AppField>
			<form.AppField name="password">
				{(field) => (
					<field.TextField
						label="Kata sandi"
						type="password"
						autoComplete="current-password"
						placeholder="Masukkan kata sandi"
						disabled={isSubmitting}
					/>
				)}
			</form.AppField>
			<Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
				{isSubmitting ? (
					<LoaderIcon aria-hidden="true" className="animate-spin" />
				) : (
					<ArrowRightIcon aria-hidden="true" />
				)}
				{isSubmitting ? 'Memproses...' : 'Masuk ke ruang kerja'}
			</Button>
		</FormRoot>
	)
}
