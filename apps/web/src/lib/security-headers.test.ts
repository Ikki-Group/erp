import { describe, expect, it } from 'vitest'

import { headersFor, renderHeaders } from './security-headers.ts'
import { createHash } from 'node:crypto'

const template = `# comment
/*
  X-Frame-Options: DENY
  Content-Security-Policy: script-src 'self' __SCRIPT_HASHES__; connect-src 'self' __API_ORIGIN__
/assets/*
  Cache-Control: immutable
`
const theme = "\n\t\t\tdocument.documentElement.classList.add('dark')\n\t\t"
const html = `<head><script>${theme}</script></head><body><script type="module" src="/assets/index.js"></script></body>`
const themeHash = `'sha256-${createHash('sha256').update(theme).digest('base64')}'`

describe('renderHeaders', () => {
	it('fills the API origin and hashes only inline scripts', async () => {
		const out = await renderHeaders(template, { apiUrl: 'https://api.example.com/v1/', html })
		expect(headersFor(out, '/*')).toEqual({
			'X-Frame-Options': 'DENY',
			'Content-Security-Policy': `script-src 'self' ${themeHash}; connect-src 'self' https://api.example.com`,
		})
		expect(headersFor(out, '/assets/*')).toEqual({ 'Cache-Control': 'immutable' })
	})

	it('throws when a placeholder is left', async () => {
		await expect(
			renderHeaders(`${template}  X-Other: __UNKNOWN__\n`, {
				apiUrl: 'http://localhost:4001',
				html,
			}),
		).rejects.toThrow('__UNKNOWN__')
	})
})
