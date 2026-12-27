import { useState } from 'react'
import type { ReactNode } from 'react'

import { createFileRoute } from '@tanstack/react-router'

import {
	AlertTriangleIcon,
	BoxesIcon,
	InboxIcon,
	LayoutDashboardIcon,
	PanelLeftIcon,
	SearchIcon,
	SettingsIcon,
	StoreIcon,
	TruckIcon,
} from 'lucide-react'
import { z } from 'zod'

import { usePageTabs } from '@/hooks/use-page-tabs'

import { NotificationsMenu, PageHeader } from '@/components/ikki'
import type { NotificationMenuItem } from '@/components/ikki'
import { PageSection, PageTabs, pageTabPanelId } from '@/components/shared'

export const Route = createFileRoute('/design-system/navigation')({
	component: NavigationPage,
	validateSearch: z.object({ tab: z.string().default('info').optional() }),
})

import {
	Breadcrumb,
	BreadcrumbItem,
	BreadcrumbLink,
	BreadcrumbList,
	BreadcrumbPage,
	BreadcrumbSeparator,
} from '@/components/ui/breadcrumb'
import { Kbd, KbdGroup } from '@/components/ui/kbd'
import { Separator } from '@/components/ui/separator'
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
	SidebarProvider,
} from '@/components/ui/sidebar'

function NavigationPage() {
	return (
		<div className="space-y-10">
			<PageHeader
				title="Navigation"
				description="Wayfinding components — the app shell's sidebar, tabs within a page, and breadcrumbs for nested detail routes."
			/>

			{/* ─── PAGE TABS ─── */}
			<PageSection title="Page Tabs" description="Horizontal tab navigation for detail pages.">
				<PageTabsDemo />
			</PageSection>

			<Separator />

			{/* ─── BREADCRUMB ─── */}
			<PageSection
				title="Breadcrumb"
				description="Hierarchical location indicator for nested detail pages (e.g. Materials → Coffee Beans → Edit)."
			>
				<Breadcrumb>
					<BreadcrumbList>
						<BreadcrumbItem>
							<BreadcrumbLink render={<span className="cursor-default" />}>
								Materials
							</BreadcrumbLink>
						</BreadcrumbItem>
						<BreadcrumbSeparator />
						<BreadcrumbItem>
							<BreadcrumbLink render={<span className="cursor-default" />}>
								Coffee Beans
							</BreadcrumbLink>
						</BreadcrumbItem>
						<BreadcrumbSeparator />
						<BreadcrumbItem>
							<BreadcrumbPage>Edit</BreadcrumbPage>
						</BreadcrumbItem>
					</BreadcrumbList>
				</Breadcrumb>
			</PageSection>

			<Separator />

			{/* ─── APP HEADER ─── */}
			<PageSection
				title="App Header"
				description="AppShell's header (components/ikki/app-shell): sidebar toggle, one breadcrumb of nav group and page, then the ⌘K search button and theme toggle. PageHeader never repeats the breadcrumb. The search button opens CommandMenu with every page the user may open; see Overlays for a working CommandMenu."
			>
				<AppHeaderDemo />
			</PageSection>

			<Separator />

			{/* ─── NOTIFICATIONS MENU ─── */}
			<PageSection
				title="Notifications Menu"
				description="The header bell (AppShell headerActions). The badge counts waiting rows; each row links to the filtered list where the work is resolved and closes the popover. Escape closes it and focus returns to the bell. States: items, all caught up, loading, error with retry. Data comes from GET /company/notifications (ADR-0020)."
			>
				<div className="flex flex-wrap items-center gap-6">
					<DemoLabel label="With items">
						<NotificationsMenu items={DEMO_NOTIFICATIONS} />
					</DemoLabel>
					<DemoLabel label="Empty">
						<NotificationsMenu items={[]} />
					</DemoLabel>
					<DemoLabel label="Loading">
						<NotificationsMenu items={[]} isLoading />
					</DemoLabel>
					<DemoLabel label="Error">
						<NotificationsMenu items={[]} isError onRetry={() => undefined} />
					</DemoLabel>
				</div>
			</PageSection>

			<Separator />

			{/* ─── SIDEBAR ─── */}
			<PageSection
				title="Sidebar"
				description='The app shell&apos;s primary nav with an emerald active item. AppShell defaults to the dark tone (a dark sidebar in both themes, ref-001); sidebarTone="theme" follows the page theme. Shown as the real component without its viewport-pinned/mobile behavior.'
			>
				<div className="flex flex-wrap gap-6">
					<div className="space-y-2">
						<p className="text-xs text-muted-foreground">sidebarTone=&quot;dark&quot; (default)</p>
						<div data-sidebar-tone="dark">
							<SidebarNavDemo />
						</div>
					</div>
					<div className="space-y-2">
						<p className="text-xs text-muted-foreground">sidebarTone=&quot;theme&quot;</p>
						<SidebarNavDemo />
					</div>
				</div>
			</PageSection>
		</div>
	)
}

const demoLink = <a href="#notifications" onClick={(e) => e.preventDefault()} />

