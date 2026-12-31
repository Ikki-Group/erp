import { SEED_USERS } from '../helpers/seed.ts'
import { describe, expect, test } from 'bun:test'

/**
 * Tests run with rate limiting off (NODE_ENV=test), and the limiters read it when the app is
 * built, so the app is loaded in a child process with it on (max 2 per window). Each route gets
 * its own random client IP, so a Redis window left by an earlier run does not count.
 */
const SCRIPT = `
const { app } = await import('@/app.ts')
const { username, password } = JSON.parse(process.env.RATE_LIMIT_USER)
const ip = () => '198.51.100.' + Math.floor(Math.random() * 250 + 1)
const post = (path, body, headers) =>
	app.handle(new Request('http://localhost' + path, {
		method: 'POST',
		headers: { 'content-type': 'application/json', ...headers },
		body: JSON.stringify(body),
	}))
const login = await post('/auth/login', { username, password }, { 'fly-client-ip': ip() })
const auth = { authorization: 'Bearer ' + (await login.json()).data.token }
const attempts = async (path, body) => {
	const headers = { ...auth, 'fly-client-ip': ip() }
	const statuses = []
	for (let i = 0; i < 3; i++) statuses.push((await post(path, body, headers)).status)
	return statuses
}
console.log(JSON.stringify({
	pin: await attempts('/auth/pin', { currentPassword: 'not-the-password', pin: '482915' }),
	password: await attempts('/auth/password', { currentPassword: 'not-the-password', newPassword: 'another-password-1' }),
	pairing: await attempts('/pos/device-pairing', { pairingCode: 'ZZZZ-ZZZZ' }),
}))
process.exit(0)
`

describe('rate limit on password-checking routes', () => {
	test('PIN and password changes and the pairing exchange answer 429 past the limit', async () => {
		const child = Bun.spawn(['bun', '-e', SCRIPT], {
			cwd: `${import.meta.dir}/../../..`,
			env: {
				...process.env,
				AUTH_RATE_LIMIT_ENABLED: 'true',
				AUTH_RATE_LIMIT_MAX: '2',
				RATE_LIMIT_USER: JSON.stringify(SEED_USERS.owner),
			},
			stdout: 'pipe',
			stderr: 'pipe',
		})
		const [out, err, code] = await Promise.all([
			new Response(child.stdout).text(),
			new Response(child.stderr).text(),
			child.exited,
		])
		expect({ code, err: code === 0 ? '' : err }).toEqual({ code: 0, err: '' })
		const last = out.trim().split('\n').at(-1) ?? ''
		expect(JSON.parse(last)).toEqual({
			pin: [400, 400, 429],
			password: [400, 400, 429],
			pairing: [401, 401, 429],
		})
	})
})
