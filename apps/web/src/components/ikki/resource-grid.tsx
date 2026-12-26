import type { ReactNode } from 'react'

import type { Table, TableFeatures } from '@tanstack/react-table'

import { cn } from 'cn'

import {
	DataGrid,
	type DataGridLayoutProps,
	type DataGridTableInstance,
} from '@/components/reui/data-grid/data-grid'
import { DataGridPagination } from '@/components/reui/data-grid/data-grid-pagination'
import { DataGridTable } from '@/components/reui/data-grid/data-grid-table'
import { PageError } from '@/components/shared/page-error'

import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'

import { EmptyState } from './empty-state'

/** Status tabs above the toolbar. They only switch a filter, so no panels render. */
export interface ResourceGridTabs {
	value: string
	onValueChange: (value: string) => void
	items: readonly { value: string; label: string }[]
	/** Accessible name of the tab list. */
	label: string
}

/** The filter value for a status tab: `'all'` clears the filter. */
export function tabFilterValue<T extends string>(value: string): T | undefined {
	return value === 'all' ? undefined : (value as T)
}
const COMPACT_LAYOUT = {
	headerSticky: true,
	headerBackground: true,
	rowBorder: true,
	cellBorder: false,
	stripped: false,
	dense: true,
	width: 'fixed' as const,
}

interface ResourceGridProps<TFeatures extends TableFeatures, TData extends object> {
	table: Table<TFeatures, TData>
	recordCount?: number
	isLoading?: boolean
	emptyMessage?: string
	onRowClick?: (row: TData) => void
	showPagination?: boolean
	tabs?: ResourceGridTabs
	toolbar?: ReactNode
	className?: string
	/** Shows an error row in place of the body — header/toolbar/pagination stay put, same as the empty state. */
	isError?: boolean
	errorTitle?: string
	errorMessage?: string
	onRetry?: () => void
	/** Override individual tableLayout options (merged with the compact defaults) */
	tableLayout?: Partial<DataGridLayoutProps<any>['tableLayout']>
}

export function ResourceGrid<TFeatures extends TableFeatures, TData extends object>({
	table,
	recordCount = 0,
	isLoading = false,
	emptyMessage = 'No data found.',
	onRowClick,
	showPagination = true,
	tabs,
	toolbar,
	className,
	isError = false,
	errorTitle,
	errorMessage,
	onRetry,
	tableLayout,
}: ResourceGridProps<TFeatures, TData>) {
	const layoutProps: DataGridLayoutProps<TData> = {
		recordCount,
		isLoading,
		emptyMessage: <EmptyState preset="no-results" title={emptyMessage} />,
		onRowClick,
		loadingMode: 'skeleton',
		tableLayout: { ...COMPACT_LAYOUT, ...tableLayout },
	}

	return (
		<div className={cn('space-y-4', className)}>
			<div
				data-slot="resource-grid"
				className={cn(
					'min-w-0 max-w-full overflow-hidden rounded-lg border bg-card',
					'**:data-[slot=data-grid-pagination]:border-t',
					'**:data-[slot=data-grid-pagination]:px-3 **:data-[slot=data-grid-pagination]:py-2',
					// Pinned identifier and actions columns stay in view while the row scrolls sideways.
					'**:data-[pinned=start]:sticky **:data-[pinned=start]:start-0 **:data-[pinned=start]:z-10',
					'**:data-[pinned=end]:sticky **:data-[pinned=end]:end-0 **:data-[pinned=end]:z-10',
					'[&_td[data-pinned]]:bg-card [&_tr:hover>td[data-pinned]]:bg-[color-mix(in_oklab,var(--accent)_35%,var(--card))]',
				)}
			>
				<DataGrid
					{...layoutProps}
					table={table as unknown as DataGridTableInstance<TData>}
					tableClassNames={{
						bodyRow:
							'group transition-colors hover:bg-accent/35 data-[state=selected]:bg-accent/55',
					}}
				>
					{tabs && (
						<Tabs
							value={tabs.value}
							onValueChange={(value) => tabs.onValueChange(String(value))}
							className="border-b px-3 pt-2"
						>
							{/* Scrolls sideways on phones instead of clipping the last tabs. */}
							<TabsList
								variant="line"
								aria-label={tabs.label}
								className="max-w-full justify-start overflow-x-auto overflow-y-hidden"
							>
								{tabs.items.map((item) => (
									<TabsTrigger key={item.value} value={item.value} className="flex-none">
										{item.label}
									</TabsTrigger>
								))}
							</TabsList>
						</Tabs>
					)}
					{toolbar && <div className="border-b px-3 py-2">{toolbar}</div>}
					{isError ? (
						<PageError title={errorTitle} message={errorMessage} onRetry={onRetry} />
					) : (
						<>
							<div
								data-slot="data-table-scroll"
								role="region"
								aria-label="Scrollable table"
								tabIndex={0}
								className="data-table-horizontal-scroll min-w-0 max-w-full touch-pan-x overscroll-x-contain overflow-x-scroll overflow-y-hidden"
							>
								<DataGridTable />
							</div>
							{showPagination && <DataGridPagination />}
						</>
					)}
				</DataGrid>
			</div>
		</div>
	)
}
