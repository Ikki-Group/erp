// @vitest-environment jsdom
import type { ComponentType } from 'react'

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

import { Route } from './index'

type Kind = 'overview' | 'trends' | 'stock' | 'transfer' | 'opname' | 'receiving' | 'audit'
type Result = { data?: unknown; isError?: boolean; isSuccess?: boolean }

const mocks = vi.hoisted(() => ({
	granted: new Set<string>(),
	access: {} as Record<string, string[]>,
	consolidated: true,
	results: {} as Partial<Record<string, Result>>,
	enabled: {} as Record<string, boolean>,
	refetch: {} as Record<string, () => void>,
}))

const kindOf = (key: unknown): Kind => {
	const text = JSON.stringify(key)
	const kind = (
		['overview', 'trends', 'stock', 'transfer', 'opname', 'receiving', 'audit'] as const
	).find((name) => text.includes(name))
	if (!kind) throw new Error(`unexpected query ${text}`)
	return kind
}

vi.mock(import('@tanstack/react-router'), async (importOriginal) => ({
	...(await importOriginal()),
	createFileRoute: (() => (options: object) => ({ options })) as never,
	Link: ((props: object) => <a {...props} />) as never,
}))
vi.mock(import('@tanstack/react-query'), async (importOriginal) => ({
	...(await importOriginal()),
	useQuery: ((options: { queryKey?: unknown; enabled?: boolean }) => {
		const kind = kindOf(options.queryKey)
		const enabled = options.enabled !== false
		mocks.enabled[kind] = enabled
		mocks.refetch[kind] ??= vi.fn<() => void>()
		const result = enabled ? (mocks.results[kind] ?? {}) : {}
		return {
			data: result.data,
			isError: result.isError ?? false,
			isSuccess: result.isSuccess ?? result.data !== undefined,
			isLoading: false,
			refetch: mocks.refetch[kind],
		}
	}) as never,
}))
vi.mock('@/components/shared/permission-gate.tsx', () => ({
	usePermissionCheck: ({ permission }: { permission: string }) => mocks.granted.has(permission),
}))
vi.mock('@/providers/auth-provider.tsx', () => ({
	useAuth: () => ({ access: mocks.access, user: { name: 'Ana' } }),
}))
vi.mock('@/providers/location-provider.tsx', () => ({
	useLocationContext: () => ({
		activeLocation: mocks.consolidated ? null : { id: 1, name: 'Central Warehouse' },
		isConsolidated: mocks.consolidated,
		locations: [],
	}),
}))

const DashboardPage = (Route as unknown as { options: { component: ComponentType } }).options
	.component

function site(id: number, counts: { transfersInTransit?: number; low?: number } = {}) {
	return {
		id,
		code: `L${id}`,
		name: `Location ${id}`,
		type: 'warehouse',
		isActive: true,
		staff: 1,
		transfersInTransit: counts.transfersInTransit ?? 0,
		draftReceivings: 0,
		openOpnames: 0,
		stock: { negative: 0, out: 0, low: counts.low ?? 0 },
		openShifts: 0,
		salesToday: { orders: 0, revenue: '0' },
	}
}
const overview = (...sites: ReturnType<typeof site>[]) => ({
	data: { data: { businessDate: '2026-12-28', sites } },
})
const failed: Result = { isError: true }

afterEach(() => {
	cleanup()
	mocks.granted = new Set()
	mocks.access = {}
	mocks.consolidated = true
	mocks.results = {}
	mocks.enabled = {}
	mocks.refetch = {}
})

// ─── A tile shows when its permission is held at any location ───

it('shows a count for a permission held only at another location, in All locations mode', () => {
	mocks.granted = new Set(['company.read'])
	mocks.access = { '3': ['transfer.read'] }
	mocks.results.overview = overview(site(3, { transfersInTransit: 2, low: 4 }))
	render(<DashboardPage />)
	expect(screen.getByText('Transfers in transit')).toBeTruthy()
	expect(screen.queryByText('Materials below minimum')).toBeNull()
})

