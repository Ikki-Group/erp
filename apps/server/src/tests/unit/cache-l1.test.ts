import { createCache } from '@/infra/cache/index.ts'

import { describe, expect, test } from 'bun:test'
describe('L1 memory cache', () => {
	test('caps by item count, so an entry over 1 KB is cached and read back', async () => {
		const cache = createCache()
		const value = { rows: Array.from({ length: 200 }, (_, id) => ({ id, name: `item-${id}` })) }
		expect(JSON.stringify(value).length).toBeGreaterThan(1024)
		await cache.set({ key: 'l1:big', value })
		expect(await cache.get({ key: 'l1:big' })).toEqual(value)
		await cache.disconnectAll()
	})
})
