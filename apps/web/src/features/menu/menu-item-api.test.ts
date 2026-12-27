// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'

import { queryClient } from '@/lib/tanstack-query'

import { recipeResource } from '@/features/recipe/api.ts'

import { menuItemResource } from './api'
afterEach(() => {
	queryClient.clear()
	vi.unstubAllGlobals()
})
it('a menu item rename invalidates recipe reads, which carry the menu item name', async () => {
	vi.stubGlobal('localStorage', { getItem: () => null })
	vi.stubGlobal(
		'fetch',
		vi.fn<typeof fetch>(async () => Response.json({ success: true, code: 'OK', data: { id: 9 } })),
	)
	const keys = [
		recipeResource.list.queryOptions({ page: 1, limit: 10 }).queryKey,
		recipeResource.keys.detail({ id: 4 }),
		recipeResource.keys.byMenuItem({ menuItemId: 9 }),
	]
	for (const key of keys) queryClient.setQueryData(key, { success: true, code: 'OK', data: [] })
	await menuItemResource.update.fetch({
		id: 9,
		sku: 'COFFEE',
		name: 'Iced coffee',
		basePrice: '10000',
	})
	for (const key of keys) expect(queryClient.getQueryState(key)?.isInvalidated).toBe(true)
})
