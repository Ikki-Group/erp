import { Elysia } from 'elysia'

import { isProd } from '@/shared/config/env.ts'

// ─── Headers ───

/** Response headers for a JSON API. HSTS only in production (plain-HTTP localhost elsewhere). */
export function securityHeaders(production: boolean): Record<string, string> {
	return {
		'x-content-type-options': 'nosniff',
		'referrer-policy': 'no-referrer',
		'x-frame-options': 'DENY',
		'content-security-policy':
			"default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
		...(production && { 'strict-transport-security': 'max-age=31536000; includeSubDomains' }),
	}
}

// ─── Plugin ───

/** Sets the headers on every response, errors included. `/openapi` (non-production docs UI) skips CSP and frame options. */
export function securityHeadersPlugin() {
	const all = securityHeaders(isProd)
	const { 'content-security-policy': _csp, 'x-frame-options': _xfo, ...docs } = all
	return new Elysia({ name: 'security-headers' })
		.onRequest(({ request, set }) => {
			Object.assign(set.headers, new URL(request.url).pathname.startsWith('/openapi') ? docs : all)
		})
		.as('global')
}
