import { Outlet, createFileRoute, isRedirect, redirect, useLocation } from '@tanstack/react-router'

import { useRouteAccess } from '@/lib/route-access.ts'
import { queryClient } from '@/lib/tanstack-query.ts'

import { AppShell } from '@/components/ikki/app-shell'
import { AppBootScreen } from '@/components/shared/app-boot-screen.tsx'
import { NoPermissionPage } from '@/components/shared/no-permission-page.tsx'
import { NotFound } from '@/components/shared/not-found'

import { NoAccessLayout, NoAccessScreen } from '@/features/account/components/no-access.tsx'
import { hasNoAccess } from '@/features/account/no-access.ts'
import { authMeQuery } from '@/features/auth/api.ts'
import { HeaderNotifications } from '@/features/company/components/header-notifications.tsx'

import { useAuth } from '@/providers/auth-provider.tsx'
import { LocationProvider } from '@/providers/location-provider.tsx'

export const Route = createFileRoute('/_authenticated')({
	beforeLoad: async ({ location }) => {
		try {
			// `ensureQueryData` is a "has this ever been checked" gate, not a
			// per-navigation re-verification: on cold boot the cache is empty, so
			// this performs a real fetch; on every subsequent client-side
			// navigation under `_authenticated/*` the cache already holds the
			// result and this returns it synchronously with zero network calls.
			// The actual
			// "is my session still valid" watchdog is `AuthProvider`'s own
			// `useQuery(authMeQuery)`, which reacts to the `session` freshness
			// tier + window-focus/reconnect — not this call.
			const data = await queryClient.ensureQueryData(authMeQuery.queryOptions())
			if (!data?.data?.user) {
				throw redirect({ to: '/login', search: { redirect: location.href } })
			}
		} catch (error) {
			if (isRedirect(error)) throw error
			// Auth failed (401, network) → redirect to login, remembering where
			// the user was headed so they land back there after signing in again.
			throw redirect({ to: '/login', search: { redirect: location.href } })
		}
	},
	pendingComponent: () => <AppBootScreen />,
	notFoundComponent: () => <NotFound />,
	component: AuthenticatedLayout,
})

function AuthenticatedLayout() {
	const { locations, user, isOwner, globalPermissions } = useAuth()
	const onAccountPage = useLocation({ select: (l) => l.pathname.startsWith('/account') })

	// Query is guaranteed by beforeLoad; guard for type safety
	if (!user) return null

	// Nothing to navigate to: show the explanation instead of the app. "My account"
	// stays reachable so the user can still change their password.
	if (hasNoAccess({ isOwner, locations, globalPermissions })) {
		return <NoAccessLayout>{onAccountPage ? <Outlet /> : <NoAccessScreen />}</NoAccessLayout>
	}

	return (
		<LocationProvider locations={locations}>
			<AppShell headerActions={<HeaderNotifications />}>
				<GuardedOutlet />
			</AppShell>
		</LocationProvider>
	)
}

/** Inside LocationProvider so the check sees the active location's permissions. */
function GuardedOutlet() {
	const access = useRouteAccess()
	return access.allowed ? <Outlet /> : <NoPermissionPage anyOf={access.denied} />
}
