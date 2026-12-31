import { cn } from 'cn'
import { PrinterIcon } from 'lucide-react'

import { InlineAlert } from '@/components/shared/inline-alert.tsx'

import { Button } from '@/components/ui/button'
import {
	Dialog,
	DialogContent,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from '@/components/ui/dialog'
import { Separator } from '@/components/ui/separator'

import type { OrderDetailDto } from '@/features/pos/dto/index.ts'

interface OrderReceiptProps {
	open: boolean
	onOpenChange: (open: boolean) => void
	order: OrderDetailDto | null
	locationName: string
}

/**
 * The tablet holding an open order it pushed: only that tablet changes the order until it is
 * revoked (409 `ORDER_DEVICE_BOUND`, ADR-0023 §9).
 */
export function boundTablet(order: OrderDetailDto): string | null {
	if (order.status !== 'open' || !order.device || order.device.revoked) return null
	return order.device.code
}

export function OrderReceipt({ open, onOpenChange, order, locationName }: OrderReceiptProps) {
	if (!order) return null
	const tablet = boundTablet(order)

	const handlePrint = () => {
		window.print()
	}

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="sm:max-w-sm">
				<DialogHeader>
					<DialogTitle>Order receipt</DialogTitle>
				</DialogHeader>

				{tablet && (
					<InlineAlert variant="info">
						Open on tablet {tablet}. Revoke the tablet to take it over.
					</InlineAlert>
				)}

				{/* The whole receipt renders in monospace — authentic to how a real thermal
				    receipt printer outputs text, and gives every amount tabular alignment
				    for free. The print-only override below shrinks further for thermal
				    paper, a different physical medium than the screen type ramp governs. */}
				<div
					id="receipt-content"
					className="space-y-3 font-mono text-xs tabular-nums print:text-[10px]"
				>
					<div className="text-center">
						<p className="font-semibold">{locationName}</p>
						<p className="text-muted-foreground">
							{new Date(order.orderedAt).toLocaleString('en-GB')}
						</p>
						<p className="text-muted-foreground">Order no: {order.orderNo}</p>
					</div>

					<Separator />

					<div className="space-y-1.5">
						{order.lines.map((line) => {
							const voided = line.status === 'voided'
							return (
								<div
									key={line.id}
									className={cn('flex justify-between gap-2', voided && 'text-muted-foreground')}
								>
									<div className={cn('flex-1 min-w-0', voided && 'line-through')}>
										<p className="truncate">{line.menuItemName}</p>
										<p className="text-muted-foreground">
											{Number(line.quantity)} x Rp {Number(line.unitPrice).toLocaleString('id-ID')}
										</p>
									</div>
									<span className="flex-shrink-0">
										{voided ? 'Void' : `Rp ${Number(line.lineTotal).toLocaleString('id-ID')}`}
									</span>
								</div>
							)
						})}
					</div>

					<Separator />

					<div className="space-y-1">
						<div className="flex justify-between">
							<span className="text-muted-foreground">Subtotal</span>
							<span>Rp {Number(order.subtotal).toLocaleString('id-ID')}</span>
						</div>
						{Number(order.discountAmount) > 0 && (
							<div className="flex justify-between text-success">
								<span>
									Discount
									{order.voucherCode && ` (${order.voucherCode})`}
								</span>
								<span>-Rp {Number(order.discountAmount).toLocaleString('id-ID')}</span>
							</div>
						)}
						{Number(order.taxAmount) > 0 && (
							<div className="flex justify-between">
								<span className="text-muted-foreground">Tax</span>
								<span>Rp {Number(order.taxAmount).toLocaleString('id-ID')}</span>
							</div>
						)}
						<Separator />
						<div className="flex justify-between font-semibold">
							<span>Total</span>
							<span>Rp {Number(order.total).toLocaleString('id-ID')}</span>
						</div>
					</div>

					{order.payments.length > 0 && (
						<>
							<Separator />
							<div className="space-y-1">
								<p className="font-medium">Payments:</p>
								{order.payments.map((payment) => (
									<div key={payment.id} className="flex justify-between">
										<span className="text-muted-foreground">#{payment.paymentMethodId}</span>
										<span>Rp {Number(payment.amount).toLocaleString('id-ID')}</span>
									</div>
								))}
							</div>
						</>
					)}

					<Separator />

					<div className="text-center text-muted-foreground">
						<p>Thank you for visiting!</p>
					</div>
				</div>

				<DialogFooter>
					<Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
						Close
					</Button>
					<Button size="sm" onClick={handlePrint}>
						<PrinterIcon />
						Print receipt
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}
