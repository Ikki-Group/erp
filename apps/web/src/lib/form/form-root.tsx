import { useEffect } from 'react'
import type { ReactNode } from 'react'

import { useStore } from '@tanstack/react-form'
import type { AnyFormApi } from '@tanstack/react-form'

import { useDialogBusy } from './dialog-busy.ts'
export interface FormRootProps {
	form: AnyFormApi
	children: ReactNode
	className?: string
}
/**
 * `<form>` wrapper that wires `onSubmit` to `form.handleSubmit()`. Use this
 * inside a `FormDialog` body (or anywhere a form isn't already inside
 * `FormPage`, which wires this itself) so a native Enter-to-submit and a
 * `<FormDialogFooter type="submit">` button both work without each call
 * site re-writing the same `preventDefault`/`stopPropagation` dance.
 *
 * Inside a `FormDialog` it also reports the in-flight submit, which keeps the dialog
 * from closing on Escape or a backdrop click until the request settles.
 */
export function FormRoot({ form, children, className }: FormRootProps) {
	const setBusy = useDialogBusy()
	const isSubmitting = useStore(form.store, (state) => state.isSubmitting)
	useEffect(() => {
		setBusy(isSubmitting)
		return () => setBusy(false)
	}, [isSubmitting, setBusy])
	return (
		<form
			className={className}
			onSubmit={(e) => {
				e.preventDefault()
				e.stopPropagation()
				void form.handleSubmit()
			}}
		>
			{children}
		</form>
	)
}
