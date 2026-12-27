/**
 * Renders `public/_headers` (Cloudflare Pages) for one build. Pages serves `_headers`
 * as a static file, so the API origin and the inline-script hashes are filled in at build
 * time by the plugin in `vite.config.ts`. Runs in Node (vite config), not in the browser.
 */
export async function renderHeaders(
	template: string,
	{ apiUrl, html }: { apiUrl: string; html: string },
): Promise<string> {
	const hashes = await Promise.all(inlineScripts(html).map(sha256Source))
	const out = template
		.replaceAll('__API_ORIGIN__', new URL(apiUrl).origin)
		.replaceAll('__SCRIPT_HASHES__', hashes.join(' '))
	const leftover = out.match(/__[A-Z_]+__/)
	if (leftover) throw new Error(`_headers: unrendered placeholder ${leftover[0]}`)
	return out
}

/** The header lines of one path block (`/*`), as a name-to-value map. */
export function headersFor(rendered: string, path: string): Record<string, string> {
	const headers: Record<string, string> = {}
	let inBlock = false
	for (const line of rendered.split('\n')) {
		if (!line.trim() || line.trimStart().startsWith('#')) continue
		if (!/^\s/.test(line)) {
			inBlock = line.trim() === path
			continue
		}
		const colon = line.indexOf(':')
		if (inBlock && colon > 0) headers[line.slice(0, colon).trim()] = line.slice(colon + 1).trim()
	}
	return headers
}

function inlineScripts(html: string): string[] {
	return [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
		.filter(([, attrs]) => !/\bsrc\s*=/i.test(attrs ?? ''))
		.map(([, , body]) => body ?? '')
}

async function sha256Source(source: string): Promise<string> {
	const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(source))
	return `'sha256-${btoa(String.fromCharCode(...new Uint8Array(digest)))}'`
}
