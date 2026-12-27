// @vitest-environment jsdom
import { renderHook } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'

import { canReach, useRouteAccess } from './route-access'

const mocks = vi.hoisted(() => ({
	matches: [] as { staticData: { anyOf?: readonly string[] } }[],
	auth: {
		isOwner: false,
		globalPermissions: [] as string[],
		permissions: [] as string[],
		access: {} as Record<string, string[]>,
	},
	activeLocation: null as { id: number } | null,
}))

vi.mock('@tanstack/react-router', () => ({ useMatches: () => mocks.matches }))
vi.mock('@/providers/auth-provider.tsx', () => ({ useAuth: () => mocks.auth }))
vi.mock('@/providers/location-provider.tsx', () => ({
	useLocationContext: () => ({ activeLocation: mocks.activeLocation }),
}))

beforeEach(() => {
	mocks.auth = { isOwner: false, globalPermissions: [], permissions: [], access: {} }
	mocks.activeLocation = null
	mocks.matches = []
})

it('lets owners, open routes and any held permission through', () => {
	const none = { isOwner: false, permissions: new Set<string>() }
	expect(canReach(undefined, none)).toBe(true)
	expect(canReach(['iam.read'], none)).toBe(false)
	expect(canReach(['iam.read'], { isOwner: true, permissions: new Set() })).toBe(true)
	expect(canReach(['a', 'b'], { isOwner: false, permissions: new Set(['b']) })).toBe(true)
})

it('counts global permissions and those held at the active location only', () => {
	mocks.auth.globalPermissions = ['company.read']
	mocks.auth.access = { '1': ['order.read'], '2': ['stock.read'] }
	mocks.activeLocation = { id: 1 }
	mocks.matches = [{ staticData: {} }, { staticData: { anyOf: ['order.read'] } }]
	expect(renderHook(() => useRouteAccess()).result.current.allowed).toBe(true)
	mocks.matches = [{ staticData: { anyOf: ['company.read'] } }]
	expect(renderHook(() => useRouteAccess()).result.current.allowed).toBe(true)
	mocks.matches = [{ staticData: { anyOf: ['stock.read'] } }]
	expect(renderHook(() => useRouteAccess()).result.current).toEqual({
		allowed: false,
		denied: ['stock.read'],
	})
})

it('denies when any matched route fails', () => {
	mocks.auth.permissions = ['item.read']
	mocks.matches = [
		{ staticData: { anyOf: ['item.read'] } },
		{ staticData: { anyOf: ['item.create'] } },
	]
	expect(renderHook(() => useRouteAccess()).result.current).toEqual({
		allowed: false,
		denied: ['item.create'],
	})
	mocks.auth.isOwner = true
	expect(renderHook(() => useRouteAccess()).result.current.allowed).toBe(true)
})
