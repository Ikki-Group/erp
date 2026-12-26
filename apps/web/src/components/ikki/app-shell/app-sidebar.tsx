import { Link, useLocation } from '@tanstack/react-router'

import { SearchIcon } from 'lucide-react'

import { Logo } from '@/components/brand'

import { Kbd, KbdGroup } from '@/components/ui/kbd'
import {
	Sidebar,
	SidebarContent,
	SidebarFooter,
	SidebarGroup,
	SidebarGroupContent,
	SidebarGroupLabel,
	SidebarHeader,
	SidebarMenu,
	SidebarMenuButton,
	SidebarMenuItem,
	SidebarRail,
} from '@/components/ui/sidebar'

import { LocationSwitcher } from './location-switcher'
import { isNavItemActive, useVisibleNavGroups } from './nav'
import { UserMenu } from './user-menu'

/** Emerald active item without patching `ui/sidebar.tsx` (DESIGN.md "Navigation (Sidebar)"). */
const ACTIVE_ITEM_CLASS =
	'data-active:bg-sidebar-primary data-active:text-sidebar-primary-foreground data-active:hover:bg-sidebar-primary data-active:hover:text-sidebar-primary-foreground'

export function AppSidebar({ onOpenCommand }: { onOpenCommand: () => void }) {
	const pathname = useLocation({ select: (location) => location.pathname })
	const visibleGroups = useVisibleNavGroups()

	return (
		<Sidebar collapsible="icon">
			<SidebarHeader>
				<div className="flex h-8 items-center gap-2 px-2 group-data-[collapsible=icon]:px-0">
					<Logo showText={false} />
					<span className="truncate text-sm font-semibold group-data-[collapsible=icon]:hidden">
						Ikki ERP
					</span>
				</div>
				<LocationSwitcher />
				<SidebarMenu>
					<SidebarMenuItem>
						<SidebarMenuButton
							onClick={onOpenCommand}
							aria-keyshortcuts="Meta+K Control+K"
							tooltip="Search (⌘K)"
							className="h-10 bg-sidebar-accent/50 text-sm text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-foreground md:h-8 md:text-xs"
						>
							<SearchIcon />
							<span>Search…</span>
							<KbdGroup className="ml-auto hidden group-data-[collapsible=icon]:hidden md:inline-flex">
								<Kbd className="bg-sidebar-accent text-sidebar-foreground/70">⌘</Kbd>
								<Kbd className="bg-sidebar-accent text-sidebar-foreground/70">K</Kbd>
							</KbdGroup>
						</SidebarMenuButton>
					</SidebarMenuItem>
				</SidebarMenu>
			</SidebarHeader>
			<SidebarContent>
				{visibleGroups.map((group) => (
					<SidebarGroup key={group.label}>
						<SidebarGroupLabel>{group.label}</SidebarGroupLabel>
						<SidebarGroupContent>
							<SidebarMenu>
								{group.items.map((item) => (
									<SidebarMenuItem key={item.title}>
										<SidebarMenuButton
											isActive={isNavItemActive(pathname, item.href)}
											tooltip={item.title}
											className={`h-10 text-sm md:h-8 md:text-xs ${ACTIVE_ITEM_CLASS}`}
											render={<Link to={item.href} />}
										>
											<item.icon />
											<span>{item.title}</span>
										</SidebarMenuButton>
									</SidebarMenuItem>
								))}
							</SidebarMenu>
						</SidebarGroupContent>
					</SidebarGroup>
				))}
			</SidebarContent>
			<SidebarFooter>
				<UserMenu />
			</SidebarFooter>
			<SidebarRail />
		</Sidebar>
	)
}
