import { Outlet, createFileRoute, isRedirect, redirect } from '@tanstack/react-router'

import { z } from 'zod'

import { getStoredToken } from '@/lib/api/client.ts'
import { queryClient } from '@/lib/tanstack-query.ts'

import { authMeQuery } from '@/features/auth/api.ts'
import { AuthLayout } from '@/features/auth/components/auth-layout.tsx'

/** Pathless layout for public auth pages (`/login`). Signed-in visitors are bounced out. */
export const Route = createFileRoute('/_auth')({
	validateSearch: z.object({
		/** Where to send the user after signing in; set by `_authenticated`'s
		 * `beforeLoad` (or a forced logout) when it bounced them here. */
		redirect: z.string().optional().catch(''),
	}),
	beforeLoad: async ({ search }) => {
		// Do not probe a protected endpoint for an unauthenticated visitor.
		if (!getStoredToken()) return
		try {
			const data = await queryClient.fetchQuery(authMeQuery.queryOptions())
			if (data?.data?.user) throw redirect({ to: search.redirect || '/' })
		} catch (error) {
			if (isRedirect(error)) throw error
			// 401 or network error: let the user stay on the auth page.
		}
	},
	component: () => (
		<AuthLayout>
			<Outlet />
		</AuthLayout>
	),
})
