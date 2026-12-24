import type { ReactNode } from 'react'

import { ThemeProvider as NextThemesProvider } from 'next-themes'

interface ThemeProviderProps {
	children: ReactNode
}

export function ThemeProvider({ children }: ThemeProviderProps) {
	return (
		// The no-flash theme script lives in index.html. next-themes' own inline script
		// never runs in a client-rendered app, and React warns about it unless it is
		// marked as a data block.
		<NextThemesProvider
			attribute="class"
			defaultTheme="system"
			enableSystem
			scriptProps={{ type: 'application/json' }}
		>
			{children}
		</NextThemesProvider>
	)
}

export { useTheme } from 'next-themes'
