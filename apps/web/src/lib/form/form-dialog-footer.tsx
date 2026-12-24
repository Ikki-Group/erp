import { Button } from '@/components/ui/button'
import { DialogFooter } from '@/components/ui/dialog'
import { Spinner } from '@/components/ui/spinner'

import { useFormContext } from './contexts.ts'

export interface FormDialogFooterProps {
	onCancel: () => void
	submitLabel?: string
	cancelLabel?: string
}

/**
 * Standard Cancel/Submit footer for a form rendered inside `FormDialog`.
 * Reads submitting state off the form context, so callers never wire
 * `disabled`/`loading` by hand. Submit stays enabled while invalid so the user
 * sees the errors (docs/web/08-form-design.md, Rule 3); only an in-flight
 * request disables it. Pair with a form built on `useEntityForm`.
 *
 * Renders `DialogFooter` (the tinted band + divider from
 * `components/ui/dialog.tsx`) so forms rendered via the `content` render-prop
 * get the same footer treatment as `FormDialog`'s own legacy footer.
 */
export function FormDialogFooter({
	onCancel,
	submitLabel = 'Save changes',
	cancelLabel = 'Cancel',
}: FormDialogFooterProps) {
	const form = useFormContext()

	return (
		<form.Subscribe selector={(state) => state.isSubmitting}>
			{(isSubmitting) => (
				<DialogFooter>
					<Button type="button" variant="outline" onClick={onCancel} disabled={isSubmitting}>
						{cancelLabel}
					</Button>
					<Button type="submit" disabled={isSubmitting}>
						{isSubmitting && <Spinner className="size-3.5" />}
						{submitLabel}
					</Button>
				</DialogFooter>
			)}
		</form.Subscribe>
	)
}
