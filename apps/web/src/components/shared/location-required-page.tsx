import type { ReactNode } from 'react'

import { MapPinIcon } from 'lucide-react'

import { EmptyState } from '@/components/ikki/empty-state'

import { Button } from '@/components/ui/button'

import { PageShell } from './page-shell'
import { useLocationContext } from '@/providers/location-provider.tsx'

export interface LocationRequiredPageProps {
	title: string
	description?: string
	message?: string
	icon?: ReactNode
	children?: ReactNode
}

/** One-click location buttons for empty states shown while no location is active. */
export function LocationChoices() {
	const { locations, switchLocation } = useLocationContext()
	if (locations.length === 0) return null
	return (
		<div className="flex max-w-md flex-wrap justify-center gap-2">
			{locations.map((location) => (
				<Button
					key={location.id}
					size="sm"
					variant="outline"
					onClick={() => switchLocation(location.id)}
				>
					<MapPinIcon />
					{location.name}
				</Button>
			))}
		</div>
	)
}

/** Guards location-dependent pages while keeping their page chrome consistent. */
export function LocationRequiredPage({
	title,
	description,
	message = 'Select an active location to continue.',
	icon,
	children,
}: LocationRequiredPageProps) {
	return (
		<PageShell title={title} description={description}>
			{children ?? (
				<EmptyState
					title="Select a location"
					description={message}
					icon={icon ?? <MapPinIcon />}
					action={<LocationChoices />}
				/>
			)}
		</PageShell>
	)
}
