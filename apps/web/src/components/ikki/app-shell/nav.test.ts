// @vitest-environment jsdom
import { renderHook } from '@testing-library/react'
import { expect, it, vi } from 'vitest'

import { isNavItemActive, useActiveNav } from './nav'
const mocks = vi.hoisted(() => ({ pathname: '/' }))
vi.mock('@tanstack/react-router', () => ({
	useLocation: ({ select }: { select: (location: { pathname: string }) => string }) =>
		select({ pathname: mocks.pathname }),
}))
it('matches the dashboard exactly and other items on nested routes', () => {
	expect(isNavItemActive('/', '/')).toBe(true)
	expect(isNavItemActive('/pos/orders', '/')).toBe(false)
	expect(isNavItemActive('/inventory/receiving/12', '/inventory/receiving')).toBe(true)
	expect(isNavItemActive('/inventory/receiving-x', '/inventory/receiving')).toBe(false)
	expect(
		isNavItemActive('/settings/users/5', '/settings/access-control', ['/settings/users']),
	).toBe(true)
	expect(
		isNavItemActive('/settings/users-x', '/settings/access-control', ['/settings/users']),
	).toBe(false)
})
it('resolves the breadcrumb group and item, or nothing for an unlisted path', () => {
	mocks.pathname = '/master/uom'
	expect(renderHook(() => useActiveNav()).result.current?.item.title).toBe('UOM')
	mocks.pathname = '/'
	expect(renderHook(() => useActiveNav()).result.current?.group.label).toBe('Operations')
	mocks.pathname = '/settings/roles/3'
	expect(renderHook(() => useActiveNav()).result.current?.item.title).toBe('Access control')
	mocks.pathname = '/account'
	expect(renderHook(() => useActiveNav()).result.current).toBeUndefined()
})
