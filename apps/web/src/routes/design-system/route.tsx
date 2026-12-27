import { useState } from 'react'

import { createFileRoute, Link, Outlet, useLocation } from '@tanstack/react-router'

import {
	BarChart3Icon,
	BoxesIcon,
	CompassIcon,
	LayoutDashboardIcon,
	LayoutGridIcon,
	MousePointerClickIcon,
	MessageSquareWarningIcon,
	PaletteIcon,
	RulerIcon,
	SlidersHorizontalIcon,
	SquareStackIcon,
	TableIcon,
	type LucideIcon,
} from 'lucide-react'

import { ThemeToggle } from '@/components/shared/theme-toggle'

import {
	Breadcrumb,
	BreadcrumbItem,
	BreadcrumbLink,
	BreadcrumbList,
	BreadcrumbPage,
	BreadcrumbSeparator,
} from '@/components/ui/breadcrumb'
import { Separator } from '@/components/ui/separator'
import {
	Sidebar,
	SidebarContent,
	SidebarFooter,
	SidebarGroup,
	SidebarGroupContent,
	SidebarGroupLabel,
	SidebarHeader,
	SidebarInput,
	SidebarInset,
	SidebarMenu,
	SidebarMenuButton,
	SidebarMenuItem,
	SidebarProvider,
	SidebarRail,
	SidebarTrigger,
} from '@/components/ui/sidebar'

export const Route = createFileRoute('/design-system')({
	component: DesignSystemLayout,
})

interface NavItem {
	title: string
	href: string
	icon: LucideIcon
	keywords?: string
}

interface NavGroup {
	label: string
	items: readonly NavItem[]
}

/**
 * The design-system catalog's own nav. Add a new page by adding a route file
 * under `routes/design-system/` and an entry here — the shell (this file)
 * never needs to change beyond that.
 */
const NAV_GROUPS: readonly NavGroup[] = [
	{
		label: 'Foundations',
		items: [
			{ title: 'Overview', href: '/design-system', icon: LayoutGridIcon },
			{
				title: 'Foundations',
				href: '/design-system/foundations',
				icon: RulerIcon,
				keywords:
					'type scale spacing radius height shadow elevation density comfortable touch primary emerald',
			},
		],
	},
	{
		label: 'Components',
		items: [
			{
				title: 'Buttons & Actions',
				href: '/design-system/buttons',
				icon: MousePointerClickIcon,
				keywords:
					'loading primary secondary destructive icon outline ghost hover focus pressed disabled states hit area',
			},
			{
				title: 'Workspaces',
				href: '/design-system/workspaces',
				icon: LayoutDashboardIcon,
				keywords:
					'dashboard shell pos checkout back office list detail receipt document editor needs attention',
			},
			{
				title: 'Forms & Inputs',
				href: '/design-system/forms',
				icon: SlidersHorizontalIcon,
				keywords:
					'quantity unit uom currency validation date supplier combobox csv import upload mapping reconciliation error report',
			},
			{
				title: 'Cards',
				href: '/design-system/cards',
				icon: BoxesIcon,
				keywords: 'container layout grouping',
			},
			{
				title: 'Data Display',
				href: '/design-system/data-display',
				icon: BoxesIcon,
				keywords:
					'status badge audit currency metric stock kpi tile strip stepper status flow settings row',
			},
			{
				title: 'Tables',
				href: '/design-system/tables',
				icon: TableIcon,
				keywords:
					'filter search pagination cell list inventory resource grid tabs pinned empty bulk selection stock count variance editable',
			},
			{
				title: 'Feedback',
				href: '/design-system/feedback',
				icon: MessageSquareWarningIcon,
				keywords: 'empty loading error retry toast alert',
			},
			{
				title: 'Overlays',
				href: '/design-system/overlays',
				icon: SquareStackIcon,
				keywords:
					'dialog confirmation cancel unsaved command tooltip sheet record transfer approval reject exception',
			},
			{
				title: 'Navigation',
				href: '/design-system/navigation',
				icon: CompassIcon,
				keywords: 'sidebar breadcrumb tabs app header shell',
			},
			{
				title: 'Charts',
				href: '/design-system/charts',
				icon: BarChart3Icon,
				keywords: 'visualization trend bar line area exact values',
			},
		],
	},
]

