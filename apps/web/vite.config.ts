import { devtools } from '@tanstack/devtools-vite'
import { tanstackRouter } from '@tanstack/router-plugin/vite'

import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

import { headersFor, renderHeaders } from './src/lib/security-headers.ts'
import { existsSync, readFileSync } from 'node:fs'
import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import type { Plugin } from 'vite'

/** Renders dist/_headers (copied from public/_headers) for Cloudflare Pages. */
function securityHeaders(apiUrl: string): Plugin {
	let outDir = ''
	return {
		name: 'ikki-security-headers',
		apply: 'build',
		configResolved(config) {
			outDir = path.resolve(config.root, config.build.outDir)
		},
		async closeBundle(error) {
			if (error) return
			const file = path.join(outDir, '_headers')
			const html = await readFile(path.join(outDir, 'index.html'), 'utf8')
			await writeFile(file, await renderHeaders(await readFile(file, 'utf8'), { apiUrl, html }))
		},
	}
}

/** `vite preview` serves the rendered /* block, so a local production build gets the real CSP. */
function previewHeaders(): Record<string, string> | undefined {
	const file = new URL('./dist/_headers', import.meta.url)
	return existsSync(file) ? headersFor(readFileSync(file, 'utf8'), '/*') : undefined
}

export default defineConfig(({ mode, isPreview }) => ({
	resolve: {
		tsconfigPaths: true,
	},
	plugins: [
		devtools({ removeDevtoolsOnBuild: true }),
		tailwindcss({ optimize: true }),
		tanstackRouter({ target: 'react', autoCodeSplitting: true }),
		react(),
		// Same fallback as API_URL in src/config/constant.ts.
		securityHeaders(
			loadEnv(mode, import.meta.dirname, 'VITE_').VITE_API_URL ?? 'http://localhost:4001',
		),
	],
	preview: {
		headers: isPreview ? previewHeaders() : undefined,
	},
}))
