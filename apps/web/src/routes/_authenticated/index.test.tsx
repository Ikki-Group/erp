// @vitest-environment jsdom
import type { ComponentType } from 'react'

import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

import { Route } from './index'
const mocks = vi.hoisted(() => ({ granted: new Set<string>() }))
vi.mock(import('@tanstack/react-router'), async (importOriginal) => ({
	...(await importOriginal()),
	createFileRoute: (() => (options: object) => ({ options })) as never,
	Link: ((props: object) => <a {...props} />) as never,
}))
vi.mock(import('@tanstack/react-query'), async (importOriginal) => ({
	...(await importOriginal()),
	useQuery: (() => ({ data: undefined, isLoading: false })) as never,
}))
vi.mock('@/components/shared/permission-gate.tsx', () => ({
	usePermissionCheck: ({ permission }: { permission: string }) => mocks.granted.has(permission),
}))
vi.mock('@/providers/auth-provider.tsx', () => ({ useAuth: () => ({ user: { name: 'Ana' } }) }))
vi.mock('@/providers/location-provider.tsx', () => ({
	useLocationContext: () => ({ activeLocation: null, isConsolidated: true, locations: [] }),
}))
const DashboardPage = (Route as unknown as { options: { component: ComponentType } }).options
	.component
afterEach(cleanup)
it('renders only the KPI tiles the user holds the permission for', () => {
	mocks.granted = new Set(['stock.read', 'receiving.read'])
	render(<DashboardPage />)
	expect(screen.getByText('Low stock')).toBeTruthy()
	expect(screen.getByText('Draft goods receipts')).toBeTruthy()
	expect(screen.queryByText('Stock transfers in transit')).toBeNull()
	expect(screen.queryByText('Active stock counts')).toBeNull()
	expect(screen.queryByText('Orders today')).toBeNull()
})
it('renders no KPI strip without any section permission', () => {
	mocks.granted = new Set()
	render(<DashboardPage />)
	expect(screen.queryByText('Low stock')).toBeNull()
	expect(screen.queryByText('Draft goods receipts')).toBeNull()
})
