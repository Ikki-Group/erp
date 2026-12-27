# Architecture

High-level architecture and technology decisions for the Ikki ERP web frontend.

> **Status:** Implemented. The app is a client-side React SPA (Vite + TanStack Router + TanStack Query + shadcn/ReUI). Data-fetching follows the redesign in ADR-0015/0016 (loader prefetch + Suspense, freshness tiers, location-scoped cache).

## Tech Stack

| Layer         | Choice                                                                               |
| ------------- | ------------------------------------------------------------------------------------ |
| Framework     | React 19 (client SPA — **not** TanStack Start / SSR)                                 |
| Bundler       | Vite 8                                                                               |
| Routing       | TanStack Router (file-based, code-splitting, `RouterProvider` mounted in `main.tsx`) |
| Data Fetching | TanStack Query                                                                       |
| Forms         | TanStack Form + Zod adapter                                                          |
| Tables        | TanStack Table + ReUI DataGrid                                                       |
| HTTP Client   | Native fetch wrapper                                                                 |
| Styling       | Tailwind CSS 4                                                                       |
| Components    | ReUI (primary) + shadcn/base-ui (fallback)                                           |
| Icons         | Lucide React                                                                         |
| Validation    | Zod 4 (same version as server)                                                       |
| Linting       | oxlint                                                                               |
| Formatting    | oxfmt                                                                                |
| Testing       | Vitest + Testing Library                                                             |

## Layer Diagram

```
┌─────────────────────────────────────────────────────────┐
│                      Route Layer                         │
│  File-based routes (TanStack Router)                     │
│  Responsible for: layout, auth guards, data prefetching  │
└────────────────────────┬────────────────────────────────┘
                         │ imports
┌────────────────────────▼────────────────────────────────┐
│                    Feature Layer                          │
│  src/features/{module}/                                   │
│  Responsible for: page components, module-specific UI     │
└────────────────────────┬────────────────────────────────┘
                         │ uses
┌────────────────────────▼────────────────────────────────┐
│                     API Layer                             │
│  defineQuery / defineMutation / defineResource            │
│  Responsible for: HTTP calls, Zod validation, cache keys  │
└────────────────────────┬────────────────────────────────┘
                         │ calls
┌────────────────────────▼────────────────────────────────┐
│                   HTTP Layer                              │
│  Native fetch wrapper (src/lib/api/)                      │
│  Responsible for: base URL, auth + location headers, errors  │
└────────────────────────┬────────────────────────────────┘
                         │
                    ── network ──
                         │
┌────────────────────────▼────────────────────────────────┐
│              Server (apps/server — Elysia)                │
└─────────────────────────────────────────────────────────┘
```

## Key Architectural Decisions

### Authentication: Bearer token

The web app and API are cross-origin, so auth uses a bearer token, not cookies (ADR-0018 keeps the session in the DB with a cache in front).

- `POST /auth/login` returns `{ token, user, locations }`. The token is stored in `localStorage` (`ikki-session-token`, `lib/api/client.ts`).
- Every request sends `Authorization: Bearer <token>` and `X-Platform: web`.
- `GET /auth/me` returns the current user, permissions and accessible locations.
- `POST /auth/logout` revokes the session server-side. A 401 on any request clears the token and redirects to `/login` (see `04-state-management.md`).

### Location scoping: header plus key partitioning

Location is the operational unit. The server does not keep an active location in the session; each request carries it.

1. The active location lives in React context (`providers/location-provider.tsx`) and `localStorage` (`ikki-active-location-id`). `null` means the consolidated "all my locations" view.
2. `lib/api/client.ts` adds `X-Location-ID: <id>` to every request when a location is active. Requests that name a `locationId` in the query or body override it (server rule: `docs/server/05-authz-rbac.md`).
3. Location-scoped queries fold the active location into their query key (`{ loc }` segment), so a switch is a natural cache miss. There is no blanket invalidation (ADR-0015).
4. There is no `?loc=` URL parameter and no `switch-location` endpoint.

`activeLocationId: null` means "all the user's accessible locations": the server filters by the user's assignments, not all system locations.

### Data Fetching: TanStack Query as Server State

All server state lives in TanStack Query cache. No duplication in local state. See ADR-0015 (query keys + location-scoped cache) and ADR-0016 (error boundary + freshness tiers) for the normative decisions.

- Query client injected into router context; route `loader`s prefetch via `context.queryClient.ensureQueryData(endpoint.queryOptions(args))`, and components read the same options with `useSuspenseQuery` (via `suspenseOptions()`), so loading/error live at the route boundary (`pendingComponent`/`errorComponent`).
- `QueryClientProvider` wraps the component tree.
- Mutations declare `invalidates` (auto-invalidation on success). Freshness is a **named tier** (`static`/`standard`/`session`/`volatile`/`realtime`), not a raw `staleTime`.

