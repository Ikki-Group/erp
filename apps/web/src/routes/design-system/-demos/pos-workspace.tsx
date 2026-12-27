import { useState } from 'react'

import { ArrowLeftIcon, SearchIcon } from 'lucide-react'

import { PageHeader } from '@/components/ikki'
import { StatusBadge } from '@/components/shared/status-badge'

import { Button } from '@/components/ui/button'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'

import { MenuStatePanel } from '@/features/pos/components/menu-grid.tsx'
import { OrderCart, getModifierKey, type CartLine } from '@/features/pos/components/order-cart.tsx'

// Illustrative lines. The real cart shows no order money until the server has priced it (ADR-0017).
const LINES: CartLine[] = [
	{
		menuItemId: 1,
		menuItemName: 'Flat white',
		qty: 2,
		unitPrice: 32000,
		modifierOptionIds: [4],
		modifierNames: ['Oat milk'],
		modifierTotal: 5000,
		notes: null,
	},
	{
		menuItemId: 2,
		menuItemName: 'Butter croissant',
		qty: 1,
		unitPrice: 28000,
		modifierOptionIds: [],
		modifierNames: [],
		modifierTotal: 0,
		notes: null,
	},
]

type MenuState = 'menu' | 'unconfigured-manager' | 'unconfigured-cashier' | 'no-match' | 'error'
const TILES = [
	'Flat white',
	'Espresso',
	'Cappuccino',
	'Butter croissant',
	'Iced latte',
	'Matcha latte',
]

export function PosWorkspaceDemo() {
	const [lines, setLines] = useState(LINES)
	const [orderType, setOrderType] = useState('dine_in')
	const [menuState, setMenuState] = useState<MenuState>('menu')
	const [log, setLog] = useState('')
	return (
		<div className="space-y-3">
			<div role="group" aria-label="Menu state" className="flex flex-wrap gap-2">
				{(
					[
						['menu', 'Menu loaded'],
						['unconfigured-manager', 'Not configured (manager)'],
						['unconfigured-cashier', 'Not configured (cashier)'],
						['no-match', 'No matches'],
						['error', 'Load failed'],
					] as const
				).map(([value, label]) => (
					<Button
						key={value}
						size="sm"
						variant={menuState === value ? 'default' : 'outline'}
						aria-pressed={menuState === value}
						onClick={() => setMenuState(value)}
					>
						{label}
					</Button>
				))}
			</div>
			<div className="overflow-hidden rounded-xl border bg-background">
				<div className="flex h-12 items-center gap-2 border-b px-3">
					<Button variant="ghost">
						<ArrowLeftIcon />
						Dashboard
					</Button>
					<span className="rounded-md bg-primary/10 px-1.5 py-0.5 text-xs font-medium text-primary">
						POS
					</span>
					<StatusBadge variant="success">Shift open since 08:02</StatusBadge>
					<div className="ml-auto flex items-center gap-2">
						<Button variant="outline">Kedai Kopi Nusantara</Button>
						<Button variant="outline" size="icon" aria-label="Search pages">
							<SearchIcon />
						</Button>
					</div>
				</div>
				<div data-density="comfortable" className="flex flex-col gap-4 p-3 sm:p-4 lg:flex-row">
					<div className="min-w-0 flex-1 space-y-3">
						<div className="flex flex-wrap items-center gap-2">
							<span id="demo-order-type" className="text-xs font-medium text-muted-foreground">
								Order type
							</span>
							<ToggleGroup
								aria-labelledby="demo-order-type"
								variant="outline"
								size="lg"
								value={[orderType]}
								onValueChange={(value) => value[0] && setOrderType(value[0])}
							>
								<ToggleGroupItem value="dine_in">Dine in</ToggleGroupItem>
								<ToggleGroupItem value="takeaway">Takeaway</ToggleGroupItem>
							</ToggleGroup>
						</div>
						{menuState === 'menu' ? (
							<div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
								{TILES.map((name) => (
									<button
										key={name}
										type="button"
										className="min-h-24 rounded-lg border bg-card p-3 text-left text-sm font-medium transition-colors hover:bg-accent"
										onClick={() => setLog(`${name} added (simulated).`)}
									>
										{name}
									</button>
								))}
							</div>
						) : (
							<MenuStatePanel
								kind={
									menuState === 'error'
										? 'error'
										: menuState === 'no-match'
											? 'no-match'
											: 'unconfigured'
								}
								query="matcha oat"
								canManageMenu={menuState === 'unconfigured-manager'}
								onClearFilters={() => setMenuState('menu')}
								onRetry={() => setMenuState('menu')}
							/>
						)}
						<p role="status" className="min-h-4 text-xs text-muted-foreground">
							{log}
						</p>
					</div>
					<div className="w-full shrink-0 lg:w-[380px]">
						<OrderCart
							lines={lines}
							onUpdateQty={(_id, key, qty) =>
								setLines((current) =>
									qty <= 0
										? current.filter((line) => getModifierKey(line) !== key)
										: current.map((line) =>
												getModifierKey(line) === key ? { ...line, qty } : line,
											),
								)
							}
							onRemoveLine={(_id, key) =>
								setLines((current) => current.filter((line) => getModifierKey(line) !== key))
							}
							subtotal={null}
							discountAmount={0}
							taxAmount={null}
							total={null}
							voucherCode={null}
							onRemoveVoucher={() => {}}
							onOpenPayment={() =>
								setLog('Payment opens here: the cart syncs, then the server total is read back.')
							}
							onOpenVoucher={() => setLog('Voucher dialog (simulated).')}
						/>
					</div>
				</div>
			</div>
			<PageHeader
				level={2}
				title="Order recovery"
				description="If payment fails, the cart and order type stay; Pay can be pressed again and the order is never created twice."
			/>
		</div>
	)
}
