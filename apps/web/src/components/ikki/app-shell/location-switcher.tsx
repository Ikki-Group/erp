import { CheckIcon, ChevronsUpDownIcon, MapPinIcon } from 'lucide-react'

import { Button } from '@/components/ui/button'
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

import { useLocationContext } from '@/providers/location-provider.tsx'

/**
 * Active location switcher, always visible in the header. e2e `selectLocation`
 * relies on this being the only button whose name contains the location name.
 */
export function LocationSwitcher() {
	const { activeLocation, locations, isConsolidated, switchLocation } = useLocationContext()
	const displayLocation = isConsolidated
		? 'All locations'
		: (activeLocation?.name ?? 'All locations')
	return (
		<>
			<DropdownMenu>
				<DropdownMenuTrigger
					render={
						<Button
							variant="outline"
							className="max-w-[11rem] gap-1.5 sm:max-w-[16rem]"
							aria-label={`Location: ${displayLocation}`}
						/>
					}
				>
					<MapPinIcon className="text-primary" />
					<span className="truncate">{displayLocation}</span>
					<ChevronsUpDownIcon className="text-muted-foreground" />
				</DropdownMenuTrigger>
				<DropdownMenuContent align="end" sideOffset={8} className="min-w-56">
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
		</>
	)
}
