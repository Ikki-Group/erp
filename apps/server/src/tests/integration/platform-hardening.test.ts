import { configure, reset } from '@logtape/logtape'
import { Elysia } from 'elysia'
import { z } from 'zod'

import { pool } from '@/infra/database/client.ts'
import { uow } from '@/infra/database/index.ts'
import { toHttpError } from '@/infra/database/pg-errors.ts'
import { errorPlugin } from '@/server/plugins/error.plugin.ts'
import { createMemoryRateLimitStore, rateLimitPlugin } from '@/server/plugins/rate-limit.plugin.ts'
import { securityHeaders } from '@/server/plugins/security-headers.plugin.ts'

import { loginAs } from '../helpers/auth.ts'
import { GET, POST, json } from '../helpers/request.ts'
import { SEED_USERS } from '../helpers/seed.ts'
import type { LogRecord } from '@logtape/logtape'
import { describe, expect, test } from 'bun:test'

function pgError(code: string): Error {
	return Object.assign(new Error(`pg ${code}`), { code })
}

describe('pg error mapping', () => {
	test('unique violation hit past the pre-check returns 409 CONFLICT through a real route', async () => {
		const token = await loginAs(SEED_USERS.owner.username)
		const code = `T${crypto.randomUUID().slice(0, 8)}`
		const holder = await pool.connect()
		try {
			// Uncommitted row: the route's conflict pre-check can't see it, but its insert blocks on the unique index.
			await holder.query('begin')
			await holder.query(
				`insert into locations (code, name, type) values ($1, 'holder', 'store')`,
				[code],
			)
			const pending = POST('/location/create', {
				token,
				body: { code, name: 'racer', type: 'store', address: null, phone: null },
			})
			await Bun.sleep(300)
			await holder.query('commit')

			const response = await pending
			expect(response.status).toBe(409)
			const body = await json(response)
			expect(body.error.code).toBe('CONFLICT')
			expect(body.error.context).toMatchObject({ constraint: 'locations_code_uniq' })
			expect(JSON.stringify(body)).not.toContain(code)
		} finally {
			await holder.query('delete from locations where code = $1', [code])
			holder.release()
		}
	})

	test('maps wrapped driver errors via the cause chain', () => {
		const wrapped = (c: string) => new Error('Failed query', { cause: pgError(c) })
		expect(toHttpError(wrapped('23503'))?.code).toBe('REFERENCE_CONFLICT')
		expect(toHttpError(wrapped('23514'))?.statusCode).toBe(422)
		expect(toHttpError(wrapped('40P01'))?.statusCode).toBe(503)
		expect(toHttpError(new Error('plain'))).toBeUndefined()
	})
})

describe('unit of work retry', () => {
	test('retries the transaction on deadlock and succeeds', async () => {
		let attempts = 0
		const result = await uow.run(async (tx) => {
			attempts++
			await tx.execute('select 1')
			if (attempts === 1) throw pgError('40P01')
			return 'ok'
		})
		expect(result).toBe('ok')
		expect(attempts).toBe(2)
	})

	test('gives up after 3 attempts on persistent serialization failures', async () => {
		let attempts = 0
		const run = uow.run(async () => {
			attempts++
			throw new Error('Failed query', { cause: pgError('40001') })
		})
		await expect(run).rejects.toThrow()
		expect(attempts).toBe(3)
	})

	test('does not retry non-retryable errors', async () => {
		let attempts = 0
		await uow
			.run(async () => {
				attempts++
				throw pgError('23505')
			})
			.catch(() => {})
		expect(attempts).toBe(1)
	})
})

