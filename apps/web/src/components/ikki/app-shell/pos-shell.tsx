import type { ReactNode } from 'react'

import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'

import { format } from 'date-fns'
import { ArrowLeftIcon, LogOutIcon, SearchIcon, UserIcon } from 'lucide-react'

import { StatusBadge } from '@/components/shared/status-badge'
import { ThemeToggle } from '@/components/shared/theme-toggle'

import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

import { shiftResource } from '@/features/pos/api.ts'

import { LocationSwitcher } from './location-switcher'
import { useAuth } from '@/providers/auth-provider.tsx'
import { useLocationContext } from '@/providers/location-provider.tsx'

/** Open or missing shift, read from the same location-scoped query the order page uses. */
function ShiftStatus() {
	const { activeLocation } = useLocationContext()
	const shiftQuery = useQuery({
		...shiftResource.active.queryOptions(),
		enabled: Boolean(activeLocation),
	})
	if (!activeLocation || shiftQuery.isLoading) return null
	const shift = shiftQuery.data?.data
	return shift ? (
		<StatusBadge variant="success">
			Shift open since {format(new Date(shift.openedAt), 'HH:mm')}
		</StatusBadge>
	) : (
		<StatusBadge variant="warning">No open shift</StatusBadge>
	)
}

function PosUserMenu() {
	const { user, logout } = useAuth()
	const initials = (user?.name ?? '??')
		.split(' ')
		.map((part) => part[0])
		.join('')
		.slice(0, 2)
		.toUpperCase()
	return (
		<DropdownMenu>
			<DropdownMenuTrigger
				render={
					<Button
						variant="ghost"
						size="icon"
						aria-label={`User menu for ${user?.name ?? 'user'}`}
					/>
				}
			>
				<Avatar size="sm">
					<AvatarFallback>{initials}</AvatarFallback>
				</Avatar>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end" className="min-w-48">
				<DropdownMenuLabel>{user?.name}</DropdownMenuLabel>
				<DropdownMenuItem render={<Link to="/account" />}>
					<UserIcon />
					Profile
				</DropdownMenuItem>
				<DropdownMenuSeparator />
				<DropdownMenuItem onClick={() => logout()}>
					<LogOutIcon />
					Sign out
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	)
}

/**
 * Checkout workspace: no sidebar, so the menu and cart get the whole screen. The
 * header keeps what a cashier must always see (location, shift) and a way back.
 */
export function PosShell({
	children,
	onOpenCommand,
}: {
	children: ReactNode
	onOpenCommand: () => void
}) {
	return (
		<div className="flex h-svh min-h-0 flex-col bg-background">
			<a
				href="#main-content"
				className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-background focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:shadow-md focus:ring-1 focus:ring-ring"
			>
				Skip to content
			</a>
			<header className="flex h-12 shrink-0 items-center gap-2 border-b px-3">
				<Button variant="ghost" nativeButton={false} render={<Link to="/" />}>
					<ArrowLeftIcon />
					<span className="hidden sm:inline">Dashboard</span>
					<span className="sr-only sm:hidden">Back to dashboard</span>
				</Button>
				<span className="rounded-md bg-primary/10 px-1.5 py-0.5 text-xs font-medium text-primary">
					POS
				</span>
				<ShiftStatus />
				<div className="ml-auto flex items-center gap-2">
					<LocationSwitcher />
					<Button
						variant="outline"
						size="icon"
						aria-label="Search pages"
						aria-keyshortcuts="Meta+K Control+K"
						onClick={onOpenCommand}
					>
						<SearchIcon />
					</Button>
					<ThemeToggle />
					<PosUserMenu />
				</div>
			</header>
			<main
				id="main-content"
				tabIndex={-1}
				data-density="comfortable"
				className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-4"
			>
				{children}
			</main>
		</div>
	)
}
