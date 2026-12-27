import { useState } from 'react'

import { toDisplayCurrency } from '@/lib/currency'

import { PageHeader } from '@/components/ikki'
import {
	DocumentLayout,
	DocumentSection,
	DocumentSummary,
} from '@/components/shared/document-layout'
import { LoadingButton } from '@/components/shared/loading-button'
import { StatusBadge } from '@/components/shared/status-badge'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from '@/components/ui/table'

import { calculateReceivingAmounts } from '@/features/inventory/receiving-amounts.ts'

// Illustrative document. Same layout parts and the same exact-decimal total as the product editor.

const SUPPLIERS = ['PT Sumber Jaya', 'CV Makmur Sentosa']
interface Line {
	material: string
	unit: string
	qty: string
	unitCost: string
}
const START: Line[] = [
	{ material: 'Coffee Beans (Arabica)', unit: 'kg', qty: '20', unitCost: '165000' },
	{ material: 'Whole Milk 1L', unit: 'L', qty: '48', unitCost: '18500' },
]

export function ReceiptDocumentDemo() {
	const [supplier, setSupplier] = useState(SUPPLIERS[0]!)
	const [lines, setLines] = useState(START)
	const [saved, setSaved] = useState(false)
	const [confirmed, setConfirmed] = useState(false)
	const amounts = calculateReceivingAmounts(lines)
	const set = (index: number, key: 'qty' | 'unitCost', value: string) => {
		setSaved(false)
		setLines((current) =>
			current.map((line, i) => (i === index ? { ...line, [key]: value } : line)),
		)
	}
	return (
		<div className="space-y-6 rounded-xl border bg-background p-4 sm:p-6">
			<PageHeader
				title={saved ? 'Goods receipt GR-0114' : 'New goods receipt'}
				description="Receiving at Kedai Kopi Nusantara. Saved as a draft: stock changes only when you confirm it."
				actions={
					saved ? (
						<StatusBadge variant={confirmed ? 'success' : 'warning'}>
							{confirmed ? 'Confirmed' : 'Draft'}
						</StatusBadge>
					) : undefined
				}
			/>
			<DocumentLayout
				body={
					<>
						<DocumentSection id="demo-supplier" title="Supplier">
							<NativeSelect
								aria-label="Supplier"
								className="w-full max-w-sm"
								value={supplier}
								onChange={(event) => setSupplier(event.target.value)}
							>
								{SUPPLIERS.map((name) => (
									<NativeSelectOption key={name} value={name}>
										{name}
									</NativeSelectOption>
								))}
							</NativeSelect>
						</DocumentSection>
						<DocumentSection id="demo-items" title="Items">
							<div className="overflow-x-auto rounded-lg border">
								<Table>
									<TableHeader>
										<TableRow>
											<TableHead>Material</TableHead>
											<TableHead className="w-28 text-right">Quantity</TableHead>
											<TableHead className="w-36 text-right">Unit cost</TableHead>
											<TableHead className="w-36 text-right">Subtotal</TableHead>
										</TableRow>
									</TableHeader>
									<TableBody>
										{lines.map((line, index) => (
											<TableRow key={line.material}>
												<TableCell className="font-medium">{line.material}</TableCell>
												<TableCell>
													<div className="flex items-center justify-end gap-1.5">
														<Input
															inputMode="decimal"
															aria-label={`Quantity of ${line.material} in ${line.unit}`}
															value={line.qty}
															disabled={confirmed}
															onChange={(event) => set(index, 'qty', event.target.value)}
															className="w-16 text-right font-mono tabular-nums"
														/>
														<span className="text-xs text-muted-foreground">{line.unit}</span>
													</div>
												</TableCell>
												<TableCell>
													<Input
														inputMode="numeric"
														aria-label={`Unit cost of ${line.material}`}
														value={line.unitCost}
														disabled={confirmed}
														onChange={(event) => set(index, 'unitCost', event.target.value)}
														className="text-right font-mono tabular-nums"
													/>
												</TableCell>
												<TableCell className="text-right font-mono tabular-nums">
													{amounts.subtotals[index] === undefined
														? '—'
														: toDisplayCurrency(amounts.subtotals[index])}
												</TableCell>
											</TableRow>
										))}
									</TableBody>
								</Table>
							</div>
						</DocumentSection>
					</>
				}
				summary={
					<DocumentSummary
						facts={[
							{ label: 'Supplier', value: supplier },
							{ label: 'Items', value: lines.length },
						]}
						total={amounts.total === undefined ? undefined : toDisplayCurrency(amounts.total)}
						hint={
							amounts.total === undefined
								? 'Shown once every item has a quantity and unit cost.'
								: saved && !confirmed
									? `Confirming adds ${lines.length} items to Kedai Kopi Nusantara stock and locks this receipt.`
									: undefined
						}
						actions={
							confirmed ? (
								<p className="text-xs text-muted-foreground">Confirmed. Stock was updated.</p>
							) : saved ? (
								<>
									<LoadingButton onClick={() => setConfirmed(true)}>Confirm receipt</LoadingButton>
									<Button variant="ghost" onClick={() => setSaved(false)}>
										Keep editing
									</Button>
								</>
							) : (
								<Button disabled={amounts.total === undefined} onClick={() => setSaved(true)}>
									Save draft receipt
								</Button>
							)
						}
					/>
				}
			/>
		</div>
	)
}
