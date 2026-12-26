// @vitest-environment jsdom
import type { ComponentType } from 'react'

import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

import { Route } from './index'
const mocks = vi.hoisted(() => ({
	granted: new Set<string>(),
	access: {} as Record<string, string[]>,
	consolidated: true,
	queries: [] as { queryKey?: unknown; enabled?: boolean }[],
}))
vi.mock(import('@tanstack/react-router'), async (importOriginal) => ({
	...(await importOriginal()),
	createFileRoute: (() => (options: object) => ({ options })) as never,
	Link: ((props: object) => <a {...props} />) as never,
}))
vi.mock(import('@tanstack/react-query'), async (importOriginal) => ({
	...(await importOriginal()),
	useQuery: ((options: { queryKey?: unknown; enabled?: boolean }) => {
		mocks.queries.push(options)
		return { data: undefined, isLoading: false }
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
afterEach(() => {
	cleanup()
	mocks.consolidated = true
	mocks.queries = []
})
it('renders only the KPI tiles the user holds the permission for', () => {
	mocks.granted = new Set(['stock.read', 'receiving.read'])
	render(<DashboardPage />)
	expect(screen.getByText('Low stock')).toBeTruthy()
	expect(screen.getByText('Draft goods receipts')).toBeTruthy()
	expect(screen.queryByText('Stock transfers in transit')).toBeNull()
	expect(screen.queryByText('Active stock counts')).toBeNull()
	expect(screen.queryByText('Orders today')).toBeNull()
})
it('renders a tile for a permission held only at one location in All locations mode', () => {
	mocks.granted = new Set()
	mocks.access = { '3': ['transfer.read'] }
	render(<DashboardPage />)
	expect(screen.getByText('Stock transfers in transit')).toBeTruthy()
	expect(screen.queryByText('Low stock')).toBeNull()
})
it('renders no KPI strip without any section permission', () => {
	mocks.granted = new Set()
	mocks.access = {}
	render(<DashboardPage />)
	expect(screen.queryByText('Low stock')).toBeNull()
	expect(screen.queryByText('Draft goods receipts')).toBeNull()
})
it('hides a location detail card when the permission is held only at another location', () => {
	mocks.consolidated = false
	mocks.granted = new Set()
	mocks.access = { '3': ['transfer.read'] }
	render(<DashboardPage />)
	expect(screen.getByText('Stock transfers in transit')).toBeTruthy()
	expect(screen.queryByText('Stock moving between locations.')).toBeNull()
})
it('shows a location detail card when the permission is held at the active location', () => {
	mocks.consolidated = false
	mocks.granted = new Set(['transfer.read'])
	mocks.access = { '1': ['transfer.read'] }
	render(<DashboardPage />)
	expect(screen.getByText('Stock moving between locations.')).toBeTruthy()
})

it('renders the sales tiles for order.read at any location in All locations mode', () => {
	mocks.granted = new Set()
	mocks.access = { '1': ['order.read'] }
	render(<DashboardPage />)
	expect(screen.getByText('Orders today')).toBeTruthy()
	expect(screen.getByText('Sales, last 7 days')).toBeTruthy()
})

it('hides the sales tiles at a location without order.read there', () => {
	mocks.consolidated = false
	mocks.granted = new Set()
	mocks.access = { '3': ['order.read', 'transfer.read'] }
	render(<DashboardPage />)
	expect(screen.getByText('Stock transfers in transit')).toBeTruthy()
	expect(screen.queryByText('Orders today')).toBeNull()
	expect(screen.queryByText('Sales, last 7 days')).toBeNull()
})

it('runs no inventory or audit query the user cannot read at the active location', () => {
	mocks.consolidated = false
	mocks.granted = new Set(['order.read'])
	mocks.access = { '1': ['order.read'] }
	render(<DashboardPage />)
	const running = mocks.queries
		.filter((q) => q.enabled !== false)
		.map((q) => JSON.stringify(q.queryKey))
	expect(running.length).toBeGreaterThan(0)
	expect(running.filter((key) => /stock|transfer|opname|receiving|audit/u.test(key))).toEqual([])
})
