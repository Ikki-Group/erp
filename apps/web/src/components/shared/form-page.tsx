import type { ReactNode } from 'react'

import { useStore } from '@tanstack/react-form'
import type { AnyFormApi } from '@tanstack/react-form'
import { useRouter } from '@tanstack/react-router'

import { ArrowLeftIcon } from 'lucide-react'

import { cn } from '@/lib/utils'

import { LoadingButton } from '@/components/shared/loading-button'

import { Button } from '@/components/ui/button'

export interface FormPageProps {
	title: string
	description?: string
	/** The form instance driving this page — submitting state is read from it automatically. */
	form: AnyFormApi
	/** Extra actions rendered next to the primary submit button (e.g. "Delete"). */
	actions?: ReactNode
	/** The form body — field groups, sections, whatever the entity needs. */
	children: ReactNode
	onCancel?: () => void
	submitLabel?: string
	cancelLabel?: string
	/** Renders the form as a read-only detail page without a submit action. */
	readOnly?: boolean
	/** Guidance column beside the form on `lg+` (use `FormAside`). Widens the page. */
	aside?: ReactNode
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
	aside,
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

	const body = (
		<form
			onSubmit={(e) => {
				e.preventDefault()
				e.stopPropagation()
				void form.handleSubmit()
			}}
			className="min-w-0 space-y-6"
		>
			{children}

			{/* Read-only pages have no footer: the top "Back" is the only way out.
			    Negative bottom offset cancels <main>'s padding (p-4 sm:p-6) so the bar sits flush with the viewport edge. */}
			{(!readOnly || actions) && (
				<div className="sticky -bottom-4 z-10 flex flex-wrap items-center justify-end gap-2 border-t bg-background pt-4 pb-4 max-sm:*:flex-1 sm:-bottom-6 sm:pb-6">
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
	)

	return (
		<div className={cn('mx-auto space-y-6 pb-20', aside ? 'max-w-5xl' : 'max-w-2xl', className)}>
			<div className="space-y-1">
				<Button variant="ghost" size="sm" className="-ml-2 gap-1.5" onClick={handleCancel}>
					<ArrowLeftIcon />
					Back
				</Button>
				<h1 className="font-heading text-lg font-semibold tracking-tight">{title}</h1>
				{description && <p className="text-xs text-muted-foreground">{description}</p>}
			</div>

			{aside ? (
				<div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_16rem] lg:items-start">
					{body}
					<aside className="hidden lg:sticky lg:top-0 lg:block">{aside}</aside>
				</div>
			) : (
				body
			)}
		</div>
	)
}
