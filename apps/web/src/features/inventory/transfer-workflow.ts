import type { WorkflowActionOptions } from '@/components/shared/workflow-action'

import type { TransferDetailDto, TransferDto, TransferLineDto } from './dto/index.ts'

interface DecimalQty {
	units: bigint
	scale: number
}

function parseQty(value: string, label: string): DecimalQty {
	const canonical = value.trim()
	if (!/^\d+(\.\d+)?$/u.test(canonical))
		throw new Error(`${label} quantity is not valid: "${value}".`)
	const [whole, fraction = ''] = canonical.split('.')
	return { units: BigInt(`${whole}${fraction}`), scale: fraction.length }
}

function serializeQty({ units, scale }: DecimalQty): string {
	if (scale === 0) return units.toString()
	const digits = units.toString().padStart(scale + 1, '0')
	const fraction = digits.slice(-scale).replace(/0+$/u, '')
	const whole = digits.slice(0, -scale)
	return fraction ? `${whole}.${fraction}` : whole
}

/** `requested - received` as an exact non-negative decimal; a missing receipt counts as zero. */
export function remainingTransferQty(requestedQty: string, receivedQty: string | null): string {
	const requested = parseQty(requestedQty, 'requested')
	const received =
		receivedQty === null ? { units: 0n, scale: 0 } : parseQty(receivedQty, 'received')
	const scale = Math.max(requested.scale, received.scale)
	const remaining =
		requested.units * 10n ** BigInt(scale - requested.scale) -
		received.units * 10n ** BigInt(scale - received.scale)
	return serializeQty({ units: remaining > 0n ? remaining : 0n, scale })
}

/**
 * The receive endpoint takes DELTAS and rejects cumulative totals above the requested quantity,
 * so completing a transfer sends only what is still outstanding on each line.
 */
export function calculateRemainingReceiptLines(
	lines: readonly Pick<TransferLineDto, 'materialId' | 'requestedQty' | 'receivedQty'>[],
): { materialId: number; receivedQty: string }[] {
	return lines.flatMap((line) => {
		const receivedQty = remainingTransferQty(line.requestedQty, line.receivedQty)
		return parseQty(receivedQty, 'remaining').units > 0n
			? [{ materialId: line.materialId, receivedQty }]
			: []
	})
}

export interface TransferWorkflowDeps {
	/** Live reads: the confirmation dialog outlives renders, so these are re-evaluated after awaits. */
	canShip: () => boolean
	canReceive: () => boolean
	getActiveLocationId: () => number | null
	/** Must bypass cache freshness and write the canonical record back to the cache. */
	fetchDetail: (id: number) => Promise<{ data: TransferDetailDto }>
	ship: (input: { transferId: number }) => Promise<unknown>
	receive: (input: {
		transferId: number
		lines: { materialId: number; receivedQty: string }[]
	}) => Promise<unknown>
	/** Reconcile document, stock, movement and audit readers after an uncertain successful write. */
	refreshReaders: () => Promise<unknown>
}

export type TransferRef = Pick<
	TransferDto,
	'id' | 'transferNo' | 'status' | 'fromLocationId' | 'toLocationId'
>

export interface TransferWorkflows {
	ship: WorkflowActionOptions<TransferRef>
	receive: WorkflowActionOptions<TransferRef>
}

/** Ship leaves from the source location; receive lands at the destination. */
export function createTransferWorkflows(deps: TransferWorkflowDeps): TransferWorkflows {
	const scopeRefusal = (
		direction: 'ship' | 'receive',
		transfer: Pick<TransferRef, 'fromLocationId' | 'toLocationId'>,
	): string | undefined => {
		if (direction === 'ship') {
			if (!deps.canShip()) return 'You do not have permission to ship this transfer.'
			if (deps.getActiveLocationId() !== transfer.fromLocationId) {
				return 'This transfer can only be shipped from its source location. Switch to the source location first.'
			}
			return undefined
		}
		if (!deps.canReceive()) return 'You do not have permission to receive this transfer.'
		if (deps.getActiveLocationId() !== transfer.toLocationId) {
			return 'This transfer can only be received at its destination. Switch to the destination location first.'
		}
		return undefined
	}

	return {
		ship: {
			availability: (transfer) =>
				scopeRefusal('ship', transfer) ??
				(transfer.status === 'requested'
					? true
					: 'This transfer is no longer in the requested state.'),
			confirmation: (transfer) => ({
				title: 'Ship transfer?',
				description: `Stock transfer ${transfer.transferNo} will be marked as "In transit" and stock at the source location will go down. Continue?`,
				confirmLabel: 'Ship transfer',
			}),
			execute: async (transfer) => {
				// Authoritative state: a lost response or another session may already have shipped it.
				const current = (await deps.fetchDetail(transfer.id)).data
				const refusal = scopeRefusal('ship', current)
				if (refusal) throw new Error(refusal)
				if (current.status === 'in_transit' || current.status === 'received') {
					await deps.refreshReaders()
					return
				}
				if (current.status !== 'requested') {
					throw new Error('This transfer cannot be shipped in its current status.')
				}
				await deps.ship({ transferId: current.id })
			},
			successMessage: 'Stock transfer shipped.',
		},
		receive: {
			availability: (transfer) =>
				scopeRefusal('receive', transfer) ??
				(transfer.status === 'in_transit' ? true : 'This transfer is not in transit.'),
			confirmation: (transfer) => ({
				title: 'Receive transfer?',
				description: `Any quantity not yet received on each item in ${transfer.transferNo} will be recorded as received, and stock at this location will go up. Continue?`,
				confirmLabel: 'Receive transfer',
			}),
			execute: async (transfer) => {
				const current = (await deps.fetchDetail(transfer.id)).data
				const refusal = scopeRefusal('receive', current)
				if (refusal) throw new Error(refusal)
				if (current.status === 'received') {
					await deps.refreshReaders()
					return
				}
				if (current.status !== 'in_transit') {
					throw new Error('This transfer is not in transit.')
				}
				const lines = calculateRemainingReceiptLines(current.lines)
				if (lines.length === 0) {
					await deps.refreshReaders()
					return
				}
				await deps.receive({ transferId: current.id, lines })
			},
			successMessage: 'Stock transfer received.',
		},
	}
}
