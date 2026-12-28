import type { ReactNode } from 'react'

import { cn } from 'cn'

import { PageHeader } from '@/components/ikki/page-header'

import { FormSection, type FormSectionProps } from './form-section'

export interface DetailPageProps {
	title: string
	description?: string
	/** Record count shown as a badge next to the title. */
	count?: number
	status?: ReactNode
	actions?: ReactNode
	children: ReactNode
	/** `readable` (default) caps the page for label-value content; `wide` is for full tables. */
	width?: 'readable' | 'wide'
	className?: string
}

export function DetailPage({
	title,
	description,
	count,
	status,
	actions,
	children,
	width = 'readable',
	className,
}: DetailPageProps) {
	return (
		<div className={cn('space-y-8', width === 'readable' && 'max-w-4xl', className)}>
			<div className="flex flex-col items-start justify-between gap-4 sm:flex-row">
				<PageHeader title={title} description={description} count={count} className="min-w-0" />
				<div className="flex max-w-full flex-wrap items-center gap-2 sm:shrink-0">
					{status}
					{actions}
				</div>
			</div>
			{children}
		</div>
	)
}

export type DetailSectionProps = FormSectionProps
/** A detail page section: the same title-left, content-right grammar as a form section. */
export function DetailSection(props: DetailSectionProps) {
	return <FormSection {...props} />
}
