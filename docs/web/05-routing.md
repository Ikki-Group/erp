# Routing

TanStack Router setup, layout routes, authentication guards, and location query param conventions.

> **Status:** Implemented. Client-side SPA (`RouterProvider` in `main.tsx`), `_authenticated` layout with an auth guard, and — on the migrated pilots (`location`, POS) — `loader` prefetch + `useSuspenseQuery` with `pendingComponent`/`errorComponent`. See ADR-0016 for the loader/Suspense/error policy.

## Router Configuration

This is a plain client SPA: `__root.tsx` uses `component` (not `shellComponent` — there is no TanStack Start / SSR), and `main.tsx` mounts `<RouterProvider router={getRouter()} />`. `getRouter()` injects `QueryClient` into router context:

```tsx
// router.tsx
import { createRouter } from '@tanstack/react-router'
import { QueryClient } from '@tanstack/react-query'
import { routeTree } from './routeTree.gen'

const queryClient = new QueryClient({
	/* see 04-state-management.md */
})

export function getRouter() {
	return createRouter({
		routeTree,
		context: { queryClient },
		scrollRestoration: true,
		defaultPreload: 'intent',
		defaultPreloadStaleTime: 0,
	})
}

declare module '@tanstack/react-router' {
	interface Register {
		router: ReturnType<typeof getRouter>
	}
}
```

Key settings:

- `context: { queryClient }` — available in every route's `beforeLoad`/`loader`.
- `defaultPreload: 'intent'` — prefetch on hover/focus for instant navigations.
- `scrollRestoration: true` — browser-native scroll position memory.

## Route Tree

```
routes/
├── __root.tsx                        ← providers, devtools, global head
├── _auth/
│   ├── route.tsx                     ← pathless layout: public auth shell
│   └── login.tsx                     ← /login
└── _authenticated/
    ├── route.tsx                     ← layout: auth guard + app shell
    ├── index.tsx                     ← dashboard
    ├── settings/
    │   ├── company.tsx
    │   ├── users.tsx
    │   └── roles.tsx
    ├── master/
    │   ├── locations.tsx
    │   ├── materials.tsx
    │   ├── uom.tsx
    │   ├── suppliers.tsx
    │   ├── menu.tsx
    │   ├── recipes.tsx
    │   └── payment-methods.tsx
    ├── pos/
    │   ├── orders.tsx
    │   ├── tables.tsx
    │   ├── shifts.tsx
    │   └── vouchers.tsx
    └── inventory/
        ├── stock.tsx
        ├── transfers.tsx
        ├── receiving.tsx
        └── opname.tsx
```

## Root Route (`__root.tsx`)

Wraps the entire app with providers and global UI:

```tsx
import { createRootRouteWithContext, Outlet } from '@tanstack/react-router'
import { QueryClientProvider } from '@tanstack/react-query'
import type { QueryClient } from '@tanstack/react-query'

import { AuthProvider } from '@/providers/auth-provider'
import { LocationProvider } from '@/providers/location-provider'
import { TooltipProvider } from '@/components/ui/tooltip'

interface RouterContext {
	queryClient: QueryClient
}

export const Route = createRootRouteWithContext<RouterContext>()({
	component: RootComponent,
})

function RootComponent() {
	const { queryClient } = Route.useRouteContext()

	return (
		<QueryClientProvider client={queryClient}>
			<AuthProvider>
				<LocationProvider>
					<TooltipProvider>
						<Outlet />
					</TooltipProvider>
				</LocationProvider>
			</AuthProvider>
		</QueryClientProvider>
	)
}
```

## Authentication Guard (`_authenticated/route.tsx`)

The `_authenticated` layout route protects all child routes. It checks auth state in `beforeLoad` and renders the app shell.

```tsx
import { createFileRoute, isRedirect, Outlet, redirect } from '@tanstack/react-router'

import { AppShell } from '@/components/ikki'
import { AppBootScreen } from '@/components/shared/app-boot-screen.tsx'
import { authMeQuery } from '@/features/auth/api'

export const Route = createFileRoute('/_authenticated')({
	beforeLoad: async ({ location }) => {
		try {
			const data = await queryClient.ensureQueryData(authMeQuery.queryOptions())
			if (!data?.data?.user) {
				throw redirect({ to: '/login', search: { redirect: location.href } })
			}
		} catch (error) {
			if (isRedirect(error)) throw error
			throw redirect({ to: '/login', search: { redirect: location.href } })
		}
	},
	pendingComponent: () => <AppBootScreen />,
	component: AuthenticatedLayout,
})
```

