import { createContext, useContext, useMemo, useState } from 'react'

import { useClientTable, TextCell } from '@/components/data-table'
import { ResourceGrid } from '@/components/ikki'
import { TableToolbar } from '@/components/shared'
import { confirm } from '@/components/shared/confirm'
import { LoadingButton } from '@/components/shared/loading-button'
import { StatusBadge } from '@/components/shared/status-badge'

import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'

// Illustrative data and simulated outcomes: nothing here is saved.

interface Material {
	id: number
	code: string
	name: string
	category: string
	stock: string
	unit: string
	status: 'active' | 'inactive'
}

const NAMES = ['Arabica Beans', 'Whole Milk', 'Sugar', 'Vanilla Syrup', 'Paper Cup', 'Oat Milk']
const CATEGORIES = ['Raw Material', 'Dairy', 'Condiment', 'Packaging'] as const
const UNITS: Record<string, string> = {
	'Raw Material': 'kg',
	Dairy: 'L',
	Condiment: 'L',
	Packaging: 'pcs',
}

const INITIAL_ROWS: Material[] = Array.from({ length: 36 }, (_, index) => {
	const id = index + 1
	const category = CATEGORIES[id % CATEGORIES.length]!
	return {
		id,
		code: `MAT-${String(id).padStart(3, '0')}`,
		name: `${NAMES[(id + Math.floor(id / 4)) % NAMES.length]} ${id}`,
		category,
		stock: `${(id * 37) % 90}.500`,
		unit: UNITS[category]!,
		status: 'active',
	}
})

/** Simulated server rules. Permanent failures never succeed; transient ones succeed on retry. */
const isPermanentFailure = (id: number) => id % 11 === 0
const isTransientFailure = (id: number) => id % 6 === 0 && !isPermanentFailure(id)

interface FailedItem {
	id: number
	reason: string
	retryable: boolean
}
interface RunResult {
	attempted: number
	succeeded: number
	failed: FailedItem[]
}

interface Selection {
	mode: 'ids' | 'all'
	ids: ReadonlySet<number>
	/** Only meaningful in `all` mode: matching records the user unticked. */
	excluded: ReadonlySet<number>
}
const NO_SELECTION: Selection = { mode: 'ids', ids: new Set(), excluded: new Set() }

interface BulkContextValue {
	pageIds: readonly number[]
	isSelected: (id: number) => boolean
	toggleRow: (id: number) => void
	togglePage: () => void
	pageSelectedCount: number
}
const BulkContext = createContext<BulkContextValue | null>(null)
function useBulk() {
	const value = useContext(BulkContext)
	if (!value) throw new Error('BulkContext is missing')
	return value
}

function PageCheckbox() {
	const { pageIds, pageSelectedCount, togglePage } = useBulk()
	const all = pageIds.length > 0 && pageSelectedCount === pageIds.length
	return (
		<Checkbox
			aria-label="Select all rows on this page"
			checked={all}
			indeterminate={pageSelectedCount > 0 && !all}
			onCheckedChange={togglePage}
		/>
	)
}
function RowCheckbox({ id, label }: { id: number; label: string }) {
	const { isSelected, toggleRow } = useBulk()
	return (
		<Checkbox
			aria-label={`Select ${label}`}
			checked={isSelected(id)}
			onCheckedChange={() => toggleRow(id)}
		/>
	)
}

const COLUMNS = [
	{
		id: 'select',
		size: 40,
		header: () => <PageCheckbox />,
		cell: (ctx: { row: { original: Material } }) => (
			<RowCheckbox id={ctx.row.original.id} label={ctx.row.original.name} />
		),
	},
	{
		accessorKey: 'code' as const,
		header: 'Code',
		cell: (ctx: { getValue: () => unknown }) => <TextCell value={ctx.getValue() as string} mono />,
	},
	{
		accessorKey: 'name' as const,
		header: 'Name',
		cell: (ctx: { getValue: () => unknown }) => <TextCell value={ctx.getValue() as string} />,
	},
	{
		accessorKey: 'category' as const,
		header: 'Category',
		cell: (ctx: { getValue: () => unknown }) => <TextCell value={ctx.getValue() as string} />,
	},
	{
		accessorKey: 'status' as const,
		header: 'Status',
		cell: (ctx: { getValue: () => unknown }) => (
			<StatusBadge variant={ctx.getValue() === 'active' ? 'success' : 'outline'}>
				{ctx.getValue() === 'active' ? 'Active' : 'Inactive'}
			</StatusBadge>
		),
	},
]

const sleep = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms))

