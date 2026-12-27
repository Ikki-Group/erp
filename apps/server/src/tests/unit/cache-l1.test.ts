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

	test('caps by bytes: 64 MiB by default, so a 1 MB entry stays and a 65 MB entry is dropped', async () => {
		const cache = createCache()
		const oneMb = 'x'.repeat(1024 * 1024)
		const tooBig = 'x'.repeat(65 * 1024 * 1024)
		await cache.set({ key: 'l1:1mb', value: oneMb })
		await cache.set({ key: 'l1:65mb', value: tooBig })
		expect(await cache.get({ key: 'l1:1mb' })).toBe(oneMb)
		expect(await cache.get({ key: 'l1:65mb' })).toBeUndefined()
		await cache.disconnectAll()
	})

	test('evicts the least recently used entry when the byte bound is reached', async () => {
		const cache = createCache({ maxSize: '4kb' })
		const threeKb = 'x'.repeat(3 * 1024)
		await cache.set({ key: 'l1:a', value: threeKb })
		await cache.set({ key: 'l1:b', value: threeKb })
		expect(await cache.get({ key: 'l1:a' })).toBeUndefined()
		expect(await cache.get({ key: 'l1:b' })).toBe(threeKb)
		await cache.disconnectAll()
	})
})
