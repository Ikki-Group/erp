/**
 * Mechanical repo rules that oxlint cannot express. Run with `bun run check:rules`
 * (part of `bun run check`). Each rule mirrors a hard rule in AGENTS.md, DESIGN.md or docs/.
 * To allow a deliberate exception, add the file to the rule's `allow` list with a reason.
 */
import { Glob } from 'bun'

interface Rule {
	id: string
	why: string
	globs: string[]
	pattern: RegExp
	/** Optional extra filter: the line only counts as a violation when this returns true. */
	when?: (file: string, line: string) => boolean
	/** Files exempt from this rule, each with the reason. */
	allow?: Record<string, string>
	/** File-level rule: a file violates it when `pattern` matches nowhere in it. */
	required?: boolean
}

const WEB = 'apps/web/src/**/*.{ts,tsx}'
const SERVER = 'apps/server/src/**/*.ts'
// Vendored primitives and tests are outside the app-code rules.
const VENDORED =
	/(^|\/)(components\/(ui|reui)\/|[^/]*\.test\.tsx?$|styles\.css$|routeTree\.gen\.ts$)/u

/** True when `line` imports another module's internals (anything but its barrel) from inside `file`'s module. */
function importsOtherModuleInternals(file: string, line: string): boolean {
	const own = /^apps\/server\/src\/modules\/([^/]+)\//u.exec(file)?.[1]
	const target = /'@\/modules\/([^/']+)\/([^']+)'/u.exec(line)
	if (!own || !target || file.endsWith('.test.ts')) return false
	return target[1] !== own && target[2] !== 'index.ts'
}
const RULES: Rule[] = [
	{
		id: 'no-aschild',
		why: 'Base UI composes with the `render` prop, not `asChild` (DESIGN.md, Stack).',
		globs: [WEB],
		pattern: /\basChild\b/u,
	},
	{
		id: 'no-font-bold',
		why: 'Weight stops at font-semibold (DESIGN.md, Typography).',
		globs: [WEB],
		pattern: /\bfont-(?:bold|extrabold|black)\b/u,
	},
	{
		id: 'no-large-radius',
		why: 'Radius scale is sm/md/lg/xl plus full; 2xl and up are forbidden (DESIGN.md, Shapes).',
		globs: [WEB],
		pattern: /\brounded(?:-[trbl]{1,2})?-(?:2xl|3xl|4xl)\b/u,
	},
	{
		id: 'no-color-literal',
		why: 'Use semantic tokens, never hex/rgb/oklch/hsl literals in components (DESIGN.md, Tokens).',
		globs: ['apps/web/src/**/*.tsx'],
		pattern: /(?:#[\da-fA-F]{3,8}\b|\b(?:oklch|rgba?|hsla?)\()/u,
		allow: {
			'apps/web/src/features/auth/components/auth-layout.tsx':
				'decorative grid on the login hero panel',
		},
	},
	{
		id: 'no-typebox',
		why: 'Validation is Zod, never TypeBox (AGENTS.md).',
		globs: [SERVER],
		pattern: /@sinclair\/typebox|import\s*\{[^}]*\bt\b[^}]*\}\s*from\s*'elysia'/u,
	},
	{
		id: 'no-cross-module-deep-import',
		why: 'A module reaches another only through its index.ts barrel (docs/server/01-architecture.md). Export an XApi type or the value from the barrel.',
		globs: [SERVER],
		pattern: /'@\/modules\//u,
		when: importsOtherModuleInternals,
		// Legacy deep imports, file-level. The list may only shrink.
		allow: {},
	},
	{
		id: 'no-leaf-layer-module-import',
		why: 'server/, shared/ and infra/ are leaf layers and must not import modules/ (docs/server/01-architecture.md). Put a port in shared/ and wire it in app.ts.',
		globs: ['apps/server/src/{server,shared,infra}/**/*.ts'],
		pattern: /'@\/modules\//u,
		allow: {},
	},
	{
		id: 'route-declares-access',
		why: 'An _authenticated route declares staticData.anyOf, or staticData.public for a page open to any signed-in user; the guard lets an undeclared route through (docs/web/05-routing.md, Permission guard).',
		globs: ['apps/web/src/routes/_authenticated/**/*.tsx'],
		pattern: /staticData:\s*\{\s*(?:anyOf|public)\s*:/u,
		required: true,
		allow: {
			'apps/web/src/routes/_authenticated/route.tsx': 'the layout that runs the guard',
		},
	},
]

async function filesFor(rule: Rule): Promise<string[]> {
	const found = new Set<string>()
	for (const pattern of rule.globs) {
		for await (const file of new Glob(pattern).scan('.')) found.add(file)
	}
	// Web rules skip vendored primitives and tests; server rules scan everything.
	return [...found].filter((file) => rule.globs.includes(SERVER) || !VENDORED.test(file))
}

let failures = 0
for (const rule of RULES) {
	for (const file of await filesFor(rule)) {
		if (rule.allow && file in rule.allow) continue
		const text = await Bun.file(file).text()
		if (rule.required) {
			if (!rule.pattern.test(text)) {
				failures += 1
				console.error(`${file}  [${rule.id}] ${rule.why}`)
			}
			continue
		}
		const lines = text.split('\n')
		for (const [index, line] of lines.entries()) {
			if (!rule.pattern.test(line) || (rule.when && !rule.when(file, line))) continue
			failures += 1
			console.error(`${file}:${index + 1}  [${rule.id}] ${rule.why}`)
		}
	}
}

if (failures > 0) {
	console.error(`\n${failures} rule violation(s). See AGENTS.md and the docs named above.`)
	process.exit(1)
}
console.log(`check:rules ok (${RULES.length} rules)`)
