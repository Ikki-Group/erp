import type { ReactNode } from 'react'

import type { TableFeatures } from '@tanstack/react-table'

import type { ResourceListModel } from '@/components/data-table/use-resource-list'
import { EmptyState } from '@/components/ikki/empty-state'
import { ResourceGrid, type ResourceGridTabs } from '@/components/ikki/resource-grid'

import { Button } from '@/components/ui/button'

import { InlineAlert } from './inline-alert'
import { PageShell } from './page-shell'

export interface EntityListEmptyState {
	title: string
	description?: string
	icon?: ReactNode
}

export interface EntityListPageProps<TFeatures extends TableFeatures, TData extends object> {
	title: string
	description?: string
	list: ResourceListModel<TFeatures, TData>
	/** Rendered once: in the record-empty state when the list has no records, otherwise in the header. */
	createAction?: ReactNode
	actions?: ReactNode
	emptyState?: EntityListEmptyState
	emptyMessage?: string
	/** Status tabs rendered above the toolbar inside the grid. */
	tabs?: ResourceGridTabs
	toolbar?: ReactNode
	onRowClick?: (row: TData) => void
	/** Rendered inside another page (a tab panel): title becomes an `h2`. */
	embedded?: boolean
	className?: string
}

/** Resource query states never remove the page's navigation, actions, or filters. */
export function EntityListPage<TFeatures extends TableFeatures, TData extends object>({
	title,
	description,
	list,
	createAction,
	actions,
	emptyState,
	emptyMessage,
	tabs,
	toolbar,
	onRowClick,
	embedded = false,
	className,
}: EntityListPageProps<TFeatures, TData>) {
	const showRecordEmpty = list.state === 'record-empty' && emptyState
	// One primary create action per page: the first-run empty state owns it when shown.
	const headerCreateAction = showRecordEmpty ? undefined : createAction
	return (
		<PageShell
			title={title}
			description={description}
			count={
				list.state === 'ready' || list.state === 'filtered-empty' ? list.recordCount : undefined
			}
			level={embedded ? 2 : 1}
			actions={
				actions || headerCreateAction ? (
					<>
						{actions}
						{headerCreateAction}
					</>
				) : undefined
			}
			className={className}
		>
			<div className="min-w-0 space-y-4" aria-busy={list.isRefreshing}>
				{list.state === 'refresh-error' && (
					<InlineAlert variant="error">
						<div className="flex flex-wrap items-center justify-between gap-3">
							<p>Could not reload this list. Showing the last results that loaded.</p>
							<Button size="sm" variant="outline" disabled={list.isRefreshing} onClick={list.retry}>
								Try again
							</Button>
						</div>
					</InlineAlert>
				)}
				{list.isRefreshing && (
					<p role="status" className="text-xs text-muted-foreground">
						Reloading…
					</p>
				)}
				{showRecordEmpty ? (
					<>
						{toolbar}
						<div className="rounded-lg border bg-card">
							<EmptyState {...emptyState} preset="first-run" action={createAction} />
						</div>
					</>
				) : (
					// An initial load error renders inside the grid so the status tabs and toolbar stay.
					<ResourceGrid
						table={list.table}
						recordCount={list.recordCount}
						isLoading={list.state === 'initial-loading'}
						isError={list.state === 'initial-error'}
						onRetry={list.retry}
						emptyMessage={emptyMessage}
						tabs={tabs}
						toolbar={toolbar}
						onRowClick={onRowClick}
					/>
				)}
			</div>
		</PageShell>
	)
}