const DEMO_NOTIFICATIONS: NotificationMenuItem[] = [
	{
		id: 'low',
		title: '3 materials below minimum',
		location: 'Central Warehouse',
		icon: <AlertTriangleIcon />,
		tone: 'warning',
		render: demoLink,
	},
	{
		id: 'transfer',
		title: '1 transfer on the way in',
		location: 'Kedai Kopi Nusantara',
		icon: <TruckIcon />,
		tone: 'info',
		render: demoLink,
	},
	{
		id: 'receipt',
		title: '2 draft goods receipts',
		location: 'Central Warehouse',
		icon: <InboxIcon />,
		render: demoLink,
	},
]

function DemoLabel({ label, children }: { label: string; children: ReactNode }) {
	return (
		<div className="flex items-center gap-2 text-xs text-muted-foreground">
			{children}
			{label}
		</div>
	)
}

/** Static copy of AppHeader: the real one reads the router location and the signed-in user's nav. */
function AppHeaderDemo() {
	return (
		<div className="flex h-12 max-w-3xl min-w-0 items-center gap-2 rounded-lg border bg-background px-3">
			<PanelLeftIcon aria-hidden className="size-4 text-muted-foreground" />
			<Separator orientation="vertical" className="mr-2 h-4" />
			<Breadcrumb className="min-w-0">
				<BreadcrumbList>
					<BreadcrumbItem className="hidden sm:inline-flex">Inventory</BreadcrumbItem>
					<BreadcrumbSeparator className="hidden sm:inline-flex" />
					<BreadcrumbItem className="min-w-0">
						<BreadcrumbPage className="truncate">Stock</BreadcrumbPage>
					</BreadcrumbItem>
				</BreadcrumbList>
			</Breadcrumb>
			<div className="ml-auto hidden items-center gap-1.5 text-xs text-muted-foreground md:flex">
				<SearchIcon aria-hidden className="size-3.5" />
				Search
				<KbdGroup>
					<Kbd>⌘</Kbd>
					<Kbd>K</Kbd>
				</KbdGroup>
			</div>
		</div>
	)
}

const SIDEBAR_DEMO_ITEMS = [
	{ id: 'dashboard', label: 'Dashboard', icon: LayoutDashboardIcon },
	{ id: 'stock', label: 'Stock', icon: BoxesIcon },
	{ id: 'transfers', label: 'Stock transfers', icon: TruckIcon },
	{ id: 'settings', label: 'Settings', icon: SettingsIcon },
] as const

function SidebarNavDemo() {
	const [active, setActive] = useState<string>('stock')

	return (
		<div className="h-80 w-64 overflow-hidden rounded-lg border">
			<SidebarProvider className="h-full min-h-0" defaultOpen>
				<Sidebar collapsible="none" className="h-full">
					<SidebarHeader>
						<div className="flex h-8 items-center gap-2 px-2">
							<div className="flex size-6 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
								<StoreIcon className="size-3.5" />
							</div>
							<span className="truncate text-sm font-semibold">Ikki ERP</span>
						</div>
					</SidebarHeader>
					<SidebarContent>
						<SidebarGroup>
							<SidebarGroupLabel>Operations</SidebarGroupLabel>
							<SidebarGroupContent>
								<SidebarMenu>
									{SIDEBAR_DEMO_ITEMS.map((item) => (
										<SidebarMenuItem key={item.id}>
											<SidebarMenuButton
												isActive={active === item.id}
												onClick={() => setActive(item.id)}
											>
												<item.icon />
												<span>{item.label}</span>
											</SidebarMenuButton>
										</SidebarMenuItem>
									))}
								</SidebarMenu>
							</SidebarGroupContent>
						</SidebarGroup>
					</SidebarContent>
					<SidebarFooter>
						<div className="flex items-center gap-2 rounded-md px-2 py-1.5">
							<div className="flex size-6 shrink-0 items-center justify-center rounded-full bg-sidebar-accent text-xs font-medium text-sidebar-accent-foreground">
								BS
							</div>
							<div className="min-w-0">
								<p className="truncate text-xs font-medium text-sidebar-foreground">Budi Santoso</p>
								<p className="truncate text-xs text-sidebar-foreground/60">Warehouse Staff</p>
							</div>
						</div>
					</SidebarFooter>
				</Sidebar>
			</SidebarProvider>
		</div>
	)
}

function PageTabsDemo() {
	const TABS = ['info', 'stock', 'history', 'pricing'] as const
	const search = Route.useSearch()
	const navigate = Route.useNavigate()
	const [activeTab, setActiveTab] = usePageTabs(search, navigate, 'tab', 'info', TABS)

	return (
		<div className="space-y-4">
			<PageTabs
				tabs={[
					{ id: 'info', label: 'Info' },
					{ id: 'stock', label: 'Stock', count: 3 },
					{ id: 'history', label: 'History', count: 24 },
					{ id: 'pricing', label: 'Pricing' },
				]}
				activeTab={activeTab}
				onTabChange={setActiveTab}
			/>
			<div role="tabpanel" id={pageTabPanelId(activeTab)} aria-labelledby={`tab-${activeTab}`}>
				<p className="text-sm text-muted-foreground">
					Active tab: <span className="font-medium text-foreground">{activeTab}</span> (
					<kbd className="px-1.5 py-0.5 text-xs bg-muted rounded font-mono ml-2">
						?tab={activeTab}
					</kbd>
					)
				</p>
				<p className="text-xs text-muted-foreground mt-1">
					Try clicking tabs — the URL updates. Refresh to restore state.
				</p>
			</div>
		</div>
	)
}
