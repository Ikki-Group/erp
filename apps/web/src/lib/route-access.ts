import { useMatches } from '@tanstack/react-router'

import { useAuth } from '@/providers/auth-provider.tsx'
import { useLocationContext } from '@/providers/location-provider.tsx'

declare module '@tanstack/react-router' {
	interface StaticDataRouteOption {
		/** The page needs at least one of these permissions. Owners always pass. */
		anyOf?: readonly string[]
		/**
		 * Open to any signed-in user. Declares that a route without `anyOf` is open on
		 * purpose; `check:rules` fails an `_authenticated` route with neither.
		 */
		public?: true
	}
}

export interface EffectivePermissions {
	isOwner: boolean
	permissions: ReadonlySet<string>
}

/** Global permissions plus those held at the active location: what the user can do right now. */
export function useEffectivePermissions(): EffectivePermissions {
	const { access, globalPermissions, isOwner, permissions } = useAuth()
	const { activeLocation } = useLocationContext()
	return {
		isOwner,
		permissions: new Set([
			...globalPermissions,
			...permissions,
			...(activeLocation ? (access[String(activeLocation.id)] ?? []) : []),
		]),
	}
}

export function canReach(
	anyOf: readonly string[] | undefined,
	effective: EffectivePermissions,
): boolean {
	return (
		effective.isOwner || !anyOf || anyOf.some((permission) => effective.permissions.has(permission))
	)
}

/**
 * Checks every matched route's `staticData.anyOf` against the effective permissions.
 * `denied` is the first requirement that failed, so the caller can offer locations
 * where it is held.
 */
export function useRouteAccess():
	| { allowed: true }
	| { allowed: false; denied: readonly string[] } {
	const effective = useEffectivePermissions()
	const matches = useMatches()
	const denied = matches
		.map((match) => match.staticData.anyOf)
		.find((anyOf) => !canReach(anyOf, effective))
	return denied ? { allowed: false, denied } : { allowed: true }
}
