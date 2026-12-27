import { useRef, useState, type KeyboardEvent } from 'react'

import { cn } from 'cn'

import { LoadingButton } from '@/components/shared/loading-button'
import { StatusBadge } from '@/components/shared/status-badge'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from '@/components/ui/table'

// Illustrative data and simulated outcomes. Quantities are decimal strings, compared as
// thousandths in bigint so nothing goes through a JS number.

interface CountRow {
	id: number
	material: string
	unit: 'kg' | 'L' | 'pcs'
	/** System quantity, decimal string. */
	system: string
}

const ROWS: CountRow[] = [
	{ id: 1, material: 'Coffee Beans (Arabica)', unit: 'kg', system: '24.000' },
	{ id: 2, material: 'Whole Milk 1L', unit: 'L', system: '48.000' },
	{ id: 3, material: 'Sugar 1kg', unit: 'kg', system: '32.000' },
	{ id: 4, material: 'Paper Cup 8oz', unit: 'pcs', system: '1200' },
	{ id: 5, material: 'Vanilla Syrup', unit: 'L', system: '6.500' },
]
/** The simulated server rejects this row while the switch is on. */
const LOCKED_ROW_ID = 2
const LOCKED_REASON = 'Stock is locked by open transfer TRF-0042.'

type ParsedQty = { ok: true; milli: bigint } | { ok: false; message: string }

function parseQty(raw: string, unit: CountRow['unit']): ParsedQty {
	const value = raw.trim()
	if (value === '') return { ok: false, message: 'Enter the counted quantity.' }
	if (value.startsWith('-')) return { ok: false, message: 'Quantity cannot be negative.' }
	const pattern = unit === 'pcs' ? /^\d{1,7}$/u : /^\d{1,7}(\.\d{1,3})?$/u
	if (!pattern.test(value)) {
		return {
			ok: false,
			message:
				unit === 'pcs'
					? 'Pieces must be a whole number, for example 1200.'
					: 'Use digits with a dot and up to 3 decimals, for example 12.5.',
		}
	}
	const [whole = '0', fraction = ''] = value.split('.')
	return { ok: true, milli: BigInt(whole) * 1000n + BigInt(fraction.padEnd(3, '0')) }
}

function formatMilli(milli: bigint, unit: CountRow['unit'], signed = false): string {
	const negative = milli < 0n
	const abs = negative ? -milli : milli
	const whole = (abs / 1000n).toString()
	const fraction = (abs % 1000n).toString().padStart(3, '0')
	const body = unit === 'pcs' ? whole : `${whole}.${fraction}`
	if (negative) return `-${body}`
	return signed && abs > 0n ? `+${body}` : body
}

type RowState = 'idle' | 'saved' | 'failed'

