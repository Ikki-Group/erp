import { clsx, type ClassValue } from 'clsx'
import { extendTailwindMerge } from 'tailwind-merge'

// Custom theme tokens must be declared here, else twMerge reads `text-ui` as a
// text color and drops `text-primary-foreground`. Control heights (`h-ctl*`)
// are registered as spacing so they merge with `h-9`-style overrides.
const twMerge = extendTailwindMerge({
	extend: {
		theme: { spacing: ['ctl-xs', 'ctl-sm', 'ctl', 'ctl-lg'] },
		classGroups: {
			'font-size': [{ text: ['ui', 'caption'] }],
		},
	},
})

export function cn(...inputs: ClassValue[]) {
	return twMerge(clsx(inputs))
}
