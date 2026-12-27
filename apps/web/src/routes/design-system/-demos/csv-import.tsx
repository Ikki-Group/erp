import { useState } from 'react'

import { cn } from 'cn'
import { DownloadIcon } from 'lucide-react'

import { StatusFlow } from '@/components/ikki'
import { FileUpload, type FileUploadItem } from '@/components/shared'
import { LoadingButton } from '@/components/shared/loading-button'
import { StatusBadge } from '@/components/shared/status-badge'

import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Switch } from '@/components/ui/switch'
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from '@/components/ui/table'

// Illustrative data and simulated outcomes. The file you pick is parsed in the browser
// and never uploaded; the import itself is simulated.

const SAMPLE_NAME = 'materials-sample.csv'
const SAMPLE_CSV = `SKU,Item name,UoM,Reorder level
MAT-001,Coffee Beans (Arabica),kg,15
MAT-010,Oat Milk 1L,L,12.5
MAT-011,Cocoa Powder,kg,5
MAT-012,Paper Cup 8oz,pcs,500
MAT-012,Paper Cup 8oz (copy),pcs,500
MAT-013,,kg,2
MAT-014,Brown Sugar,sack,3
MAT-015,Caramel Syrup,L,-1
MAT-004,Whole Milk 1L,L,20
MAT-016,"Salt, fine",kg,1.5
MAT-017,Matcha Powder,kg,abc
MAT-018,=SUM(1+1),box,1
`

const EXISTING_CODES = new Set(['MAT-001', 'MAT-004', 'MAT-009'])
const UNITS = new Set(['kg', 'g', 'L', 'ml', 'pcs'])
const MAX_BYTES = 1024 * 1024

const FIELDS = [
	{ key: 'code', label: 'Material code', required: true, aliases: ['code', 'sku', 'kode'] },
	{ key: 'name', label: 'Name', required: true, aliases: ['name', 'item name', 'nama'] },
	{ key: 'unit', label: 'Unit', required: true, aliases: ['unit', 'uom', 'satuan'] },
	{
		key: 'minStock',
		label: 'Minimum stock',
		required: false,
		aliases: ['min stock', 'minimum stock', 'reorder level', 'min'],
	},
] as const
type FieldKey = (typeof FIELDS)[number]['key']
type Mapping = Record<FieldKey, number | null>

/** Minimal RFC 4180 parser: quoted fields, doubled quotes, CRLF, trailing blank line. */
export function parseCsv(text: string): string[][] {
	const rows: string[][] = []
	let row: string[] = []
	let cell = ''
	let quoted = false
	for (let i = 0; i < text.length; i++) {
		const char = text[i]!
		if (quoted) {
			if (char === '"' && text[i + 1] === '"') {
				cell += '"'
				i++
			} else if (char === '"') quoted = false
			else cell += char
		} else if (char === '"') quoted = true
		else if (char === ',') {
			row.push(cell)
			cell = ''
		} else if (char === '\n' || char === '\r') {
			if (char === '\r' && text[i + 1] === '\n') i++
			row.push(cell)
			rows.push(row)
			row = []
			cell = ''
		} else cell += char
	}
	if (cell !== '' || row.length > 0) {
		row.push(cell)
		rows.push(row)
	}
	return rows.filter((r) => r.some((value) => value.trim() !== ''))
}

