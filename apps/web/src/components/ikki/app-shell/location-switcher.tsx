import { CheckIcon, ChevronsUpDownIcon, MapPinIcon } from 'lucide-react'

import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem } from '@/components/ui/sidebar'

import { useLocationContext } from '@/providers/location-provider.tsx'

/**
 * Active location switcher in the sidebar header. e2e `selectLocation` relies
 * on this being the only button whose name contains the location name.
 */
export function LocationSwitcher() {
	const { activeLocation, locations, isConsolidated, switchLocation } = useLocationContext()
	const displayLocation = isConsolidated
		? 'All locations'
		: (activeLocation?.name ?? 'All locations')

	return (
		<SidebarMenu>
			<SidebarMenuItem>
				<DropdownMenu>
					<DropdownMenuTrigger
						render={
							<SidebarMenuButton
								size="lg"
								tooltip={displayLocation}
								className="data-popup-open:bg-sidebar-accent data-popup-open:text-sidebar-accent-foreground"
							/>
						}
					>
						<MapPinIcon />
						<span className="grid min-w-0 flex-1 text-left leading-tight group-data-[collapsible=icon]:sr-only">
							<span className="text-xs text-muted-foreground">Location</span>
							<span className="truncate text-sm font-medium">{displayLocation}</span>
						</span>
						<ChevronsUpDownIcon className="ml-auto group-data-[collapsible=icon]:hidden" />
					</DropdownMenuTrigger>
					<DropdownMenuContent align="start" sideOffset={8} className="min-w-56">
						<DropdownMenuItem onClick={() => switchLocation(null)}>
							<span className="flex-1">All locations</span>
							{isConsolidated && <CheckIcon className="ml-2" />}
						</DropdownMenuItem>
						{locations.length > 0 && <DropdownMenuSeparator />}
						{locations.map((loc) => (
							<DropdownMenuItem key={loc.id} onClick={() => switchLocation(loc.id)}>
								<span className="flex-1">{loc.name}</span>
								{activeLocation?.id === loc.id && <CheckIcon className="ml-2" />}
							</DropdownMenuItem>
						))}
					</DropdownMenuContent>
				</DropdownMenu>
				{/* Screen reader announcement for location changes */}
				<div className="sr-only" aria-live="polite" aria-atomic="true">
					Active location: {displayLocation}
				</div>
			</SidebarMenuItem>
		</SidebarMenu>
	)
}
