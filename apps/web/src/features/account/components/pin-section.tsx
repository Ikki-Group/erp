import { FormError } from '@/lib/form/form-error.tsx'
import { FormRoot } from '@/lib/form/form-root.tsx'

import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'

import { usePinForm } from './pin-form.ts'

export function PinSection({ hasPin }: { hasPin: boolean }) {
	const form = usePinForm({ hadPin: hasPin })

	return (
		<form.AppForm>
			<FormRoot form={form} className="grid gap-4">
				<p className="text-sm text-muted-foreground">
					{hasPin ? 'A PIN is set. Enter a new one to change it.' : 'No PIN set yet.'}
				</p>
				<form.AppField name="currentPassword">
					{(field) => (
						<field.TextField
							label="Account password"
							type="password"
							autoComplete="current-password"
						/>
					)}
				</form.AppField>
				<form.AppField name="pin">
					{(field) => (
						<field.TextField
							label={hasPin ? 'New PIN' : 'PIN'}
							type="password"
							inputMode="numeric"
							autoComplete="off"
							description="6 digits."
							wrapperClassName="max-w-48"
						/>
					)}
				</form.AppField>
				<form.AppField name="confirmPin">
					{(field) => (
						<field.TextField
							label="Confirm PIN"
							type="password"
							inputMode="numeric"
							autoComplete="off"
							wrapperClassName="max-w-48"
						/>
					)}
				</form.AppField>
				<FormError />
				<div className="flex justify-end">
					<form.Subscribe selector={(state) => state.isSubmitting}>
						{(isSubmitting) => (
							<Button type="submit" disabled={isSubmitting}>
								{isSubmitting && <Spinner className="size-3.5" />}
								{hasPin ? 'Change PIN' : 'Set PIN'}
							</Button>
						)}
					</form.Subscribe>
				</div>
			</FormRoot>
		</form.AppForm>
	)
}
