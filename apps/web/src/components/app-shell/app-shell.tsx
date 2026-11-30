import { useState } from 'react'
import type { ReactNode } from 'react'

import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar'

import { CommandMenu } from './command-menu'
import { AppHeader } from './header'
import { SidebarNav } from './sidebar-nav'

interface AppShellProps {
	children: ReactNode
}

export function AppShell({ children }: AppShellProps) {
	const [commandOpen, setCommandOpen] = useState(false)

	return (
		<SidebarProvider className="h-svh min-h-0 overflow-hidden">
			<a
				href="#main-content"
				className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-background focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:shadow-md focus:ring-1 focus:ring-ring"
			>
				Lewati ke konten
			</a>
			<SidebarNav onOpenCommand={() => setCommandOpen(true)} />
			<SidebarInset className="min-h-0 overflow-hidden contain-inline-size">
				<AppHeader />
				<main
					id="main-content"
					tabIndex={-1}
					className="min-h-0 flex-1 overflow-y-auto p-4 contain-inline-size sm:p-6"
				>
					{children}
				</main>
			</SidebarInset>
			<CommandMenu open={commandOpen} onOpenChange={setCommandOpen} />
		</SidebarProvider>
	)
}