export function BulkActionsDemo() {
	const [rows, setRows] = useState(INITIAL_ROWS)
	const [search, setSearch] = useState('')
	const [category, setCategory] = useState<string | undefined>(undefined)
	const [selection, setSelection] = useState<Selection>(NO_SELECTION)
	const [notice, setNotice] = useState('')
	const [result, setResult] = useState<RunResult | null>(null)
	const [retrying, setRetrying] = useState(false)

	const matching = useMemo(() => {
		const needle = search.trim().toLowerCase()
		return rows.filter(
			(row) =>
				(!category || row.category === category) &&
				(!needle || `${row.code} ${row.name}`.toLowerCase().includes(needle)),
		)
	}, [rows, search, category])

	const { table } = useClientTable({
		data: matching,
		columns: COLUMNS,
		pageSize: 5,
		enableGlobalFilter: false,
	})
	const pageIds = table.getRowModel().rows.map((row) => row.original.id)

	const isSelected = (id: number) =>
		selection.mode === 'all' ? !selection.excluded.has(id) : selection.ids.has(id)
	const selectedCount =
		selection.mode === 'all' ? matching.length - selection.excluded.size : selection.ids.size
	const pageSelectedCount = pageIds.filter(isSelected).length
	const allPageSelected = pageIds.length > 0 && pageSelectedCount === pageIds.length

	function selectedIds(): number[] {
		return selection.mode === 'all'
			? matching.filter((row) => !selection.excluded.has(row.id)).map((row) => row.id)
			: [...selection.ids]
	}
	function toggleRow(id: number) {
		setResult(null)
		setSelection((current) => {
			const checked = current.mode === 'all' ? !current.excluded.has(id) : current.ids.has(id)
			if (current.mode === 'all') {
				const excluded = new Set(current.excluded)
				if (checked) excluded.add(id)
				else excluded.delete(id)
				return { ...current, excluded }
			}
			const ids = new Set(current.ids)
			if (checked) ids.delete(id)
			else ids.add(id)
			return { ...current, ids }
		})
	}
	function togglePage() {
		setResult(null)
		setSelection((current) => {
			const checkedNow = (id: number) =>
				current.mode === 'all' ? !current.excluded.has(id) : current.ids.has(id)
			const everyChecked = pageIds.every(checkedNow)
			if (current.mode === 'all') {
				const excluded = new Set(current.excluded)
				for (const id of pageIds) {
					if (everyChecked) excluded.add(id)
					else excluded.delete(id)
				}
				return { ...current, excluded }
			}
			const ids = new Set(current.ids)
			for (const id of pageIds) {
				if (everyChecked) ids.delete(id)
				else ids.add(id)
			}
			return { ...current, ids }
		})
	}
	/** A changed filter changes what "all matching" means, so the selection starts over. */
	function resetForFilterChange(message: string) {
		if (selectedCount > 0) setNotice(message)
		setSelection(NO_SELECTION)
		setResult(null)
		table.setPageIndex(0)
	}

	async function runDeactivate(ids: number[], attempt: 1 | 2): Promise<RunResult> {
		await sleep(900)
		const failed: FailedItem[] = []
		const done: number[] = []
		for (const id of ids) {
			if (isPermanentFailure(id)) {
				failed.push({ id, reason: 'Used by an open purchase order', retryable: false })
			} else if (attempt === 1 && isTransientFailure(id)) {
				failed.push({ id, reason: 'Request timed out', retryable: true })
			} else {
				done.push(id)
			}
		}
		setRows((current) =>
			current.map((row) => (done.includes(row.id) ? { ...row, status: 'inactive' } : row)),
		)
		return { attempted: ids.length, succeeded: done.length, failed }
	}

	async function deactivateSelected() {
		const ids = selectedIds()
		let outcome: RunResult | undefined
		const confirmed = await confirm({
			title: `Deactivate ${ids.length} ${ids.length === 1 ? 'material' : 'materials'}?`,
			description:
				`${scopeText()}. Inactive materials keep their history but cannot be added to new documents. ` +
				'Items that cannot be deactivated are reported afterwards.',
			confirmLabel: `Deactivate ${ids.length}`,
			variant: 'destructive',
			onConfirm: async () => {
				outcome = await runDeactivate(ids, 1)
			},
		})
		if (!confirmed || !outcome) return
		setResult(outcome)
		setNotice('')
		setSelection({
			mode: 'ids',
			ids: new Set(outcome.failed.map((item) => item.id)),
			excluded: new Set(),
		})
	}

	async function retryFailed() {
		if (!result) return
		const retryable = result.failed.filter((item) => item.retryable).map((item) => item.id)
		setRetrying(true)
		const outcome = await runDeactivate(retryable, 2)
		setRetrying(false)
		const stillFailed = [...result.failed.filter((item) => !item.retryable), ...outcome.failed]
		setResult({
			attempted: result.attempted,
			succeeded: result.succeeded + outcome.succeeded,
			failed: stillFailed,
		})
		setSelection({
			mode: 'ids',
			ids: new Set(stillFailed.map((item) => item.id)),
			excluded: new Set(),
		})
	}

	function scopeText() {
		if (selection.mode === 'all') {
			const except = selection.excluded.size
			return `All ${matching.length} matching records${except ? ` except ${except}` : ''}`
		}
		const onPage = pageSelectedCount
		const elsewhere = selectedCount - onPage
		return elsewhere > 0
			? `${onPage} on this page and ${elsewhere} on other pages`
			: `${onPage} on this page`
	}

	const showSelectAllMatching =
		selection.mode === 'ids' && allPageSelected && matching.length > pageIds.length
	const retryableCount = result?.failed.filter((item) => item.retryable).length ?? 0
	const byId = new Map(rows.map((row) => [row.id, row]))

	return (
		<div className="space-y-3">
			<BulkContext.Provider
				value={{ pageIds, isSelected, toggleRow, togglePage, pageSelectedCount }}
			>
				<ResourceGrid
					table={table}
					recordCount={matching.length}
					emptyMessage="No materials match your filters."
					toolbar={
						<div className="space-y-2">
							<TableToolbar
								searchValue={search}
								onSearchChange={(value) => {
									setSearch(value)
									resetForFilterChange('Selection cleared because the search changed.')
								}}
								searchPlaceholder="Search code or name..."
								filters={[
									{
										key: 'category',
										label: 'Category',
										value: category,
										onChange: (value) => {
											setCategory(Array.isArray(value) ? value[0] : value)
											resetForFilterChange('Selection cleared because the category filter changed.')
										},
										options: CATEGORIES.map((name) => ({ label: name, value: name })),
									},
								]}
							/>
							{selectedCount > 0 && (
								<div
									role="region"
									aria-label="Bulk actions"
									className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md border bg-muted/40 px-3 py-2"
								>
									<p aria-live="polite" className="text-xs">
										<span className="font-medium tabular-nums">{selectedCount} selected</span>
										<span className="text-muted-foreground"> · {scopeText()}</span>
									</p>
									{showSelectAllMatching && (
										<Button
											size="sm"
											variant="link"
											onClick={() =>
												setSelection({ mode: 'all', ids: new Set(), excluded: new Set() })
											}
										>
											Select all {matching.length} matching records
										</Button>
									)}
									<div className="ml-auto flex items-center gap-2">
										<Button size="sm" variant="ghost" onClick={() => setSelection(NO_SELECTION)}>
											Clear selection
										</Button>
										<Button size="sm" variant="destructive" onClick={deactivateSelected}>
											Deactivate {selectedCount}
										</Button>
									</div>
								</div>
							)}
						</div>
					}
				/>
			</BulkContext.Provider>
			<p role="status" className="min-h-4 text-xs text-muted-foreground">
				{notice}
			</p>
			{result && (
				<div
					role="region"
					aria-label="Bulk action result"
					className="space-y-2 rounded-lg border p-3"
				>
					<p className="text-sm font-medium">
						Deactivated {result.succeeded} of {result.attempted}.
						{result.failed.length > 0 ? ` ${result.failed.length} failed.` : ' No failures.'}
					</p>
					{result.failed.length > 0 && (
						<>
							<ul className="divide-y rounded-md border text-xs">
								{result.failed.map((item) => (
									<li key={item.id} className="flex flex-wrap items-center gap-2 px-3 py-1.5">
										<span className="font-mono">{byId.get(item.id)?.code}</span>
										<span>{byId.get(item.id)?.name}</span>
										<span className="text-muted-foreground">{item.reason}</span>
										<span className="ml-auto">
											<StatusBadge variant={item.retryable ? 'warning' : 'destructive'}>
												{item.retryable ? 'Can retry' : 'Needs action'}
											</StatusBadge>
										</span>
									</li>
								))}
							</ul>
							<div className="flex flex-wrap items-center gap-2">
								{retryableCount > 0 && (
									<LoadingButton
										size="sm"
										variant="outline"
										loading={retrying}
										onClick={retryFailed}
									>
										Retry {retryableCount} failed {retryableCount === 1 ? 'item' : 'items'}
									</LoadingButton>
								)}
								<Button size="sm" variant="ghost" onClick={() => setResult(null)}>
									Dismiss
								</Button>
								<p className="text-xs text-muted-foreground">
									The failed items stay selected. Items marked Needs action must be fixed first.
								</p>
							</div>
						</>
					)}
				</div>
			)}
			<p className="text-xs text-muted-foreground">
				Simulated: every sixth material times out once, every eleventh is blocked by an open
				purchase order.
			</p>
		</div>
	)
}