### How It Works

1. `beforeLoad` runs on every navigation into/within `_authenticated/*` — but `ensureQueryData` does **not** check `staleTime`: it fetches only when the cache holds no data at all (cold boot), and otherwise returns whatever's cached synchronously, no network call. So in practice this only performs a real check once per app load; `pendingComponent` (`AppBootScreen`) covers that one moment so cold boot shows an intentional loading screen instead of a blank flash.
2. The actual "is my session still valid" watchdog for the rest of the SPA session is `AuthProvider`'s own `useQuery(authMeQuery)` (see 04-state-management.md), which reacts to the `session` freshness tier (45s stale) plus window-focus/reconnect — this is what notices a session revoked elsewhere (another device via `/auth/sessions/revoke`, ADR-0018) without requiring a navigation.
3. On failure (401, network error, or no `user` in the response) → `throw redirect({ to: '/login', search: { redirect: location.href } })`, preserving the page the user was headed to.
4. On success → child routes render inside `AppShell`.

### After Login Navigation

`/login` declares `validateSearch: z.object({ redirect: z.string().optional().catch('') })` and uses the same `redirect` param on both sides of the round trip:

```tsx
// Already authenticated, bounced off /login → send them back where they were headed
beforeLoad: async ({ search }) => {
	if (!getStoredToken()) return
	const data = await queryClient.fetchQuery(authMeQuery.queryOptions())
	if (data?.data?.user) throw redirect({ to: search.redirect || '/' })
}

// After a fresh login submit → same target
const { redirect: redirectTo } = Route.useSearch()
await login({ username, password })
navigate({ to: redirectTo || '/', replace: true })
```