/** Shell for the internal design-system catalog: registry sidebar, a breadcrumb header, and the active page. */
function DesignSystemLayout() {
	const location = useLocation()
	const [search, setSearch] = useState('')
	const groups = NAV_GROUPS.map((group) => ({
		...group,
		items: group.items.filter((item) =>
			`${item.title} ${item.keywords ?? ''}`.toLowerCase().includes(search.trim().toLowerCase()),
		),
	})).filter((group) => group.items.length > 0)
	const currentTitle =
		NAV_GROUPS.flatMap((group) => group.items).find((item) => item.href === location.pathname)
			?.title ?? 'Overview'

	return (
		<SidebarProvider>
			<a
				href="#catalog-content"
				className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-primary focus:p-3 focus:text-primary-foreground"
			>
				Skip to examples
			</a>
			<Sidebar collapsible="icon" aria-label="Component catalog">
				<SidebarHeader>
					<div className="flex items-center gap-2 px-2 py-1.5">
						<div className="flex size-7 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
							<PaletteIcon className="size-3.5" />
						</div>
						<span className="font-heading text-sm font-semibold tracking-tight group-data-[collapsible=icon]:hidden">
							Design System
						</span>
					</div>
					<SidebarInput
						type="search"
						aria-label="Find a component"
						placeholder="Find a component…"
						value={search}
						onChange={(event) => setSearch(event.target.value)}
					/>
				</SidebarHeader>
				<SidebarContent>
					{groups.length === 0 && (
						<p role="status" className="px-2 text-sm text-muted-foreground">
							No matching components. Try “quantity”, “error”, or “table”.
						</p>
					)}
					{groups.map((group) => (
						<SidebarGroup key={group.label}>
							<SidebarGroupLabel>{group.label}</SidebarGroupLabel>
							<SidebarGroupContent>
								<SidebarMenu>
									{group.items.map((item) => {
										// Exact match: "/design-system" is a prefix of every catalog route.
										const isActive = location.pathname === item.href
										return (
											<SidebarMenuItem key={item.href}>
												<SidebarMenuButton
													render={
														<Link
															to={item.href}
															activeOptions={{ exact: true }}
															aria-current={isActive ? 'page' : undefined}
														/>
													}
													isActive={isActive}
													tooltip={item.title}
												>
													<item.icon />
													<span>{item.title}</span>
												</SidebarMenuButton>
											</SidebarMenuItem>
										)
									})}
								</SidebarMenu>
							</SidebarGroupContent>
						</SidebarGroup>
					))}
				</SidebarContent>
				<SidebarFooter>
					<p className="px-2 text-xs text-muted-foreground group-data-[collapsible=icon]:hidden">
						Internal catalog, not part of the product.
					</p>
				</SidebarFooter>
				<SidebarRail />
			</Sidebar>
			<SidebarInset>
				<header className="sticky top-0 z-10 flex h-14 shrink-0 items-center gap-2 border-b bg-background px-4">
					<SidebarTrigger className="-ml-1" />
					<Separator orientation="vertical" className="mr-2 h-4" />
					<Breadcrumb>
						<BreadcrumbList>
							<BreadcrumbItem>
								<BreadcrumbLink
									render={<Link to="/design-system" activeOptions={{ exact: true }} />}
								>
									Design System
								</BreadcrumbLink>
							</BreadcrumbItem>
							<BreadcrumbSeparator />
							<BreadcrumbItem>
								<BreadcrumbPage>{currentTitle}</BreadcrumbPage>
							</BreadcrumbItem>
						</BreadcrumbList>
					</Breadcrumb>
					<div className="ml-auto">
						<ThemeToggle />
					</div>
				</header>
				<div id="catalog-content" tabIndex={-1} className="min-w-0 flex-1 outline-none">
					<div className="mx-auto max-w-5xl space-y-10 px-4 py-8 sm:px-6 sm:py-10">
						<Outlet />
					</div>
				</div>
			</SidebarInset>
		</SidebarProvider>
	)
}
