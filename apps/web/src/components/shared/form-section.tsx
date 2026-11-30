import type { ReactNode } from 'react'

import { CircleCheckIcon } from 'lucide-react'

import { cn } from '@/lib/utils'

import { DataCard } from './data-card'
import type { DataCardProps } from './data-card'

export type FormSectionProps = Omit<DataCardProps, 'noPadding'>

/** A titled group of fields on a full-page form. Same card family as dashboard `DataCard`s. */
export function FormSection({ children, ...props }: FormSectionProps) {
	return (
		<DataCard {...props} noPadding>
			<div className="grid gap-5 p-4 sm:p-5">{children}</div>
		</DataCard>
	)
}

export interface FormAsideProps {
	icon?: ReactNode
	title: string
	description?: string
	/** Short do-this guidance, one sentence each. */
	tips?: string[]
	className?: string
}

/** Guidance column for `FormPage`'s `aside` slot. Hidden below `lg`, so it must never hold required information. */
export function FormAside({ icon, title, description, tips, className }: FormAsideProps) {
	return (
		<div className={cn('space-y-5', className)}>
			<div className="rounded-lg border bg-primary/5 p-4">
				{icon && <div className="mb-3 text-primary [&_svg]:size-5">{icon}</div>}
				<h2 className="font-heading text-sm font-semibold tracking-tight">{title}</h2>
				{description && (
					<p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{description}</p>
				)}
			</div>
			{tips && tips.length > 0 && (
				<ul className="space-y-3 px-1">
					{tips.map((tip) => (
						<li key={tip} className="flex gap-2.5 text-xs leading-relaxed text-muted-foreground">
							<CircleCheckIcon className="mt-0.5 size-4 shrink-0 text-primary" />
							{tip}
						</li>
					))}
				</ul>
			)}
		</div>
	)
}
