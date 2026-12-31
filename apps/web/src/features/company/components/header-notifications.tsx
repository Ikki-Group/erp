import type { ReactNode } from 'react'

import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'

import {
	AlertTriangleIcon,
	ClipboardListIcon,
	ClockIcon,
	FlagIcon,
	InboxIcon,
	PackageXIcon,
	TruckIcon,
} from 'lucide-react'

import { NotificationsMenu } from '@/components/ikki/app-shell'
import type { NotificationMenuItem } from '@/components/ikki/app-shell'

import { companyNotifications } from '@/features/company/api.ts'
import type { CompanyNotificationsDto, NotificationKindEnum } from '@/features/company/dto/index.ts'

import { useLocationContext } from '@/providers/location-provider.tsx'

type Notification = CompanyNotificationsDto['items'][number]

/** The row's link; `onClick` runs before navigation. */
type RowLink = (onClick: () => void) => NotificationMenuItem['render']

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** Copy, look and destination per kind. Every destination accepts its filter in the URL. */
const KINDS: Record<
	NotificationKindEnum,
	Pick<NotificationMenuItem, 'tone'> & {
		icon: ReactNode
		title: (count: number) => string
		link: RowLink
	}
> = {
	negative_stock: {
		icon: <AlertTriangleIcon />,
		tone: 'destructive',
		title: (n) => `${plural(n, 'material', 'materials')} below zero`,
		link: (onClick) => (
			<Link to="/inventory/stock" search={{ status: 'negative' }} onClick={onClick} />
		),
	},
	out_of_stock: {
		icon: <PackageXIcon />,
		tone: 'warning',
		title: (n) => `${plural(n, 'material', 'materials')} out of stock`,
		link: (onClick) => <Link to="/inventory/stock" search={{ status: 'out' }} onClick={onClick} />,
	},
	low_stock: {
		icon: <AlertTriangleIcon />,
		tone: 'warning',
		title: (n) => `${plural(n, 'material', 'materials')} below minimum`,
		link: (onClick) => <Link to="/inventory/stock" search={{ status: 'low' }} onClick={onClick} />,
	},
	flagged_order: {
		icon: <FlagIcon />,
		tone: 'warning',
		title: (n) => `${plural(n, 'flagged order', 'flagged orders')} to review`,
		link: (onClick) => <Link to="/pos/orders" search={{ flagged: true }} onClick={onClick} />,
	},
	stale_shift: {
		icon: <ClockIcon />,
		tone: 'warning',
		title: (n) => `${plural(n, 'shift', 'shifts')} open since before today`,
		link: (onClick) => <Link to="/pos/shifts" search={{ status: 'open' }} onClick={onClick} />,
	},
	transfer_incoming: {
		icon: <TruckIcon />,
		tone: 'info',
		title: (n) => `${plural(n, 'transfer', 'transfers')} on the way in`,
		link: (onClick) => (
			<Link to="/inventory/transfers" search={{ status: 'in_transit' }} onClick={onClick} />
		),
	},
	draft_receiving: {
		icon: <InboxIcon />,
		title: (n) => plural(n, 'draft goods receipt', 'draft goods receipts'),
		link: (onClick) => (
			<Link to="/inventory/receiving" search={{ status: 'draft' }} onClick={onClick} />
		),
	},
	draft_opname: {
		icon: <ClipboardListIcon />,
		title: (n) => `${plural(n, 'stock count', 'stock counts')} in progress`,
		link: (onClick) => (
			<Link to="/inventory/opname" search={{ status: 'draft' }} onClick={onClick} />
		),
	},
}

/**
 * The header bell, fed by `GET /company/notifications` (ADR-0020). With an active
 * location it lists that location only; in All-locations mode, every location.
 * The destination pages read the active location, so a row first switches to its own.
 */
export function HeaderNotifications() {
	const { activeLocation, switchLocation } = useLocationContext()
	const query = useQuery(
		companyNotifications.queryOptions(activeLocation ? { locationId: activeLocation.id } : {}),
	)
	const toItem = (n: Notification): NotificationMenuItem => {
		const kind = KINDS[n.kind]
		return {
			id: `${n.kind}:${n.locationId}`,
			title: kind.title(n.count),
			location: n.locationName,
			icon: kind.icon,
			tone: kind.tone,
			render: kind.link(() => {
				if (activeLocation?.id !== n.locationId) switchLocation(n.locationId)
			}),
		}
	}
	return (
		<NotificationsMenu
			items={(query.data?.data.items ?? []).map(toItem)}
			isLoading={query.isLoading}
			isError={query.isError}
			onRetry={() => void query.refetch()}
		/>
	)
}