describe('rate limit', () => {
	test('returns 429 with Retry-After after max attempts', async () => {
		const app = new Elysia()
			.use(errorPlugin)
			.use(
				rateLimitPlugin({
					name: 'test-login',
					max: 3,
					windowSeconds: 60,
					enabled: true,
					store: createMemoryRateLimitStore(),
				}),
			)
			.post('/login', () => ({ ok: true }), { rateLimit: true })

		const attempt = (username: string, ip = '203.0.113.7') =>
			app.handle(
				new Request('http://localhost/login', {
					method: 'POST',
					headers: { 'content-type': 'application/json', 'fly-client-ip': ip },
					body: JSON.stringify({ username, password: 'x' }),
				}),
			)

		for (let i = 0; i < 3; i++) expect((await attempt('alice')).status).toBe(200)
		const limited = await attempt('alice')
		expect(limited.status).toBe(429)
		expect(Number(limited.headers.get('retry-after'))).toBeGreaterThan(0)
		expect((await json(limited)).error.code).toBe('RATE_LIMITED')

		// Different username or IP gets its own window.
		expect((await attempt('bob')).status).toBe(200)
		expect((await attempt('alice', '198.51.100.1')).status).toBe(200)
	})
	function limiter(trustForwardedFor: boolean) {
		const app = new Elysia()
			.use(errorPlugin)
			.use(
				rateLimitPlugin({
					name: 'test-trust',
					max: 1,
					windowSeconds: 60,
					enabled: true,
					trustForwardedFor,
					store: createMemoryRateLimitStore(),
				}),
			)
			.post('/login', () => ({ ok: true }), { rateLimit: true })
		return (headers: Record<string, string>) =>
			app.handle(
				new Request('http://localhost/login', {
					method: 'POST',
					headers: { 'content-type': 'application/json', ...headers },
					body: JSON.stringify({ username: 'alice', password: 'x' }),
				}),
			)
	}
	test('untrusted X-Forwarded-For cannot open a new window', async () => {
		const attempt = limiter(false)
		expect((await attempt({ 'x-forwarded-for': '203.0.113.1' })).status).toBe(200)
		expect((await attempt({ 'x-forwarded-for': '203.0.113.2' })).status).toBe(429)
	})
	test('trusted X-Forwarded-For keys separate windows', async () => {
		const attempt = limiter(true)
		expect((await attempt({ 'x-forwarded-for': '203.0.113.1' })).status).toBe(200)
		expect((await attempt({ 'x-forwarded-for': '203.0.113.2, 10.0.0.1' })).status).toBe(200)
		expect((await attempt({ 'x-forwarded-for': '203.0.113.2' })).status).toBe(429)
	})
	test('Fly-Client-IP wins over X-Forwarded-For', async () => {
		const attempt = limiter(true)
		const fly = '198.51.100.9'
		expect((await attempt({ 'fly-client-ip': fly, 'x-forwarded-for': '203.0.113.1' })).status).toBe(
			200,
		)
		expect((await attempt({ 'fly-client-ip': fly, 'x-forwarded-for': '203.0.113.2' })).status).toBe(
			429,
		)
	})
})

describe('validation errors', () => {
	test('the log omits the request body, so a password never reaches the log sink', async () => {
		const records: LogRecord[] = []
		await configure({
			reset: true,
			sinks: { memory: (record) => records.push(record) },
			loggers: [
				{ category: ['ikki', 'server', 'error'], sinks: ['memory'], lowestLevel: 'debug' },
				{ category: ['logtape', 'meta'], sinks: [], lowestLevel: 'warning' },
			],
		})
		try {
			const app = new Elysia().use(errorPlugin).post('/user', () => ({ ok: true }), {
				body: z.object({ username: z.string().min(3), password: z.string().min(8) }),
			})
			const res = await app.handle(
				new Request('http://localhost/user', {
					method: 'POST',
					headers: { 'content-type': 'application/json' },
					body: JSON.stringify({ username: 'x', password: 'secret-pass-123' }),
				}),
			)
			expect(res.status).toBe(422)
			expect(records.some((r) => r.message.join('') === 'Validation failed')).toBe(true)
			expect(JSON.stringify(records.map((r) => r.properties))).not.toContain('secret-pass-123')
		} finally {
			await reset()
		}
	})
})

describe('security headers', () => {
	const expected = securityHeaders(false)
	test.each([
		['/health', 200],
		['/no-such-route', 404],
		['/location/list', 401],
	])('%s (%d) carries the API headers without HSTS', async (path, status) => {
		const res = await GET(path)
		expect(res.status).toBe(status)
		for (const [name, value] of Object.entries(expected)) expect(res.headers.get(name)).toBe(value)
		expect(res.headers.get('strict-transport-security')).toBeNull()
	})
	test('production adds HSTS', () => {
		expect(securityHeaders(true)['strict-transport-security']).toBe(
			'max-age=31536000; includeSubDomains',
		)
	})
})
describe('readiness', () => {
	test('GET /ready returns 200 when the database is reachable', async () => {
		const response = await GET('/ready')
		expect(response.status).toBe(200)
		expect(await json<{ status: string }>(response)).toEqual({ status: 'ready' })
	})
})