it('shows the count at a location where the permission is held only elsewhere', () => {
	mocks.consolidated = false
	mocks.granted = new Set(['company.read'])
	mocks.access = { '3': ['transfer.read'] }
	mocks.results.overview = overview(site(1, { transfersInTransit: 2 }), site(3))
	render(<DashboardPage />)
	expect(screen.getByText('Transfers in transit')).toBeTruthy()
})

it('shows the sales tiles for order.read at any location, in All locations mode', () => {
	mocks.access = { '1': ['order.read'] }
	mocks.results.trends = failed
	render(<DashboardPage />)
	expect(mocks.enabled.trends).toBe(true)
	expect(screen.getByText("Could not load today's sales.")).toBeTruthy()
})

// ─── A per-location detail needs the permission at the active location ───

it('runs no list query at a location without the permission there', () => {
	mocks.consolidated = false
	mocks.granted = new Set(['company.read'])
	mocks.access = {
		'3': ['stock.read', 'transfer.read', 'opname.read', 'receiving.read', 'order.read'],
	}
	mocks.results.overview = overview(site(1))
	render(<DashboardPage />)
	for (const kind of ['stock', 'transfer', 'opname', 'receiving', 'trends', 'audit'])
		expect(mocks.enabled[kind]).toBe(false)
})

it('runs the list query at a location with the permission there', () => {
	mocks.consolidated = false
	mocks.granted = new Set(['transfer.read'])
	mocks.access = { '1': ['transfer.read'] }
	mocks.results.transfer = { data: { data: [], meta: { total: 3 } } }
	render(<DashboardPage />)
	expect(mocks.enabled.transfer).toBe(true)
	expect(screen.getByText('Transfers in transit')).toBeTruthy()
})

// ─── Overview tiles show an error state with retry instead of 0 ───

it('shows the queue error with retry when the overview fails in All locations mode', () => {
	mocks.granted = new Set(['company.read'])
	mocks.access = { '1': ['stock.read'] }
	mocks.results.overview = failed
	render(<DashboardPage />)
	expect(screen.getByText('Could not load the queue.')).toBeTruthy()
	expect(screen.queryByText(/Nothing needs attention/u)).toBeNull()
	fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
	expect(mocks.refetch.overview).toHaveBeenCalled()
})

it('shows the queue error when a kind has no list here and the overview fails', () => {
	mocks.consolidated = false
	mocks.granted = new Set(['company.read', 'stock.read'])
	mocks.access = { '1': ['stock.read'], '3': ['transfer.read'] }
	mocks.results.overview = failed
	mocks.results.stock = { data: { data: [], meta: { total: 0 } } }
	render(<DashboardPage />)
	expect(screen.getByText('Could not load the queue.')).toBeTruthy()
})

it('uses the list total at a location when the overview fails and every list runs here', () => {
	mocks.consolidated = false
	mocks.granted = new Set(['company.read', 'stock.read'])
	mocks.access = { '1': ['stock.read'] }
	mocks.results.overview = failed
	mocks.results.stock = { data: { data: [], meta: { total: 2 } } }
	render(<DashboardPage />)
	expect(screen.queryByText('Could not load the queue.')).toBeNull()
	expect(screen.getByText('Materials below minimum')).toBeTruthy()
})

it('retries a failed list and the overview from the queue error', () => {
	mocks.consolidated = false
	mocks.granted = new Set(['company.read', 'receiving.read'])
	mocks.access = { '1': ['receiving.read'] }
	mocks.results.overview = failed
	mocks.results.receiving = failed
	render(<DashboardPage />)
	fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
	expect(mocks.refetch.overview).toHaveBeenCalled()
	expect(mocks.refetch.receiving).toHaveBeenCalled()
})

it('shows the sales error with retry instead of zero sales', () => {
	mocks.consolidated = false
	mocks.granted = new Set(['order.read'])
	mocks.access = { '1': ['order.read'] }
	mocks.results.trends = failed
	render(<DashboardPage />)
	expect(screen.queryByText('Sales today')).toBeNull()
	fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
	expect(mocks.refetch.trends).toHaveBeenCalled()
})