/** Quote a cell, and neutralise spreadsheet formulas (CSV injection) in the report. */
export function csvCell(value: string): string {
	const safe = /^[=+@\t\r]|^-(?!\d)/u.test(value) ? `'${value}` : value
	return /[",\n\r]/u.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe
}

type RowStatus = 'create' | 'update' | 'skip' | 'error'
interface ReviewRow {
	line: number
	raw: string[]
	values: Record<FieldKey, string>
	status: RowStatus
	messages: string[]
}
type DuplicatePolicy = 'skip' | 'update'

function autoMap(headers: string[]): Mapping {
	const mapping = { code: null, name: null, unit: null, minStock: null } as Mapping
	for (const field of FIELDS) {
		const index = headers.findIndex((header) =>
			field.aliases.some((alias) => alias === header.trim().toLowerCase()),
		)
		mapping[field.key] = index >= 0 ? index : null
	}
	return mapping
}

function buildReview(rows: string[][], mapping: Mapping, policy: DuplicatePolicy): ReviewRow[] {
	const firstSeen = new Map<string, number>()
	return rows.slice(1).map((raw, index) => {
		const line = index + 2
		const pick = (key: FieldKey) => (mapping[key] === null ? '' : (raw[mapping[key]] ?? '').trim())
		const values = {
			code: pick('code'),
			name: pick('name'),
			unit: pick('unit'),
			minStock: pick('minStock'),
		}
		const messages: string[] = []
		if (!values.code) messages.push('Material code is required.')
		else if (!/^[A-Z]{3}-\d{3,}$/u.test(values.code)) messages.push('Code must look like MAT-001.')
		if (!values.name) messages.push('Name is required.')
		else if (values.name.length > 80) messages.push('Name is longer than 80 characters.')
		if (!values.unit) messages.push('Unit is required.')
		else if (!UNITS.has(values.unit))
			messages.push(`Unit "${values.unit}" is not one of kg, g, L, ml, pcs.`)
		if (values.minStock && !/^\d{1,7}(\.\d{1,3})?$/u.test(values.minStock)) {
			messages.push('Minimum stock must be a number of zero or more with up to 3 decimals.')
		}
		const earlier = values.code ? firstSeen.get(values.code) : undefined
		if (earlier !== undefined) messages.push(`Duplicate of line ${earlier} in this file.`)
		else if (values.code) firstSeen.set(values.code, line)
		if (messages.length > 0) return { line, raw, values, status: 'error', messages }
		if (EXISTING_CODES.has(values.code)) {
			return policy === 'update'
				? { line, raw, values, status: 'update', messages: ['Already exists: will be updated.'] }
				: { line, raw, values, status: 'skip', messages: ['Already exists: skipped.'] }
		}
		return { line, raw, values, status: 'create', messages: [] }
	})
}

const STATUS_BADGE: Record<
	RowStatus,
	{ label: string; variant: 'success' | 'info' | 'warning' | 'destructive' }
> = {
	create: { label: 'New', variant: 'success' },
	update: { label: 'Update', variant: 'info' },
	skip: { label: 'Skipped', variant: 'warning' },
	error: { label: 'Error', variant: 'destructive' },
}

function downloadErrorReport(headers: string[], rows: ReviewRow[]) {
	const lines = [['Line', 'Status', 'Problem', ...headers].map(csvCell).join(',')]
	for (const row of rows) {
		lines.push(
			[String(row.line), STATUS_BADGE[row.status].label, row.messages.join(' '), ...row.raw]
				.map(csvCell)
				.join(','),
		)
	}
	const url = URL.createObjectURL(
		new Blob([`${lines.join('\r\n')}\r\n`], { type: 'text/csv;charset=utf-8' }),
	)
	const link = document.createElement('a')
	link.href = url
	link.download = 'material-import-errors.csv'
	link.click()
	URL.revokeObjectURL(url)
}

const STEPS = [
	{ value: 'upload', label: 'Upload' },
	{ value: 'map', label: 'Map columns' },
	{ value: 'review', label: 'Review' },
	{ value: 'done', label: 'Done' },
] as const
type Step = (typeof STEPS)[number]['value']

export function CsvImportDemo() {
	const [step, setStep] = useState<Step>('upload')
	const [items, setItems] = useState<FileUploadItem[]>([])
	const [rows, setRows] = useState<string[][]>([])
	const [mapping, setMapping] = useState<Mapping>({
		code: null,
		name: null,
		unit: null,
		minStock: null,
	})
	const [mappingError, setMappingError] = useState('')
	const [policy, setPolicy] = useState<DuplicatePolicy>('skip')
	const [onlyProblems, setOnlyProblems] = useState(true)
	const [importing, setImporting] = useState(false)
	const [message, setMessage] = useState('')

	const headers = rows[0] ?? []
	const review = step === 'review' || step === 'done' ? buildReview(rows, mapping, policy) : []
	const counts = { create: 0, update: 0, skip: 0, error: 0 }
	for (const row of review) counts[row.status]++
	const importable = counts.create + counts.update
	const shown = onlyProblems
		? review.filter((row) => row.status === 'error' || row.status === 'skip')
		: review

	function load(name: string, size: number, text: string) {
		const parsed = parseCsv(text)
		if (parsed.length < 2) {
			setItems([{ id: name, name, size, error: 'The file has no data rows.' }])
			return
		}
		setItems([{ id: name, name, size }])
		setRows(parsed)
		setMapping(autoMap(parsed[0] ?? []))
		setMappingError('')
		setMessage('')
		setStep('map')
	}
	async function onFiles(files: File[]) {
		const file = files[0]
		if (!file) return
		if (!file.name.toLowerCase().endsWith('.csv')) {
			setItems([
				{
					id: file.name,
					name: file.name,
					size: file.size,
					error: 'Only .csv files are supported.',
				},
			])
			return
		}
		if (file.size > MAX_BYTES) {
			setItems([
				{ id: file.name, name: file.name, size: file.size, error: 'The file is larger than 1 MB.' },
			])
			return
		}
		load(file.name, file.size, await file.text())
	}
	function reset() {
		setStep('upload')
		setItems([])
		setRows([])
		setMessage('')
	}
	function continueFromMapping() {
		const missing = FIELDS.filter((field) => field.required && mapping[field.key] === null)
		const used = FIELDS.map((field) => mapping[field.key]).filter((value) => value !== null)
		if (missing.length > 0) {
			setMappingError(`Map a column for ${missing.map((field) => field.label).join(', ')}.`)
		} else if (new Set(used).size !== used.length) {
			setMappingError('Each column can be used for one field only.')
		} else {
			setMappingError('')
			setStep('review')
		}
	}
	async function runImport() {
		setImporting(true)
		await new Promise((resolve) => window.setTimeout(resolve, 1000))
		setImporting(false)
		setMessage(
			`Imported ${importable} materials (${counts.create} new, ${counts.update} updated). ${counts.skip} skipped, ${counts.error} rejected.`,
		)
		setStep('done')
	}

	return (
		<div className="max-w-3xl space-y-4">
			<StatusFlow label="Import progress" steps={STEPS} current={step} />

			{step === 'upload' && (
				<div className="space-y-3">
					<FileUpload
						items={items}
						multiple={false}
						accept=".csv,text/csv"
						description="CSV up to 1 MB. The first row must be the column headers."
						onFilesSelected={onFiles}
						onRemove={() => setItems([])}
					/>
					<div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
						<span>No file handy?</span>
						<Button
							size="sm"
							variant="outline"
							onClick={() => load(SAMPLE_NAME, SAMPLE_CSV.length, SAMPLE_CSV)}
						>
							Use sample file
						</Button>
					</div>
				</div>
			)}

			{step === 'map' && (
				<div className="space-y-4">
					<p className="text-sm">
						<span className="font-medium">{items[0]?.name}</span>
						<span className="text-muted-foreground"> · {rows.length - 1} data rows</span>
					</p>
					<div className="space-y-2">
						{FIELDS.map((field) => (
							<div key={field.key} className="grid items-center gap-2 sm:grid-cols-[10rem_1fr_1fr]">
								<Label htmlFor={`map-${field.key}`}>
									{field.label}
									{field.required && <span aria-hidden="true"> *</span>}
								</Label>
								<NativeSelect
									className="w-full"
									id={`map-${field.key}`}
									aria-required={field.required}
									value={mapping[field.key] === null ? '' : String(mapping[field.key])}
									onChange={(event) =>
										setMapping((current) => ({
											...current,
											[field.key]: event.target.value === '' ? null : Number(event.target.value),
										}))
									}
								>
									<NativeSelectOption value="">
										{field.required ? 'Choose a column' : 'Do not import'}
									</NativeSelectOption>
									{headers.map((header, index) => (
										<NativeSelectOption key={`${header}-${index}`} value={String(index)}>
											{header}
										</NativeSelectOption>
									))}
								</NativeSelect>
								<p className="truncate text-xs text-muted-foreground">
									{mapping[field.key] === null
										? ''
										: `e.g. ${rows[1]?.[mapping[field.key]!] ?? ''}`}
								</p>
							</div>
						))}
					</div>
					<fieldset className="space-y-2">
						<legend className="text-xs font-medium">When a material code already exists</legend>
						<RadioGroup
							value={policy}
							onValueChange={(value) => setPolicy(value as DuplicatePolicy)}
						>
							<label className="flex items-center gap-2 text-sm">
								<RadioGroupItem value="skip" />
								Skip it and keep the current record
							</label>
							<label className="flex items-center gap-2 text-sm">
								<RadioGroupItem value="update" />
								Update the current record with the file values
							</label>
						</RadioGroup>
						<p className="text-xs text-muted-foreground">
							Repeated codes inside the file are always flagged: the first line wins.
						</p>
					</fieldset>
					{mappingError && (
						<p role="alert" className="text-xs text-destructive">
							{mappingError}
						</p>
					)}
					<div className="flex gap-2">
						<Button variant="outline" onClick={reset}>
							Choose another file
						</Button>
						<Button onClick={continueFromMapping}>Review rows</Button>
					</div>
				</div>
			)}

			{(step === 'review' || step === 'done') && (
				<div className="space-y-3">
					<div className="flex flex-wrap items-center gap-2" role="status">
						<StatusBadge variant="success">{counts.create} new</StatusBadge>
						<StatusBadge variant="info">{counts.update} updated</StatusBadge>
						<StatusBadge variant="warning">{counts.skip} skipped</StatusBadge>
						<StatusBadge variant="destructive">{counts.error} errors</StatusBadge>
					</div>
					{step === 'review' && (
						<label className="flex items-center gap-2 text-xs">
							<Switch checked={onlyProblems} onCheckedChange={setOnlyProblems} />
							Show only rows with errors or skipped
						</label>
					)}
					<div className="max-h-80 overflow-auto rounded-lg border">
						<Table>
							<caption className="sr-only">Import preview with a result for each row</caption>
							<TableHeader>
								<TableRow>
									<TableHead className="w-14 text-right">Line</TableHead>
									<TableHead>Code</TableHead>
									<TableHead>Name</TableHead>
									<TableHead>Unit</TableHead>
									<TableHead className="text-right">Min stock</TableHead>
									<TableHead>Result</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{shown.length === 0 && (
									<TableRow>
										<TableCell colSpan={6} className="text-center text-muted-foreground">
											No rows need attention.
										</TableCell>
									</TableRow>
								)}
								{shown.map((row) => (
									<TableRow key={row.line}>
										<TableCell className="text-right font-mono tabular-nums">{row.line}</TableCell>
										<TableCell className="font-mono">{row.values.code || '—'}</TableCell>
										<TableCell className={cn(!row.values.name && 'text-muted-foreground')}>
											{row.values.name || '—'}
										</TableCell>
										<TableCell>{row.values.unit || '—'}</TableCell>
										<TableCell className="text-right font-mono tabular-nums">
											{row.values.minStock || '—'}
										</TableCell>
										<TableCell>
											<StatusBadge variant={STATUS_BADGE[row.status].variant}>
												{STATUS_BADGE[row.status].label}
											</StatusBadge>
											{row.messages.length > 0 && (
												<p className="mt-1 text-xs text-muted-foreground">
													{row.messages.join(' ')}
												</p>
											)}
										</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
					</div>
					<div className="flex flex-wrap items-center gap-2">
						{step === 'review' && (
							<>
								<Button variant="outline" onClick={() => setStep('map')}>
									Back to mapping
								</Button>
								<LoadingButton loading={importing} disabled={importable === 0} onClick={runImport}>
									Import {importable} {importable === 1 ? 'row' : 'rows'}
								</LoadingButton>
							</>
						)}
						{step === 'done' && <Button onClick={reset}>Import another file</Button>}
						<Button
							variant="outline"
							disabled={counts.error + counts.skip === 0}
							onClick={() =>
								downloadErrorReport(
									headers,
									review.filter((row) => row.status === 'error' || row.status === 'skip'),
								)
							}
						>
							<DownloadIcon />
							Download error report
						</Button>
					</div>
					{step === 'review' && counts.error > 0 && (
						<p className="text-xs text-muted-foreground">
							Rows with errors are left out. Fix them in the file and import again, or download the
							report to see each problem.
						</p>
					)}
					{message && (
						<p role="status" className="text-sm font-medium">
							{message}
						</p>
					)}
				</div>
			)}
		</div>
	)
}
