import { Link } from '@tanstack/react-router'

import { HomeIcon, LockKeyholeIcon, MapPinIcon } from 'lucide-react'

import { IconTile } from '@/components/reui/icon-tile.tsx'

import { Button } from '@/components/ui/button'

import { useAuth } from '@/providers/auth-provider.tsx'
import { useLocationContext } from '@/providers/location-provider.tsx'

/**
 * Rendered by the `_authenticated` layout instead of the page when the route's
 * `staticData.anyOf` is not met. Offers the locations where the permission is held.
 */
export function NoPermissionPage({ anyOf }: { anyOf: readonly string[] }) {
	const { access } = useAuth()
	const { activeLocation, locations, switchLocation } = useLocationContext()
	const choices = locations.filter(
		(location) =>
			location.id !== activeLocation?.id &&
			anyOf.some((permission) => access[String(location.id)]?.includes(permission)),
	)
	let description = 'Your role does not include this page. Ask an administrator for access.'
	if (choices.length > 0) {
		description = activeLocation
			? `Your role at ${activeLocation.name} does not include this page. Switch to a location where it does.`
			: 'Pick a location where your role includes this page.'
	}

	return (
		<div className="mx-auto flex max-w-md flex-col items-center py-12 text-center">
			<IconTile variant="soft" size="lg" className="mb-4">
				<LockKeyholeIcon />
			</IconTile>
			<h1 className="font-heading text-lg font-semibold tracking-tight">
				{"You don't have access to this page"}
			</h1>
			<p className="mt-2 text-sm text-muted-foreground">{description}</p>
			<div className="mt-6 flex flex-wrap justify-center gap-2">
				{choices.map((location) => (
					<Button key={location.id} variant="outline" onClick={() => switchLocation(location.id)}>
						<MapPinIcon />
						{location.name}
					</Button>
				))}
				<Button
					variant={choices.length > 0 ? 'ghost' : 'outline'}
					nativeButton={false}
					render={<Link to="/" />}
				>
					<HomeIcon />
					Go to dashboard
				</Button>
			</div>
		</div>
	)
}
