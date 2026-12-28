import type { ReactNode } from 'react'

import { Link, useLocation } from '@tanstack/react-router'

import { SearchIcon } from 'lucide-react'

import { ThemeToggle } from '@/components/shared/theme-toggle'

import {
	Breadcrumb,
	BreadcrumbItem,
	BreadcrumbLink,
	BreadcrumbList,
	BreadcrumbPage,
	BreadcrumbSeparator,
} from '@/components/ui/breadcrumb'
import { Button } from '@/components/ui/button'
import { Kbd, KbdGroup } from '@/components/ui/kbd'
import { Separator } from '@/components/ui/separator'
import { SidebarTrigger } from '@/components/ui/sidebar'

import { LocationSwitcher } from './location-switcher'
import { useActiveNav } from './nav'

export function AppHeader({
	onOpenCommand,
	actions,
}: {
	onOpenCommand: () => void
	/** Rendered before the theme toggle, e.g. the notifications bell. */
	actions?: ReactNode
}) {
	const pathname = useLocation({ select: (location) => location.pathname })
	const active = useActiveNav()

	return (
		<header className="sticky top-0 z-10 flex h-12 min-w-0 shrink-0 items-center gap-2 border-b bg-background px-4 sm:px-6">
			<SidebarTrigger className="-ml-1" />
			<Separator orientation="vertical" className="mr-2 h-4" />
			{active && (
				<Breadcrumb className="min-w-0">
					<BreadcrumbList>
						<BreadcrumbItem className="hidden sm:inline-flex">
							<span className="rounded-md bg-primary/10 px-1.5 py-0.5 text-xs font-medium text-primary">
								{active.group.label}
							</span>
						</BreadcrumbItem>
						<BreadcrumbSeparator className="hidden sm:inline-flex" />
						<BreadcrumbItem className="min-w-0">
							{pathname === active.item.href ? (
								<BreadcrumbPage className="truncate">{active.item.title}</BreadcrumbPage>
							) : (
								<BreadcrumbLink
									className="inline-flex items-center truncate pointer-coarse:min-h-11"
									render={<Link to={active.item.href} />}
								>
									{active.item.title}
								</BreadcrumbLink>
							)}
						</BreadcrumbItem>
					</BreadcrumbList>
				</Breadcrumb>
			)}
			<div className="ml-auto flex items-center gap-2">
				<LocationSwitcher />
				<Button
					variant="outline"
					className="gap-1.5 max-md:size-7 max-md:px-0"
					onClick={onOpenCommand}
					aria-label="Search pages"
					aria-keyshortcuts="Meta+K Control+K"
				>
					<SearchIcon />
					<span className="hidden md:inline">Search</span>
					<KbdGroup className="ml-1 hidden md:inline-flex">
						<Kbd>⌘</Kbd>
						<Kbd>K</Kbd>
					</KbdGroup>
				</Button>
				{actions}
				<ThemeToggle />
			</div>
		</header>
	)
}
