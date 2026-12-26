import { MoonIcon, SunIcon } from 'lucide-react'

import { Button } from '@/components/ui/button'

import { useTheme } from '@/providers/theme-provider'

export function ThemeToggle() {
	const { resolvedTheme, setTheme } = useTheme()

	// Toggle from the resolved theme: the stored value is 'system' by default.
	const onClick = () => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')

	return (
		<Button variant="ghost" size="icon-sm" onClick={onClick} aria-label="Toggle theme">
			<SunIcon className="scale-100 rotate-0 text-foreground opacity-100 transition-all duration-200 dark:scale-0 dark:-rotate-90 dark:opacity-0" />
			<MoonIcon className="absolute scale-0 rotate-90 text-foreground opacity-0 transition-all duration-200 dark:scale-100 dark:rotate-0 dark:opacity-100" />
		</Button>
	)
}
