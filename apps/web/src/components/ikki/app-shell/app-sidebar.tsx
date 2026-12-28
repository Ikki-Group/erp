import { Link, useLocation } from '@tanstack/react-router'

import { Logo } from '@/components/brand'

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

import { isNavItemActive, useVisibleNavGroups } from './nav'
import { UserMenu } from './user-menu'

/** Emerald active item without patching `ui/sidebar.tsx` (DESIGN.md "Navigation (Sidebar)"). */
const ACTIVE_ITEM_CLASS =
	'data-active:bg-sidebar-primary data-active:text-sidebar-primary-foreground data-active:hover:bg-sidebar-primary data-active:hover:text-sidebar-primary-foreground'

export function AppSidebar() {
	const pathname = useLocation({ select: (location) => location.pathname })
	const visibleGroups = useVisibleNavGroups()

	return (
		<Sidebar collapsible="icon">
			<SidebarHeader>
				<div className="flex h-8 items-center gap-2 px-2 group-data-[collapsible=icon]:px-0">
					<Logo variant="transparent" showText={false} />
					<span className="truncate text-sm font-semibold group-data-[collapsible=icon]:hidden">
						Ikki ERP
					</span>
				</div>
			</SidebarHeader>
			<SidebarContent>
				{visibleGroups.map((group) => {
					const isCurrentWorkspace = group.items.some((item) =>
						isNavItemActive(pathname, item.href, item.also),
					)
					return (
						<SidebarGroup key={group.label}>
							<SidebarGroupLabel
								className={isCurrentWorkspace ? 'font-semibold text-sidebar-foreground' : undefined}
								aria-current={isCurrentWorkspace ? 'true' : undefined}
							>
								{isCurrentWorkspace && (
									<span
										aria-hidden="true"
										className="mr-1.5 size-1.5 rounded-full bg-sidebar-primary"
									/>
								)}
								{group.label}
							</SidebarGroupLabel>
							<SidebarGroupContent>
								<SidebarMenu>
									{group.items.map((item) => (
										<SidebarMenuItem key={item.title}>
											<SidebarMenuButton
												isActive={isNavItemActive(pathname, item.href, item.also)}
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
					)
				})}
			</SidebarContent>
			<SidebarFooter>
				<UserMenu />
			</SidebarFooter>
			<SidebarRail />
		</Sidebar>
	)
}
