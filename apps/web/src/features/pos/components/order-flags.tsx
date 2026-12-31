import { isApiError } from '@/lib/api/index.ts'

import { confirm } from '@/components/shared/confirm'
import { StatusBadge } from '@/components/shared/status-badge'

import { toast } from '@/components/ui/toast'

import { orderResource } from '@/features/pos/api.ts'
import type { OrderDto, OrderFlagEnum } from '@/features/pos/dto/index.ts'

/** Short badge label and the sentence shown before review, per flag (ADR-0023 §6). */
const FLAG_COPY: Record<OrderFlagEnum, { label: string; description: string }> = {
	item_unavailable: {
		label: 'Item unavailable',
		description: 'An item was sold out or inactive when the tablet sent the order.',
	},
	voucher_invalid: {
		label: 'Voucher invalid',
		description:
			'When the tablet sent the order, the voucher was over its usage limit, expired or inactive, or the order was below its minimum spend. The discount still applied and the use counted. An unknown code gave no discount.',
	},
	totals_mismatch: {
		label: 'Totals differ',
		description:
			"The tablet's totals differ from the server's prices; the order keeps the server's.",
	},
	payment_short: {
		label: 'Paid short',
		description: 'The payments recorded are less than the order total.',
	},
	table_clash: {
		label: 'Table taken',
		description:
			'Another open order was already on the table the tablet chose, so this order was saved without a table.',
	},
}

export const needsReview = (order: OrderDto) =>
	order.flags.length > 0 && order.flagsReviewedAt === null

/** One badge per flag: warning while it waits for review, neutral once reviewed. */
export function OrderFlagBadges({ order }: { order: OrderDto }) {
	if (order.flags.length === 0) return <span className="text-muted-foreground">—</span>
	const variant = needsReview(order) ? 'warning' : 'default'
	return (
		<div className="flex flex-wrap gap-1">
			{order.flags.map((flag) => (
				<StatusBadge key={flag} variant={variant}>
					{FLAG_COPY[flag].label}
				</StatusBadge>
			))}
			{!needsReview(order) && <span className="text-xs text-muted-foreground">Reviewed</span>}
		</div>
	)
}

/** Shows the order's flags and, once confirmed, records the review. */
export function reviewOrderFlags(order: OrderDto): Promise<boolean> {
	const flags = order.flags.map((flag) => FLAG_COPY[flag].description).join(' ')
	return confirm({
		title: `Mark ${order.orderNo} reviewed?`,
		description: `${flags} Once reviewed, the order leaves the flagged list and the notifications.`,
		confirmLabel: 'Mark reviewed',
		onConfirm: async () => {
			try {
				await orderResource.review(order.id).fetch()
				toast.add({ title: `${order.orderNo} marked reviewed.`, type: 'success' })
			} catch (error) {
				throw new Error(
					isApiError(error) ? error.friendlyMessage : 'Something went wrong. Try again.',
					{ cause: error },
				)
			}
		},
	})
}
