import { Link } from '@tanstack/react-router'

import {
	ChevronsUpDownIcon,
	LogOutIcon,
	MonitorIcon,
	MoonIcon,
	SunIcon,
	UserIcon,
} from 'lucide-react'

import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuRadioGroup,
	DropdownMenuRadioItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem } from '@/components/ui/sidebar'

import { useAuth } from '@/providers/auth-provider.tsx'
import { useTheme } from '@/providers/theme-provider'

/** Signed-in user menu in the sidebar footer: theme, profile and sign out. */
export function UserMenu() {
	const { user, logout } = useAuth()
	const { theme, setTheme } = useTheme()
	const name = user?.name ?? 'User'
	const initials = user?.name
		? user.name
				.split(' ')
				.map((n) => n[0])
				.join('')
				.slice(0, 2)
				.toUpperCase()
		: '??'

	return (
		<SidebarMenu>
			<SidebarMenuItem>
				<DropdownMenu>
					<DropdownMenuTrigger
						aria-label={`Open user menu for ${name}`}
						render={
							<SidebarMenuButton
								size="lg"
								className="data-popup-open:bg-sidebar-accent data-popup-open:text-sidebar-accent-foreground"
							/>
						}
					>
						<Avatar size="sm">
							<AvatarFallback className="bg-sidebar-accent text-sidebar-accent-foreground">
								{initials}
							</AvatarFallback>
						</Avatar>
						<span className="grid min-w-0 flex-1 text-left leading-tight">
							<span className="truncate text-sm font-medium">{name}</span>
							{user?.email && (
								<span className="truncate text-xs text-sidebar-foreground/70">{user.email}</span>
							)}
						</span>
						<ChevronsUpDownIcon className="ml-auto" />
					</DropdownMenuTrigger>
					<DropdownMenuContent align="end" side="right" sideOffset={8} className="min-w-56">
						<DropdownMenuRadioGroup
							value={theme ?? 'system'}
							onValueChange={(value) => setTheme(value)}
						>
							<DropdownMenuLabel>Theme</DropdownMenuLabel>
							<DropdownMenuRadioItem value="light">
								<SunIcon />
								Light
							</DropdownMenuRadioItem>
							<DropdownMenuRadioItem value="dark">
								<MoonIcon />
								Dark
							</DropdownMenuRadioItem>
							<DropdownMenuRadioItem value="system">
								<MonitorIcon />
								System
							</DropdownMenuRadioItem>
						</DropdownMenuRadioGroup>
						<DropdownMenuSeparator />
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
			</SidebarMenuItem>
		</SidebarMenu>
	)
}
