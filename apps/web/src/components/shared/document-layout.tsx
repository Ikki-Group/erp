import type { ReactNode } from 'react'

import { cn } from 'cn'

/**
 * Transaction document: the editable body beside a summary that stays in view on
 * desktop (and drops below the body on phones). Used by goods receipts first; transfers
 * and stock counts follow the same shape.
 */
export function DocumentLayout({
	body,
	summary,
	className,
}: {
	body: ReactNode
	summary: ReactNode
	className?: string
}) {
	return (
		<div className={cn('grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]', className)}>
			<div className="min-w-0 space-y-6">{body}</div>
			{summary}
		</div>
	)
}

export function DocumentSection({
	id,
	title,
	children,
}: {
	id: string
	title: string
	children: ReactNode
}) {
	return (
		<section aria-labelledby={id} className="space-y-3">
			<h2 id={id} className="font-heading text-sm font-semibold tracking-tight">
				{title}
			</h2>
			{children}
		</section>
	)
}

/** The summary card: facts first, the total large, then the actions. */
export function DocumentSummary({
	facts,
	total,
	totalLabel = 'Total value',
	hint,
	children,
	actions,
}: {
	facts: readonly { label: string; value: ReactNode }[]
	/** Formatted amount, or `undefined` while it cannot be computed yet. */
	total: string | undefined
	totalLabel?: string
	hint?: ReactNode
	children?: ReactNode
	actions: ReactNode
}) {
	return (
		<aside
			aria-label="Summary"
			className="space-y-4 rounded-xl bg-card p-4 ring-1 ring-foreground/10 lg:sticky lg:top-4"
		>
			<h2 className="font-heading text-sm font-semibold tracking-tight">Summary</h2>
			<dl className="space-y-3 text-sm">
				{facts.map((fact) => (
					<div key={fact.label}>
						<dt className="text-xs text-muted-foreground">{fact.label}</dt>
						<dd className="font-medium tabular-nums">{fact.value}</dd>
					</div>
				))}
				<div>
					<dt className="text-xs text-muted-foreground">{totalLabel}</dt>
					<dd className="font-heading text-2xl font-semibold tracking-tight whitespace-nowrap tabular-nums">
						{total === undefined ? '—' : `Rp ${total}`}
					</dd>
					{hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
				</div>
			</dl>
			{children}
			<div className="flex flex-col gap-2">{actions}</div>
		</aside>
	)
}
