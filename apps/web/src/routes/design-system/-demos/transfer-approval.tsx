import { useId, useState } from 'react'

import { RecordSheet, StatusFlow } from '@/components/ikki'
import { AuditTrail, DetailList, StatusBadge } from '@/components/shared'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Textarea } from '@/components/ui/textarea'

import type { AuditLogDto } from '@/features/audit/dto/index.ts'

// Illustrative data and simulated outcomes: nothing here is saved.

type Role = 'requester' | 'approver' | 'warehouse'
type Phase = 'submitted' | 'rejected' | 'approved' | 'shipped' | 'received'

const PEOPLE: Record<Role, { id: number; name: string; title: string }> = {
	requester: { id: 1, name: 'Budi Santoso', title: 'Outlet Kemang staff' },
	approver: { id: 2, name: 'Siti Rahma', title: 'Operations manager' },
	warehouse: { id: 3, name: 'Dewi Lestari', title: 'Warehouse Pusat staff' },
}
const AVAILABLE_AT_SOURCE = '40.000'
const FLOW = [
	{ value: 'submitted', label: 'Submitted' },
	{ value: 'approved', label: 'Approved' },
	{ value: 'shipped', label: 'Shipped' },
	{ value: 'received', label: 'Received' },
] as const

const PHASE_BADGE: Record<
	Phase,
	{ label: string; variant: 'info' | 'destructive' | 'success' | 'warning' }
> = {
	submitted: { label: 'Awaiting approval', variant: 'warning' },
	rejected: { label: 'Rejected', variant: 'destructive' },
	approved: { label: 'Approved', variant: 'info' },
	shipped: { label: 'In transit', variant: 'info' },
	received: { label: 'Received', variant: 'success' },
}
/** Who must act next, per phase. */
const NEXT_ACTOR: Record<Phase, Role | null> = {
	submitted: 'approver',
	rejected: 'requester',
	approved: 'warehouse',
	shipped: 'requester',
	received: null,
}

const isDecimal = (value: string) => /^\d{1,6}(\.\d{1,3})?$/u.test(value.trim())
/** Compares two decimal strings without a JS number. */
function exceeds(quantity: string, limit: string): boolean {
	const toMilli = (value: string) => {
		const [whole = '0', fraction = ''] = value.trim().split('.')
		return BigInt(whole) * 1000n + BigInt(fraction.padEnd(3, '0'))
	}
	return toMilli(quantity) > toMilli(limit)
}

interface Unavailable {
	reason: string
}

