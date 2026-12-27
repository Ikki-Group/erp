// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'

import { queryClient } from '@/lib/tanstack-query'

import { conversionResource, uomResource } from './api'
afterEach(() => {
	queryClient.clear()
	vi.unstubAllGlobals()
})
it('a unit rename invalidates the conversion list, whose rows carry unit names', async () => {
	vi.stubGlobal('localStorage', { getItem: () => null })
	vi.stubGlobal(
		'fetch',
		vi.fn<typeof fetch>(async () => Response.json({ success: true, code: 'OK', data: { id: 1 } })),
	)
	const conversions = conversionResource.list.queryOptions().queryKey
	queryClient.setQueryData(conversions, { success: true, code: 'OK', data: [] })
	await uomResource.update.fetch({ id: 1, code: 'kg', name: 'Kilogram', category: 'weight' })
	expect(queryClient.getQueryState(conversions)?.isInvalidated).toBe(true)
})