A forced logout (expired/revoked session, `AuthProvider`'s global `onAuthError`) sets the same `redirect` param from the current URL before navigating to `/login`, so re-authenticating after a mid-session kickout also returns the user to where they were — paired with a toast ("Sesi berakhir") so the bounce isn't silent.

## Permission guard
A route declares the permissions it needs in `staticData`; the user needs at least one of them (owners always pass):
```tsx
export const Route = createFileRoute('/_authenticated/settings/audit')({
	staticData: { anyOf: ['audit.read'] },
	component: AuditPage,
})
```
- `lib/route-access.ts` augments `StaticDataRouteOption` with `anyOf`, and holds the shared helpers: `useEffectivePermissions()` (global permissions plus those held at the active location), `canReach(anyOf, effective)`, and `useRouteAccess()`, which requires every matched route's `anyOf` to pass.
- `_authenticated/route.tsx` checks it once, inside `AppShell`: a denied route renders `NoPermissionPage` ("You don't have access to this page", buttons for locations where the permission is held, "Go to dashboard") instead of `<Outlet />`. The URL stays, so switching location re-runs the check.
- The sidebar and Cmd+K (`useVisibleNavGroups` in `components/ikki/app-shell/nav.ts`) filter with the same `canReach`, so a page is listed exactly when its route opens.
- Rule of thumb: list and detail routes take the read permission (the nav item's `anyOf`), `new` takes create, `edit` takes update. A page open to any signed-in user declares `staticData: { public: true }` instead: `/` (the dashboard gates each section itself), `/account` and `/demo`.
- The guard lets a route without `anyOf` through, so `bun run check:rules` (rule `route-declares-access`) fails any `_authenticated` route file that declares neither `anyOf` nor `public`. Only the `_authenticated/route.tsx` layout is exempt.
- This is UX, not security: the server enforces RBAC on every endpoint. In-page `PermissionGate` / `usePermissionCheck` still gate actions inside a page.
## App Shell Layout

The `_authenticated` layout renders the persistent app shell:

```
┌─────────────────────────────────────────────────────┐
│ Header                         [Location Switcher ▼] │
├──────────┬──────────────────────────────────────────┤
│ Sidebar  │                                          │
│          │  Page Content (<Outlet />)               │
│ Dashboard│                                          │
│ Master ▸ │                                          │
│ POS    ▸ │                                          │
│ Inventory│                                          │
│ Settings │                                          │
│          │                                          │
└──────────┴──────────────────────────────────────────┘
```

- **Sidebar:** Collapsible, grouped by domain (see 02-project-structure.md for groups).
- **Header:** Location switcher, user menu, breadcrumbs.
- **Content:** `<Outlet />` renders the active child route.

## Route Loaders (Data Prefetching)

A list route prefetches in a `loader` (keyed off validated search via `loaderDeps`) and the component reads the same options with `useSuspenseQuery`, so it renders guaranteed data with no `isLoading` branch — loading/error move to `pendingComponent`/`errorComponent`. This is the pattern proven on the `location` pilot (ADR-0016):

```tsx
const listQueryOptions = (search: ListSearch) =>
	locationResource.list.queryOptions({ page: search.page, limit: search.pageSize, q: search.q })

export const Route = createFileRoute('/_authenticated/master/locations/')({
	validateSearch: listSearchSchema,
	loaderDeps: ({ search }) => search,
	loader: ({ context, deps }) => context.queryClient.ensureQueryData(listQueryOptions(deps)),
	pendingComponent: () => <PageSkeleton />,
	errorComponent: ({ reset }) => <PageError onRetry={reset} />,
	component: LocationsPage,
})

function LocationsPage() {
	const search = Route.useSearch()
	// suspenseOptions() bridges UseQueryOptions → UseSuspenseQueryOptions (ADR-0016)
	const { data } = useSuspenseQuery(suspenseOptions(listQueryOptions(search)))
	// …
}
```

A detail route is the same shape, keyed off `params` instead of `search`.

### `validateSearch`

TanStack Router's search param validation. Uses Zod schemas to parse and validate URL search params. Invalid params get defaults.

```tsx
// URL: /master/materials?page=2&search=kopi
// validateSearch parses → { page: 2, search: 'kopi', limit: 20 }
```

## Location in routes

Routes do not carry the active location in the URL. Location-sensitive pages read it from `useLocationContext()` and show `LocationRequiredPage` when none is selected. The client sends it as `X-Location-ID`, and location-scoped query keys include it, so a location switch refetches on its own.

| Route                     | Needs an active location? |
| ------------------------- | ------------------------- |
| `/settings/*`             | No                        |
| `/master/uom`             | No                        |
| `/master/suppliers`       | No                        |
| `/master/materials`       | No (global list)          |
| `/master/menu`            | Yes                       |
| `/master/recipes`         | Yes                       |
| `/master/payment-methods` | Yes                       |
| `/pos/*`                  | Yes                       |
| `/inventory/*`            | Yes                       |
| `/` (dashboard)           | Optional                  |

## Pending and Error Components

TanStack Router supports route-level loading/error UI:

```tsx
export const Route = createFileRoute('/_authenticated/master/materials')({
	loader: ({ context, search }) => {
		/* ... */
	},
	pendingComponent: () => <PageSkeleton />,
	errorComponent: ({ error }) => <PageError error={error} />,
	component: MaterialsPage,
})
```

- `pendingComponent` — shown during `loader` execution (page-level skeleton).
- `errorComponent` — shown if `loader` throws (page-level error boundary).
- Loader-backed routes read with `useSuspenseQuery`, so page-level loading/error live entirely at the route boundary (`pendingComponent`/`errorComponent`). Mutations still surface their own errors inline within the page.

See [06-ui-patterns.md](./06-ui-patterns.md) for error/loading UI patterns.

## Not Found Route

Defined in `__root.tsx`:

```tsx
notFoundComponent: () => (
  <main className="container mx-auto p-4 pt-16">
    <h1>404</h1>
    <p>The requested page could not be found.</p>
  </main>
),
```

## Route Naming Conventions

| Convention                | Example                                  |
| ------------------------- | ---------------------------------------- |
| Layout route (no URL)     | `_authenticated/route.tsx` (underscore prefix) |
| Index route               | `index.tsx` in folder                    |
| Feature route             | `materials.tsx`, `orders.tsx`            |
| Nested with params        | `$orderId.tsx`                           |
| Route groups (no URL seg) | `_authenticated/` folder                 |

---

**Next:** [06-ui-patterns.md](./06-ui-patterns.md) — Component sources, forms, tables, and error/loading states.
