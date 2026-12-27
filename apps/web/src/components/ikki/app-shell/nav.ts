import { useLocation } from '@tanstack/react-router'

import {
	ArmchairIcon,
	BoxesIcon,
	ChefHatIcon,
	ClipboardCheckIcon,
	ClipboardListIcon,
	ClockIcon,
	GaugeIcon,
	HistoryIcon,
	MapPinIcon,
	PackageIcon,
	ReceiptTextIcon,
	RulerIcon,
	ShoppingCartIcon,
	ShieldCheckIcon,
	StoreIcon,
	TicketIcon,
	TruckIcon,
	UtensilsCrossedIcon,
	WalletIcon,
	type LucideIcon,
} from 'lucide-react'

import { useAuth } from '@/providers/auth-provider.tsx'
import { useLocationContext } from '@/providers/location-provider.tsx'
export type NavItem = {
	title: string
	icon: LucideIcon
	href: string
	anyOf?: readonly string[]
}

export type NavGroup = {
	label: string
	items: readonly NavItem[]
}

/**
 * Five workspaces, ordered by how often a day uses them. Operations is
 * oversight (what happened, what needs me), POS is the cashier's tools,
 * Inventory moves stock, Catalog defines what exists, Settings is rare.
 */
const navGroups: readonly NavGroup[] = [
	{
		label: 'Operations',
		items: [
			{ title: 'Dashboard', icon: GaugeIcon, href: '/' },
			{
				title: 'Order history',
				icon: ReceiptTextIcon,
				href: '/pos/orders',
				anyOf: ['order.read'],
			},
			{ title: 'Shift', icon: ClockIcon, href: '/pos/shifts', anyOf: ['shift.read', 'shift.open'] },
		],
	},
	{
		label: 'POS',
		items: [
			{
				title: 'New order',
				icon: ShoppingCartIcon,
				href: '/pos/new-order',
				anyOf: ['order.create', 'order.read'],
			},
			{ title: 'Tables', icon: ArmchairIcon, href: '/pos/tables', anyOf: ['table.manage'] },
			{ title: 'Voucher', icon: TicketIcon, href: '/pos/vouchers', anyOf: ['voucher.manage'] },
		],
	},
	{
		label: 'Inventory',
		items: [
			{ title: 'Stock', icon: PackageIcon, href: '/inventory/stock', anyOf: ['stock.read'] },
			{
				title: 'Goods receipts',
				icon: TruckIcon,
				href: '/inventory/receiving',
				anyOf: ['receiving.read'],
			},
			{
				title: 'Stock transfers',
				icon: ClipboardListIcon,
				href: '/inventory/transfers',
				anyOf: ['transfer.read'],
			},
			{
				title: 'Stock count',
				icon: ClipboardCheckIcon,
				href: '/inventory/opname',
				anyOf: ['opname.read', 'opname.create'],
			},
		],
	},
	{
		label: 'Catalog',
		items: [
			{
				title: 'Menu',
				icon: UtensilsCrossedIcon,
				href: '/master/menu',
				anyOf: ['item.read', 'category.read', 'modifier.read'],
			},
			{ title: 'Recipes', icon: ChefHatIcon, href: '/master/recipes', anyOf: ['recipe.read'] },
			{ title: 'Materials', icon: BoxesIcon, href: '/master/materials', anyOf: ['material.read'] },
			{ title: 'Suppliers', icon: TruckIcon, href: '/master/suppliers', anyOf: ['supplier.read'] },
			{ title: 'UOM', icon: RulerIcon, href: '/master/uom', anyOf: ['uom.read'] },
			{
				title: 'Payment methods',
				icon: WalletIcon,
				href: '/master/payment-methods',
				anyOf: ['payment-method.read'],
			},
		],
	},
	{
		label: 'Settings',
		items: [
			{ title: 'Company', icon: StoreIcon, href: '/settings/company', anyOf: ['company.read'] },
			{
				title: 'Locations',
				icon: MapPinIcon,
				href: '/settings/locations',
				anyOf: ['location.read'],
			},
			{
				title: 'Access control',
				icon: ShieldCheckIcon,
				href: '/settings/access-control',
				anyOf: ['iam.read'],
			},
			{ title: 'Audit log', icon: HistoryIcon, href: '/settings/audit', anyOf: ['audit.read'] },
		],
	},
]
/**
 * The sidebar's own navigation tree, filtered to what the signed-in user can
 * reach. Shared with the command menu so both stay consistent — one source
 * of truth for "where can I go".
 */
export function useVisibleNavGroups(): readonly NavGroup[] {
	const { access, globalPermissions, isOwner, permissions } = useAuth()
	const { activeLocation } = useLocationContext()

	const effectivePermissions = new Set([
		...globalPermissions,
		...permissions,
		...(activeLocation ? (access[String(activeLocation.id)] ?? []) : []),
	])

	return navGroups
		.map((group) => ({
			...group,
			items: group.items.filter(
				(item) =>
					isOwner ||
					!item.anyOf ||
					item.anyOf.some((permission) => effectivePermissions.has(permission)),
			),
		}))
		.filter((group) => group.items.length > 0)
}

/** Dashboard (`/`) only matches exactly; other items also match nested detail routes. */
export function isNavItemActive(pathname: string, href: string): boolean {
	return href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`)
}

/**
 * The nav group and item for the current path, for the header breadcrumb.
 * Searches the unfiltered tree so the breadcrumb does not depend on permissions.
 */
export function useActiveNav(): { group: NavGroup; item: NavItem } | undefined {
	const pathname = useLocation({ select: (location) => location.pathname })
	for (const group of navGroups) {
		const item = group.items.find((candidate) => isNavItemActive(pathname, candidate.href))
		if (item) return { group, item }
	}
	return undefined
}