export function TransferApprovalDemo() {
	const [base] = useState(() => Date.now())
	const [open, setOpen] = useState(false)
	const [role, setRole] = useState<Role>('approver')
	const [phase, setPhase] = useState<Phase>('submitted')
	const [revision, setRevision] = useState(1)
	const [quantity, setQuantity] = useState('50.000')
	const [panel, setPanel] = useState<'none' | 'reject' | 'resubmit'>('none')
	const [reason, setReason] = useState('')
	const [newQuantity, setNewQuantity] = useState('')
	const [formError, setFormError] = useState('')
	const [history, setHistory] = useState<AuditLogDto[]>(() => [
		entry(
			2,
			'submit',
			'requester',
			'Submitted revision 1: 50.000 kg Coffee Beans (Arabica)',
			base - 20 * 60_000,
		),
		entry(
			1,
			'create',
			'requester',
			'Created transfer TRF-0057 to Outlet Kemang',
			base - 45 * 60_000,
		),
	])
	const formId = useId()

	function entry(
		id: number,
		action: string,
		actor: Role,
		summary: string,
		at: number,
	): AuditLogDto {
		return {
			id,
			timestamp: new Date(at),
			userId: PEOPLE[actor].id,
			userName: PEOPLE[actor].name,
			locationId: 1,
			module: 'inventory',
			entity: 'transfer',
			entityId: 57,
			action,
			summary,
		}
	}
	function record(action: string, actor: Role, summary: string) {
		setHistory((current) => [
			entry(current.length + 1, action, actor, summary, Date.now()),
			...current,
		])
	}
	function reset() {
		setRole('approver')
		setPhase('submitted')
		setRevision(1)
		setQuantity('50.000')
		setPanel('none')
		setReason('')
		setNewQuantity('')
		setFormError('')
		setHistory([
			entry(
				2,
				'submit',
				'requester',
				'Submitted revision 1: 50.000 kg Coffee Beans (Arabica)',
				Date.now() - 20 * 60_000,
			),
			entry(
				1,
				'create',
				'requester',
				'Created transfer TRF-0057 to Outlet Kemang',
				Date.now() - 45 * 60_000,
			),
		])
	}

	const nextActor = NEXT_ACTOR[phase]
	const actingAs = PEOPLE[role]
	const wrongRole = (verb: string, needed: Role): Unavailable | null =>
		role === needed
			? null
			: {
					reason: `Only ${PEOPLE[needed].title} can ${verb}. You are acting as ${actingAs.name} (${actingAs.title}).`,
				}
	const stockShort = exceeds(quantity, AVAILABLE_AT_SOURCE)

	function approve() {
		setPhase('approved')
		record('approve', 'approver', `Approved revision ${revision}: ${quantity} kg`)
	}
	function submitReject() {
		if (reason.trim().length < 10) {
			setFormError('Give the requester a reason of at least 10 characters.')
			return
		}
		setPhase('rejected')
		record('reject', 'approver', `Rejected revision ${revision}: "${reason.trim()}"`)
		setPanel('none')
		setReason('')
		setFormError('')
	}
	function submitResubmit() {
		if (!isDecimal(newQuantity)) {
			setFormError('Enter a quantity in kg with up to 3 decimals, for example 30.')
			return
		}
		if (reason.trim().length < 10) {
			setFormError('Describe what changed, at least 10 characters.')
			return
		}
		const next = revision + 1
		const [whole = '0', fraction = ''] = newQuantity.trim().split('.')
		const normalized = `${whole}.${fraction.padEnd(3, '0')}`
		record(
			'resubmit',
			'requester',
			`Resubmitted as revision ${next} (quantity ${quantity} → ${normalized} kg): "${reason.trim()}"`,
		)
		setQuantity(normalized)
		setRevision(next)
		setPhase('submitted')
		setPanel('none')
		setReason('')
		setNewQuantity('')
		setFormError('')
	}

	const actions: {
		key: string
		label: string
		variant: 'default' | 'outline' | 'destructive'
		unavailable: Unavailable | null
		run: () => void
	}[] = []
	if (phase === 'submitted') {
		actions.push(
			{
				key: 'approve',
				label: 'Approve',
				variant: 'default',
				unavailable:
					wrongRole('approve transfers', 'approver') ??
					(stockShort
						? {
								reason: `Gudang Pusat has ${AVAILABLE_AT_SOURCE} kg available but ${quantity} kg is requested. Reject it so the requester can reduce the quantity.`,
							}
						: null),
				run: approve,
			},
			{
				key: 'reject',
				label: 'Reject…',
				variant: 'destructive',
				unavailable: wrongRole('reject transfers', 'approver'),
				run: () => {
					setPanel('reject')
					setFormError('')
					if (stockShort)
						setReason(`Requested ${quantity} kg but only ${AVAILABLE_AT_SOURCE} kg is available.`)
				},
			},
		)
	} else if (phase === 'rejected') {
		actions.push({
			key: 'resubmit',
			label: 'Edit and resubmit…',
			variant: 'default',
			unavailable: wrongRole('resubmit a rejected transfer', 'requester'),
			run: () => {
				setPanel('resubmit')
				setFormError('')
				setReason('')
				setNewQuantity('')
			},
		})
	} else if (phase === 'approved') {
		actions.push({
			key: 'ship',
			label: 'Mark as shipped',
			variant: 'default',
			unavailable: wrongRole('ship transfers', 'warehouse'),
			run: () => {
				setPhase('shipped')
				record('ship', 'warehouse', `Shipped ${quantity} kg from Gudang Pusat`)
			},
		})
	} else if (phase === 'shipped') {
		actions.push({
			key: 'receive',
			label: 'Confirm receipt',
			variant: 'default',
			unavailable: wrongRole('confirm receipt at the outlet', 'requester'),
			run: () => {
				setPhase('received')
				record('receive', 'requester', `Received ${quantity} kg at Outlet Kemang`)
			},
		})
	}

	const flowCurrent = phase === 'rejected' ? 'submitted' : phase

	return (
		<div className="space-y-3">
			<div className="flex flex-wrap items-center gap-2">
				<Button variant="outline" onClick={() => setOpen(true)}>
					Open transfer TRF-0057
				</Button>
				<Button variant="ghost" onClick={reset}>
					Reset demo
				</Button>
				<span className="text-xs text-muted-foreground">
					Currently {PHASE_BADGE[phase].label.toLowerCase()}, revision {revision}.
				</span>
			</div>
			<RecordSheet
				open={open}
				onOpenChange={setOpen}
				title="TRF-0057"
				description="Gudang Pusat to Outlet Kemang"
				status={
					<StatusBadge variant={PHASE_BADGE[phase].variant}>{PHASE_BADGE[phase].label}</StatusBadge>
				}
				tabs={[
					{
						id: 'details',
						label: 'Details',
						content: (
							<DetailList
								items={[
									{ label: 'Material', value: 'Coffee Beans (Arabica)' },
									{ label: 'Quantity', value: `${quantity} kg` },
									{ label: 'Available at source', value: `${AVAILABLE_AT_SOURCE} kg` },
									{ label: 'Revision', value: String(revision) },
									{ label: 'Requested by', value: PEOPLE.requester.name },
									{ label: 'Approver', value: PEOPLE.approver.name },
								]}
							/>
						),
					},
					{
						id: 'history',
						label: `History (${history.length})`,
						content: <AuditTrail entries={history} />,
					},
				]}
				footer={
					<Button variant="outline" onClick={() => setOpen(false)}>
						Close
					</Button>
				}
			>
				<div className="space-y-4">
					<div className="overflow-x-auto pb-1">
						<StatusFlow label="Stock transfer approval" steps={FLOW} current={flowCurrent} />
					</div>
					{phase === 'rejected' && (
						<p
							role="status"
							className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs"
						>
							Returned to the requester. The flow restarts at Submitted once the transfer is
							resubmitted.
						</p>
					)}
					<div className="grid gap-3 rounded-lg border p-3 sm:grid-cols-2">
						<div>
							<p className="text-xs font-medium text-muted-foreground">Next action by</p>
							<p className="text-sm">
								{nextActor
									? `${PEOPLE[nextActor].name}, ${PEOPLE[nextActor].title}`
									: 'No further action. The transfer is complete.'}
							</p>
						</div>
						<div>
							<Label htmlFor={`${formId}-role`} className="text-xs text-muted-foreground">
								Acting as (demo)
							</Label>
							<NativeSelect
								className="mt-1 w-full"
								id={`${formId}-role`}
								value={role}
								onChange={(event) => {
									setRole(event.target.value as Role)
									setPanel('none')
									setFormError('')
								}}
							>
								{(Object.keys(PEOPLE) as Role[]).map((key) => (
									<NativeSelectOption key={key} value={key}>
										{PEOPLE[key].name} · {PEOPLE[key].title}
									</NativeSelectOption>
								))}
							</NativeSelect>
						</div>
					</div>

					{actions.length > 0 && (
						<div className="space-y-2" role="group" aria-label="Available actions">
							<div className="flex flex-wrap gap-2">
								{actions.map((action) => (
									<Button
										key={action.key}
										variant={action.variant}
										disabled={Boolean(action.unavailable)}
										focusableWhenDisabled
										aria-describedby={
											action.unavailable ? `${formId}-${action.key}-why` : undefined
										}
										className="data-disabled:cursor-not-allowed data-disabled:opacity-60"
										onClick={action.run}
									>
										{action.label}
									</Button>
								))}
							</div>
							{actions.map(
								(action) =>
									action.unavailable && (
										<p
											key={action.key}
											id={`${formId}-${action.key}-why`}
											className="text-xs text-muted-foreground"
										>
											<span className="font-medium text-foreground">
												{action.label.replace('…', '')} is unavailable.
											</span>{' '}
											{action.unavailable.reason}
										</p>
									),
							)}
						</div>
					)}

					{panel !== 'none' && (
						<div className="space-y-3 rounded-lg border p-3">
							<p className="text-sm font-medium">
								{panel === 'reject' ? 'Reject this transfer' : 'Edit and resubmit'}
							</p>
							{panel === 'resubmit' && (
								<div className="space-y-1.5">
									<Label htmlFor={`${formId}-qty`}>New quantity (kg)</Label>
									<Input
										id={`${formId}-qty`}
										inputMode="decimal"
										className="w-32"
										value={newQuantity}
										placeholder="30"
										onChange={(event) => setNewQuantity(event.target.value)}
									/>
								</div>
							)}
							<div className="space-y-1.5">
								<Label htmlFor={`${formId}-reason`}>
									{panel === 'reject' ? 'Reason (shown to the requester)' : 'What changed'}
								</Label>
								<Textarea
									id={`${formId}-reason`}
									value={reason}
									aria-invalid={Boolean(formError)}
									aria-describedby={formError ? `${formId}-error` : undefined}
									onChange={(event) => setReason(event.target.value)}
								/>
							</div>
							{formError && (
								<p id={`${formId}-error`} role="alert" className="text-xs text-destructive">
									{formError}
								</p>
							)}
							<div className="flex gap-2">
								<Button variant="outline" onClick={() => setPanel('none')}>
									Cancel
								</Button>
								<Button
									variant={panel === 'reject' ? 'destructive' : 'default'}
									onClick={panel === 'reject' ? submitReject : submitResubmit}
								>
									{panel === 'reject' ? 'Reject transfer' : 'Resubmit for approval'}
								</Button>
							</div>
						</div>
					)}
				</div>
			</RecordSheet>
		</div>
	)
}
