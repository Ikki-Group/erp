import { useEffect, useRef } from 'react'

import { useQueryClient } from '@tanstack/react-query'

import { getActiveLocationId } from '@/lib/api/index.ts'
import { toDisplayCurrency } from '@/lib/currency.ts'

import { usePermissionCheck } from '@/components/shared/permission-gate'
import { useWorkflowAction } from '@/components/shared/workflow-action'

import { receivingResource } from './api.ts'
import type { ReceivingDto } from './dto/index.ts'

type ReceivingRef = Pick<ReceivingDto, 'id' | 'receivingNo' | 'locationId' | 'status'> & {
	/** What confirming records, shown in the dialog so the user reviews it before stock moves. */
	review?: { items: number; total: string | undefined; locationName: string }
}

const DENIED = 'You do not have permission to confirm this goods receipt.'
const NOT_DRAFT = 'This goods receipt is no longer a draft.'

/**
 * Draft receiving confirmation. The write adds stock at the receiving's own location, so it is
 * only offered, and re-verified after every await, while that location is the active one.
 */
export function useReceivingConfirmation() {
	const canConfirm = usePermissionCheck({ permission: 'receiving.confirm' })
	const queryClient = useQueryClient()
	// The confirmation dialog outlives renders; execute must read live permission after awaits.
	const permissionRef = useRef(canConfirm)
	useEffect(() => {
		permissionRef.current = canConfirm
	}, [canConfirm])

	const refusal = (receiving: ReceivingRef): string | undefined => {
		if (!permissionRef.current) return DENIED
		if (getActiveLocationId() !== receiving.locationId) {
			return 'The active location changed. Switch back to the location of this receipt to confirm it.'
		}
		return undefined
	}

	const action = useWorkflowAction<ReceivingRef>({
		availability: (receiving) =>
			refusal(receiving) ?? (receiving.status === 'draft' ? true : NOT_DRAFT),
		confirmation: (receiving) => ({
			title: 'Confirm goods receipt?',
			description: receiving.review
				? `${receiving.receivingNo} adds stock at ${receiving.review.locationName} for ${receiving.review.items} ${receiving.review.items === 1 ? 'item' : 'items'}${receiving.review.total === undefined ? '' : `, total value Rp ${toDisplayCurrency(receiving.review.total)}`}. Once confirmed it cannot be edited. Continue?`
				: `Goods receipt ${receiving.receivingNo} will be confirmed and stock will be updated. Continue?`,
			confirmLabel: 'Confirm receipt',
		}),
		execute: async (receiving) => {
			const denied = refusal(receiving)
			if (denied) throw new Error(denied)

			// Authoritative state: a lost response or another session may already have confirmed it.
			const current = await queryClient.fetchQuery({
				queryKey: receivingResource.detail.queryKey({ id: receiving.id }),
				queryFn: ({ signal }) => receivingResource.detail.fetch({ id: receiving.id }, signal),
				staleTime: 0,
				retry: false,
			})

			const deniedAfterRead = refusal(receiving)
			if (deniedAfterRead) throw new Error(deniedAfterRead)
			if (current.data.locationId !== receiving.locationId) {
				throw new Error('This goods receipt does not belong to the active location.')
			}
			if (current.data.status === 'confirmed') {
				// Never write twice; the skipped confirm endpoint would have refreshed these readers.
				await Promise.all(
					receivingResource.invalidationKeys.map((queryKey) =>
						queryClient.invalidateQueries({ queryKey }),
					),
				)
				return
			}

			await receivingResource.confirm.fetch({ receivingId: receiving.id })
		},
		successMessage: 'Goods receipt confirmed.',
	})

	return { ...action, canConfirm }
}
