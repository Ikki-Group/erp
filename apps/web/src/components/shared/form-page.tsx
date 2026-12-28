import type { ReactNode } from 'react'

import { useStore } from '@tanstack/react-form'
import type { AnyFormApi } from '@tanstack/react-form'
import { useRouter } from '@tanstack/react-router'

import { cn } from 'cn'

import { PageHeader } from '@/components/ikki/page-header'
import { LoadingButton } from '@/components/shared/loading-button'

import { Button } from '@/components/ui/button'

export interface FormPageProps {
	title: string
	description?: string
	/** The form instance driving this page — submitting state is read from it automatically. */
	form: AnyFormApi
	/** Extra actions rendered next to the primary submit button (e.g. "Delete"). */
	actions?: ReactNode
	/** The form body: `FormSection`s, each owning its own spacing and divider. */
	children: ReactNode
	onCancel?: () => void
	submitLabel?: string
	cancelLabel?: string
	/** Renders the form as a read-only detail page without a submit action. */
	readOnly?: boolean
	/** `2` only when the page is embedded in another page (catalog demos), so that page keeps one `h1`. */
	level?: 1 | 2
	className?: string
}

/** Low-level full-page form layout. Use EntityEditorPage for entity editing with context, errors, and navigation protection. */
export function FormPage({
	title,
	description,
	form,
	actions,
	children,
	onCancel,
	submitLabel = 'Save changes',
	cancelLabel = 'Cancel',
	readOnly = false,
	level,
	className,
}: FormPageProps) {
	const router = useRouter()
	const isSubmitting = useStore(form.store, (state) => state.isSubmitting)

	const handleCancel = () => {
		if (onCancel) {
			onCancel()
			return
		}
		router.history.back()
	}

	return (
		<div className={cn('max-w-4xl space-y-8', className)}>
			<PageHeader title={title} description={description} level={level} />
			<form
				onSubmit={(e) => {
					e.preventDefault()
					e.stopPropagation()
					void form.handleSubmit()
				}}
				className="min-w-0"
			>
				{children}
				{/* Read-only pages have no footer: the breadcrumb is the way back.
				    Negative bottom offset cancels <main>'s padding (p-4 sm:p-6) so the bar sits flush with the viewport edge. */}
				{(!readOnly || actions) && (
					<div className="sticky -bottom-4 z-10 flex flex-wrap items-center justify-end gap-2 border-t bg-background py-4 max-sm:*:flex-1 sm:-bottom-6 sm:pb-6">
						{actions}
						{!readOnly && (
							<>
								<Button
									type="button"
									variant="outline"
									onClick={handleCancel}
									disabled={isSubmitting}
								>
									{cancelLabel}
								</Button>
								<LoadingButton type="submit" loading={isSubmitting}>
									{submitLabel}
								</LoadingButton>
							</>
						)}
					</div>
				)}
			</form>
		</div>
	)
}