export function StockCountDemo() {
	const [counted, setCounted] = useState<Record<number, string>>({
		1: '22.000',
		2: '48.000',
		3: '35.000',
		4: '',
		5: '6.500',
	})
	const [saved, setSaved] = useState<Record<number, string | undefined>>({})
	const [touched, setTouched] = useState<ReadonlySet<number>>(new Set())
	const [rowState, setRowState] = useState<Record<number, RowState>>({})
	const [rowError, setRowError] = useState<Record<number, string | undefined>>({})
	const [saving, setSaving] = useState(false)
	const [serverRejects, setServerRejects] = useState(true)
	const [summary, setSummary] = useState('')
	const inputs = useRef<Record<number, HTMLInputElement | null>>({})

	const errorFor = (row: CountRow): string | undefined => {
		const parsed = parseQty(counted[row.id] ?? '', row.unit)
		return parsed.ok ? undefined : parsed.message
	}
	const isDirty = (row: CountRow) => (counted[row.id] ?? '') !== (saved[row.id] ?? '')

	function focusRow(index: number) {
		const row = ROWS[index]
		if (row) inputs.current[row.id]?.focus()
	}
	function onKeyDown(event: KeyboardEvent<HTMLInputElement>, index: number, row: CountRow) {
		if (event.key === 'ArrowDown' || event.key === 'Enter') {
			event.preventDefault()
			focusRow(index + 1)
		} else if (event.key === 'ArrowUp') {
			event.preventDefault()
			focusRow(index - 1)
		} else if (event.key === 'Escape') {
			// Revert this cell to its last saved value (empty before the first save).
			setCounted((current) => ({ ...current, [row.id]: saved[row.id] ?? '' }))
		}
	}

	async function save(targets: CountRow[]) {
		setTouched((current) => new Set([...current, ...targets.map((row) => row.id)]))
		const invalid = targets.filter((row) => errorFor(row))
		const valid = targets.filter((row) => !errorFor(row))
		if (valid.length === 0) {
			setSummary(
				`${invalid.length} ${invalid.length === 1 ? 'row needs' : 'rows need'} a valid quantity. Nothing was saved.`,
			)
			if (invalid[0]) inputs.current[invalid[0].id]?.focus()
			return
		}
		setSaving(true)
		await new Promise((resolve) => window.setTimeout(resolve, 800))
		const nextState: Record<number, RowState> = {}
		const nextError: Record<number, string | undefined> = {}
		const nextSaved: Record<number, string | undefined> = {}
		for (const row of valid) {
			if (serverRejects && row.id === LOCKED_ROW_ID) {
				nextState[row.id] = 'failed'
				nextError[row.id] = LOCKED_REASON
			} else {
				nextState[row.id] = 'saved'
				nextError[row.id] = undefined
				nextSaved[row.id] = counted[row.id]
			}
		}
		setRowState((current) => ({ ...current, ...nextState }))
		setRowError((current) => ({ ...current, ...nextError }))
		setSaved((current) => ({ ...current, ...nextSaved }))
		setSaving(false)
		const failedCount = Object.values(nextState).filter((state) => state === 'failed').length
		const savedCount = valid.length - failedCount
		setSummary(
			`${savedCount} saved, ${failedCount} failed, ${invalid.length} skipped for invalid values. Entered values are kept.`,
		)
		const firstBad = invalid[0] ?? valid.find((row) => nextState[row.id] === 'failed')
		if (firstBad) inputs.current[firstBad.id]?.focus()
	}

	const dirtyRows = ROWS.filter(isDirty)

	return (
		<div className="max-w-3xl space-y-3">
			<label className="flex items-center gap-2 text-xs">
				<Switch checked={serverRejects} onCheckedChange={setServerRejects} />
				Simulate the server rejecting Whole Milk 1L (locked by an open transfer)
			</label>
			<div className="overflow-x-auto rounded-lg border">
				<Table>
					<caption className="sr-only">
						Stock count entry. Use the arrow keys or Enter to move between counted quantities,
						Escape to revert a value.
					</caption>
					<TableHeader>
						<TableRow>
							<TableHead>Material</TableHead>
							<TableHead className="text-right">System qty</TableHead>
							<TableHead className="w-44 text-right">Counted qty</TableHead>
							<TableHead className="text-right">Variance</TableHead>
							<TableHead className="w-24">Save</TableHead>
						</TableRow>
					</TableHeader>
					<TableBody>
						{ROWS.map((row, index) => {
							const parsed = parseQty(counted[row.id] ?? '', row.unit)
							const systemMilli = parseQty(row.system, row.unit)
							const showError = touched.has(row.id) && !parsed.ok
							const message = showError && !parsed.ok ? parsed.message : rowError[row.id]
							const variance =
								parsed.ok && systemMilli.ok ? parsed.milli - systemMilli.milli : undefined
							const errorId = `count-error-${row.id}`
							return (
								<TableRow key={row.id} className={cn(message && 'bg-destructive/5')}>
									<TableCell className="font-medium">{row.material}</TableCell>
									<TableCell className="text-right font-mono tabular-nums">
										{systemMilli.ok ? formatMilli(systemMilli.milli, row.unit) : row.system}{' '}
										<span className="font-sans text-muted-foreground">{row.unit}</span>
									</TableCell>
									<TableCell className="align-top">
										<div className="flex items-center justify-end gap-1.5">
											<Input
												ref={(element) => {
													inputs.current[row.id] = element
												}}
												inputMode="decimal"
												autoComplete="off"
												aria-label={`Counted quantity for ${row.material} in ${row.unit}`}
												aria-invalid={Boolean(message)}
												aria-describedby={message ? errorId : undefined}
												value={counted[row.id] ?? ''}
												onChange={(event) => {
													setCounted((current) => ({ ...current, [row.id]: event.target.value }))
													setRowState((current) => ({ ...current, [row.id]: 'idle' }))
													setRowError((current) => ({ ...current, [row.id]: undefined }))
												}}
												onBlur={() => {
													if ((counted[row.id] ?? '') !== '')
														setTouched((current) => new Set([...current, row.id]))
												}}
												onKeyDown={(event) => onKeyDown(event, index, row)}
												className="w-24 text-right font-mono tabular-nums"
											/>
											<span className="w-7 text-xs text-muted-foreground">{row.unit}</span>
										</div>
										{message && (
											<p id={errorId} className="mt-1 text-right text-xs text-destructive">
												{message}
											</p>
										)}
									</TableCell>
									<TableCell
										className={cn(
											'text-right font-mono tabular-nums',
											variance === undefined && 'text-muted-foreground',
											variance !== undefined && variance > 0n && 'text-success-foreground',
											variance !== undefined && variance < 0n && 'text-destructive',
										)}
									>
										{variance === undefined ? (
											'—'
										) : (
											<>
												{formatMilli(variance, row.unit, true)}{' '}
												<span className="font-sans text-muted-foreground">{row.unit}</span>
											</>
										)}
									</TableCell>
									<TableCell className="align-top">
										{rowState[row.id] === 'failed' ? (
											<Button
												size="sm"
												variant="outline"
												disabled={saving}
												onClick={() => save([row])}
											>
												Retry
											</Button>
										) : rowState[row.id] === 'saved' && !isDirty(row) ? (
											<StatusBadge variant="success">Saved</StatusBadge>
										) : isDirty(row) ? (
											<StatusBadge variant="warning">Unsaved</StatusBadge>
										) : (
											<span className="text-xs text-muted-foreground">Not counted</span>
										)}
									</TableCell>
								</TableRow>
							)
						})}
					</TableBody>
				</Table>
			</div>
			<div className="flex flex-wrap items-center gap-3">
				<LoadingButton
					loading={saving}
					disabled={dirtyRows.length === 0}
					onClick={() => save(dirtyRows)}
				>
					Save {dirtyRows.length} {dirtyRows.length === 1 ? 'change' : 'changes'}
				</LoadingButton>
				<p role="status" className="text-xs text-muted-foreground">
					{summary || 'Edit a counted quantity, then save. Variance = counted − system.'}
				</p>
			</div>
		</div>
	)
}