### API Layer

Core abstractions in `src/lib/api/`:

- `defineQuery` — typed query endpoint; accepts a `tier` and a `locationScoped` flag.
- `defineMutation` — typed mutation with declarative (resolver-based) invalidation.
- `defineResource` — CRUD sugar (list/detail/create/update/remove); non-CRUD resources compose extra endpoints on the resource's exported `keys`.
- `createResourceKeys(feature, resource, { locationScoped })` — the single canonical query-key factory, producing structured `[feature, resource, kind, params]` keys (with a `{ loc }` segment when location-scoped).

> Migration state: some features use `createResourceKeys` (the canonical factory) and others still use `createQueryKeys` with hand-rolled key objects. Use `createResourceKeys` for new resources and when touching an old one. Both are live code.

### Component Strategy: ReUI Primary

ReUI registry is the primary source for complex components (data grids, forms, navigation). Shadcn/base-ui primitives (already installed: button, dialog, table, sidebar, etc.) serve as the fallback for anything ReUI doesn't cover.

## Key Libraries (installed)

`@tanstack/react-query` + devtools (server state), `zod` v4 (validation/DTOs/form schemas), `@tanstack/react-form` (forms, with the in-repo Zod bridge in `lib/form`), `@tanstack/react-table` + ReUI DataGrid (tables), `@tanstack/react-router` + devtools (routing).

## Router wiring (current)

- `main.tsx` mounts `<RouterProvider router={getRouter()} />` — a plain client SPA render, **not** TanStack Start. There is no `shellComponent` and no SSR.
- `getRouter()` (`router.tsx`) injects the `queryClient` into router context, so route `loader`s reach it as `context.queryClient`. `defaultPreload: 'intent'`, `defaultPreloadStaleTime: 0` (TanStack Query owns freshness).
- `__root.tsx` uses `component` (the SPA `RootComponent`) and wraps the tree in `QueryClientProvider` + the app providers.
## Bundle size
`autoCodeSplitting` moves each route's `component` into its own chunk, but route options (`validateSearch`, `staticData`, `beforeLoad`, `loader`) and everything they import stay in the main `index-*.js` chunk, which every page loads first. Tree-shaking is global: a module lives in one chunk with every export any page uses, so one static import from the main chunk pulls the whole module and its dependencies in.
- Route option code imports only non-UI modules: `listSearchSchema` from `@/components/data-table/list-search.ts` (not the `@/components/data-table` barrel, which brings TanStack Table and the DataGrid), feature search schemas from their own `*-search.ts` files (`features/audit/audit-search.ts`, `features/iam/location-staff-search.ts`), DTO schemas from `features/<x>/dto`. A search schema never lives next to columns or components.
- The main chunk is about 683 kB (216 kB gzip): react-dom 206 kB, Base UI plus Floating UI about 135 kB (the root mounts `Toaster`, `TooltipProvider`, `Confirm`, `ConfirmInput` and `FormDialog`, so the shared `ui/dialog`, `ui/tooltip`, `ui/toast` modules land there), zod 90 kB, TanStack Router 66 kB, TanStack Query 35 kB, `cn` 26 kB. Vite still prints its 500 kB warning for it.
- The app shell and the dashboard (`/`, the first page after login) import component files directly, never the `@/components/ikki`, `@/components/shared` or `@/components/data-table` barrels. A barrel puts every module it re-exports into one shared chunk, so one barrel import from the shell loaded recharts (331 kB, via `kpi-strip`) and the ResourceGrid table code (172 kB). Tone classes the shell needs live in `ikki/kpi-tone.ts`, apart from recharts. The dashboard charts load with `React.lazy` after the first paint, and the Cmd+K menu (cmdk and its Radix dialog, about 66 kB) loads on its first open (`useCommandShortcut` lives in `ikki/command-shortcut.ts`). Static initial JS for `/` went from 1,713,455 B to 863,809 B; a cold load of `/` in the browser, chart included, went from 1,713,419 B to 1,226,269 B of decoded JS.
- No vendor `manualChunks`/`advancedChunks`: they move bytes between files that all load at startup without cutting initial JS.
- To see what is in the chunk: `bunx --bun vite build --sourcemap --outDir /tmp/ikki-web-sm`, then `bunx --bun source-map-explorer /tmp/ikki-web-sm/assets/index-*.js --no-border-checks` (neither is a project dependency).

## What the Frontend Does NOT Own

- Business logic validation — server enforces all rules
- Permission enforcement — server rejects unauthorized requests
- Data transformation — server returns ready-to-display DTOs
- Location access control — server scopes by session

The frontend's job: present data, collect input, navigate, provide responsive feedback.

---

**Next:** [02-project-structure.md](./02-project-structure.md) — Folder conventions and feature module organization.
