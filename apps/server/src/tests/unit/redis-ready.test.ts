import { isRedisReady } from '@/infra/redis/ioredis-client.ts'

import { describe, expect, test } from 'bun:test'

describe('isRedisReady', () => {
	test('true when Redis is not configured', async () => {
		expect(await isRedisReady(undefined, 50)).toBe(true)
	})
	test('true when PING succeeds', async () => {
		expect(await isRedisReady({ ping: () => Promise.resolve('PONG') }, 50)).toBe(true)
	})
	test('false when PING rejects', async () => {
		expect(await isRedisReady({ ping: () => Promise.reject(new Error('down')) }, 50)).toBe(false)
	})
	test('false when PING hangs past the timeout', async () => {
		expect(await isRedisReady({ ping: () => new Promise(() => {}) }, 20)).toBe(false)
	})
})
