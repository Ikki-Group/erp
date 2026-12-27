import { resolvedEnvSchema } from '@/shared/config/env.ts'

import { describe, expect, test } from 'bun:test'

const base = { ...Bun.env, CORS_ORIGINS: 'https://app.example.com' }

describe('env REDIS_URL', () => {
	test('production without REDIS_URL fails', () => {
		const result = resolvedEnvSchema.safeParse({
			...base,
			NODE_ENV: 'production',
			REDIS_URL: undefined,
		})
		expect(result.success).toBe(false)
	})
	test('production with REDIS_URL parses', () => {
		const result = resolvedEnvSchema.safeParse({
			...base,
			NODE_ENV: 'production',
			REDIS_URL: 'redis://localhost:6379',
		})
		expect(result.success).toBe(true)
	})
	test('development and test do not require REDIS_URL', () => {
		for (const NODE_ENV of ['development', 'test']) {
			expect(resolvedEnvSchema.safeParse({ ...base, NODE_ENV, REDIS_URL: undefined }).success).toBe(
				true,
			)
		}
	})
})
describe('env RATE_LIMIT_TRUST_FORWARDED_FOR', () => {
	test('parses a boolean string and stays optional', () => {
		const parse = (value?: string) =>
			resolvedEnvSchema.parse({ ...base, RATE_LIMIT_TRUST_FORWARDED_FOR: value })
				.RATE_LIMIT_TRUST_FORWARDED_FOR
		expect(parse('false')).toBe(false)
		expect(parse('true')).toBe(true)
		expect(parse(undefined)).toBeUndefined()
	})
})
