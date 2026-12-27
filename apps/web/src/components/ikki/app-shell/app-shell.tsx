import { lazy, Suspense, useCallback, useLayoutEffect, useState } from 'react'
import type { ReactNode } from 'react'

import { useLocation, useNavigate } from '@tanstack/react-router'

import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar'

import type { CommandAction } from '../command-menu'
import { useCommandShortcut } from '../command-shortcut.ts'
import { AppHeader } from './app-header'
import { AppSidebar } from './app-sidebar'
import { useVisibleNavGroups } from './nav'
import { PosShell } from './pos-shell'

// cmdk and its dialog load on the first Cmd+K or search click, not on first paint.
const CommandMenu = lazy(() =>
	import('../command-menu').then((module) => ({ default: module.CommandMenu })),
)

interface AppShellProps {
	children: ReactNode
	/** Header controls rendered before the theme toggle (e.g. notifications). */
	headerActions?: ReactNode
	/**
	 * `dark` (default, ref-001): a dark sidebar in both themes. `theme`: the sidebar
	 * follows the page theme. Set on <html> because the mobile sidebar is a portaled sheet.
	 */
	sidebarTone?: 'dark' | 'theme'
}

export function AppShell({ children, headerActions, sidebarTone = 'dark' }: AppShellProps) {
	// Layout effect: applied before the first paint, so a light sidebar never flashes.
	useLayoutEffect(() => {
		const root = document.documentElement
		root.dataset.sidebarTone = sidebarTone
		return () => {
			delete root.dataset.sidebarTone
		}
	}, [sidebarTone])
	const [commandOpen, setCommandOpen] = useState(false)
	// Mounted from the first open on, so the close animation still runs.
	const [commandUsed, setCommandUsed] = useState(false)
	const openCommand = useCallback(() => {
		setCommandUsed(true)
		setCommandOpen(true)
	}, [])
	useCommandShortcut(openCommand)
	const navigate = useNavigate()
	const pathname = useLocation({ select: (location) => location.pathname })
	// Navigation actions come from the same permission-filtered tree the sidebar renders.
	const actions: CommandAction[] = useVisibleNavGroups().flatMap((group) =>
		group.items.map((item) => ({
			id: `nav:${item.href}`,
			label: item.title,
			group: group.label,
			icon: <item.icon />,
			keywords: [item.href],
			onSelect: () => navigate({ to: item.href }),
		})),
	)

	const commandMenu = commandUsed && (
		<Suspense fallback={null}>
			<CommandMenu
				open={commandOpen}
				onOpenChange={setCommandOpen}
				actions={actions}
				placeholder="Search pages…"
			/>
		</Suspense>
	)
	// Checkout gets its own workspace: no sidebar, location and shift always visible.
	if (pathname === '/pos/new-order') {
		return (
			<>
				<PosShell onOpenCommand={openCommand}>{children}</PosShell>
				{commandMenu}
			</>
		)
	}
	return (
		<SidebarProvider className="h-svh min-h-0 overflow-hidden">
			<a
				href="#main-content"
				className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-background focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:shadow-md focus:ring-1 focus:ring-ring"
			>
				Skip to content
			</a>
			<AppSidebar />
			<SidebarInset className="min-h-0 overflow-hidden contain-inline-size">
				<AppHeader onOpenCommand={openCommand} actions={headerActions} />
				<div
					id="main-content"
					tabIndex={-1}
					data-density={pathname.startsWith('/pos/') ? 'comfortable' : undefined}
					className="min-h-0 flex-1 overflow-y-auto p-4 contain-inline-size sm:p-6"
				>
					{children}
				</div>
			</SidebarInset>
			{commandMenu}
		</SidebarProvider>
	)
}
